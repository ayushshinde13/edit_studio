"use client";

import * as React from "react";
import {
  Video,
  Upload,
  Download,
  Play,
  Pause,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { Input } from "@/design-system/primitives/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { formatBytes, formatTime } from "@/lib/utils";
import { analytics } from "@/lib/analytics/tracker";
import {
  VIDEO_FILE_ACCEPT,
  MIN_VIDEO_CLIP_GAP as MIN_CLIP_GAP,
  safePlayVideo as safePlayMedia,
  safePauseVideo as safePauseMedia,
  resolveVideoDuration,
  exportProcessedVideo,
  triggerVideoDownload,
} from "@/lib/video/videoMedia";
import {
  transcodeVideoForBrowser,
  trimVideoWithFFmpeg,
} from "@/lib/video/ffmpegTranscode";
import {
  ExportFpsOption,
  VIDEO_SPEED_PRESETS,
} from "@/lib/video/webcodecsExporter";
import {
  scheduleToolWorkspaceSave,
  flushToolWorkspaceSave,
  loadToolWorkspace,
} from "@/lib/storage/indexeddb";

function parseTimeInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Accept plain seconds like "136.5" or "45"
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const val = Number(trimmed);
    return Number.isFinite(val) ? val : null;
  }

  // Accept MM:SS(.d) or HH:MM:SS(.d)
  const parts = trimmed.split(":").map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3) return null;
  if (parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;

  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;

  if (nums.length === 2) {
    const [mins, secs] = nums;
    return mins * 60 + secs;
  }
  const [hours, mins, secs] = nums;
  return hours * 3600 + mins * 60 + secs;
}

export default function VideoEditorPage() {
  const [videoSrc, setVideoSrc] = React.useState<string | null>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(60);
  const [trimStart, setTrimStart] = React.useState(0);
  const [trimEnd, setTrimEnd] = React.useState(45);
  const [draftStart, setDraftStart] = React.useState<string | null>(null);
  const [draftEnd, setDraftEnd] = React.useState<string | null>(null);

  const [playbackSpeed, setPlaybackSpeed] = React.useState(1.0);
  const [exportFps, setExportFps] = React.useState<ExportFpsOption>("original");
  const [muteAudio, setMuteAudio] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);
  const [exportError, setExportError] = React.useState<string | null>(null);
  const [transcodeStatus, setTranscodeStatus] = React.useState<{
    message: string;
    percent: number;
  } | null>(null);
  const [exportedClip, setExportedClip] = React.useState<{
    url: string;
    fileName: string;
    sizeBytes: number;
  } | null>(null);
  const [activeTimelineDrag, setActiveTimelineDrag] = React.useState<
    "start" | "end" | "playhead" | null
  >(null);

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const objectUrlRef = React.useRef<string | null>(null);
  const exportedUrlRef = React.useRef<string | null>(null);
  const playPromiseRef = React.useRef<Promise<void> | null>(null);
  const changeFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const timelineRef = React.useRef<HTMLDivElement | null>(null);
  const dragTargetRef = React.useRef<"start" | "end" | "playhead" | null>(null);
  const cancelExportRef = React.useRef(false);
  const isExportingRef = React.useRef(false);
  const isTranscodingRef = React.useRef(false);
  const hasAutoTranscodedRef = React.useRef(false);
  const uploadedFileRef = React.useRef<File | null>(null);
  const exportedCardRef = React.useRef<HTMLDivElement | null>(null);
  const hasRestoredRef = React.useRef(false);
  const pendingRestoredTrimRef = React.useRef<{ start: number; end: number } | null>(null);

  React.useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      if (exportedUrlRef.current) {
        URL.revokeObjectURL(exportedUrlRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

  const applyTrimStart = React.useCallback(
    (next: number, seekPreview = true) => {
      const clamped = Math.max(0, Math.min(next, Math.max(0, trimEnd - MIN_CLIP_GAP)));
      const rounded = Math.round(clamped * 10) / 10;
      setTrimStart(rounded);
      if (seekPreview && videoRef.current) {
        videoRef.current.currentTime = rounded;
        setCurrentTime(rounded);
      }
    },
    [trimEnd]
  );

  const applyTrimEnd = React.useCallback(
    (next: number, seekPreview = true) => {
      const minAllowed = Math.min(duration, trimStart + MIN_CLIP_GAP);
      const clamped = Math.min(duration, Math.max(next, minAllowed));
      const rounded = Math.round(clamped * 10) / 10;
      setTrimEnd(rounded);
      if (seekPreview && videoRef.current) {
        videoRef.current.currentTime = rounded;
        setCurrentTime(rounded);
      }
    },
    [duration, trimStart]
  );

  const safePlayVideo = React.useCallback(
    (video: HTMLVideoElement) => safePlayMedia(video, playPromiseRef),
    []
  );

  const safePauseVideo = React.useCallback(
    (video: HTMLVideoElement) => safePauseMedia(video, playPromiseRef),
    []
  );

  const loadVideoFile = React.useCallback((f: File | undefined | null) => {
    if (!f) return;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
    }
    uploadedFileRef.current = f;
    hasAutoTranscodedRef.current = false;
    isTranscodingRef.current = false;
    setTranscodeStatus(null);
    setExportedClip(null);
    setExportError(null);
    const url = URL.createObjectURL(f);
    objectUrlRef.current = url;
    setIsPlaying(false);
    setCurrentTime(0);
    setVideoSrc(url);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("video-editor", projectId).then((ws) => {
      if (cancelled) return;
      if (ws && ws.files[0]) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        if (typeof st.playbackSpeed === "number") setPlaybackSpeed(st.playbackSpeed);
        if (typeof st.muteAudio === "boolean") setMuteAudio(st.muteAudio);
        if (typeof st.trimStart === "number" && typeof st.trimEnd === "number") {
          pendingRestoredTrimRef.current = { start: st.trimStart, end: st.trimEnd };
        }
        loadVideoFile(ws.files[0].file);
      }
      hasRestoredRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [loadVideoFile]);

  React.useEffect(() => {
    if (!hasRestoredRef.current || !uploadedFileRef.current || !videoSrc) return;
    const f = uploadedFileRef.current;
    scheduleToolWorkspaceSave(
      {
        toolId: "video-editor",
        toolName: "Video Trimmer",
        category: "video",
        type: "video",
        route: "/creative/video-editor",
        files: [{ file: f }],
        state: { trimStart, trimEnd, playbackSpeed, muteAudio, duration },
      },
      220
    );
    return () => {
      flushToolWorkspaceSave("video-editor");
    };
  }, [videoSrc, trimStart, trimEnd, playbackSpeed, muteAudio, duration]);

  const handleUnsupportedCodec = React.useCallback(async () => {
    const rawFile = uploadedFileRef.current;
    if (!rawFile || hasAutoTranscodedRef.current || isTranscodingRef.current) {
      setExportError(
        "Unable to recognise or decode this video format in your browser (try H.264 MP4 or VP8/VP9 WebM)."
      );
      return;
    }
    hasAutoTranscodedRef.current = true;
    isTranscodingRef.current = true;
    setExportError(null);
    setTranscodeStatus({
      message: "Unsupported codec detected — auto-converting to H.264 MP4 in browser...",
      percent: 8,
    });
    try {
      const converted = await transcodeVideoForBrowser(rawFile, (message, percent) => {
        setTranscodeStatus({ message, percent });
      });
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = converted.url;
      uploadedFileRef.current = new File([converted.blob], converted.fileName, {
        type: converted.mimeType,
      });
      setIsPlaying(false);
      setCurrentTime(0);
      setVideoSrc(converted.url);
    } catch (err) {
      console.error("Browser auto-transcode failed:", err);
      setExportError(
        err instanceof Error
          ? err.message
          : "Unable to convert this video codec in your browser."
      );
    } finally {
      isTranscodingRef.current = false;
      setTranscodeStatus(null);
    }
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    loadVideoFile(f);
  };

  React.useEffect(() => {
    if (exportedClip) {
      exportedCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [exportedClip]);

  React.useEffect(() => {
    const v = videoRef.current;
    if (v && !isExportingRef.current) {
      v.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoSrc]);

  const onLoadedMetadata = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      await handleUnsupportedCodec();
      return;
    }
    const resolvedDur = await resolveVideoDuration(video, 60);
    setDuration(resolvedDur);
    if (pendingRestoredTrimRef.current) {
      const restoredStart = Math.max(0, Math.min(resolvedDur - MIN_CLIP_GAP, pendingRestoredTrimRef.current.start));
      const restoredEnd = Math.max(
        restoredStart + MIN_CLIP_GAP,
        Math.min(resolvedDur, pendingRestoredTrimRef.current.end)
      );
      setTrimStart(restoredStart);
      setTrimEnd(restoredEnd);
      pendingRestoredTrimRef.current = null;
    } else {
      setTrimStart(0);
      setTrimEnd(resolvedDur);
    }
    setDraftStart(null);
    setDraftEnd(null);
  };

  const onTimeUpdate = () => {
    if (videoRef.current && !isExportingRef.current) {
      const curr = videoRef.current.currentTime;
      setCurrentTime(curr);
      if (isPlaying && curr >= trimEnd) {
        videoRef.current.currentTime = trimStart;
      }
    }
  };

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (!video.paused || isPlaying) {
      await safePauseVideo(video);
      setIsPlaying(false);
      return;
    }
    if (video.currentTime < trimStart || video.currentTime >= trimEnd) {
      video.currentTime = trimStart;
    }
    setIsPlaying(true);
    try {
      const started = await safePlayVideo(video);
      setIsPlaying(started);
    } catch {
      video.muted = true;
      setMuteAudio(true);
      try {
        const started = await safePlayVideo(video);
        setIsPlaying(started);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const commitTypedTime = (kind: "start" | "end") => {
    const raw = kind === "start" ? draftStart : draftEnd;
    if (kind === "start") setDraftStart(null);
    else setDraftEnd(null);
    if (raw === null) return;
    const parsed = parseTimeInput(raw);
    if (parsed === null) return;
    if (kind === "start") {
      applyTrimStart(parsed, true);
    } else {
      applyTrimEnd(parsed, true);
    }
  };

  const clientXToSeconds = (clientX: number) => {
    const el = timelineRef.current;
    if (!el || duration <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return ratio * duration;
  };

  const handleTimelinePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    target: "start" | "end" | "playhead"
  ) => {
    if (isExportingRef.current) return;
    e.stopPropagation();
    const container = timelineRef.current;
    if (!container) return;
    container.setPointerCapture(e.pointerId);
    dragTargetRef.current = target;
    setActiveTimelineDrag(target);

    const secs = clientXToSeconds(e.clientX);
    if (target === "start") {
      applyTrimStart(secs, true);
    } else if (target === "end") {
      applyTrimEnd(secs, true);
    } else if (videoRef.current) {
      videoRef.current.currentTime = secs;
      setCurrentTime(secs);
    }
  };

  const handleTimelinePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = dragTargetRef.current;
    if (!target) return;
    const secs = clientXToSeconds(e.clientX);
    if (target === "start") {
      applyTrimStart(secs, true);
    } else if (target === "end") {
      applyTrimEnd(secs, true);
    } else if (videoRef.current) {
      videoRef.current.currentTime = secs;
      setCurrentTime(secs);
    }
  };

  const handleTimelinePointerUp = () => {
    dragTargetRef.current = null;
    setActiveTimelineDrag(null);
  };

  const handleCancelExport = async () => {
    cancelExportRef.current = true;
    isExportingRef.current = false;
    if (videoRef.current) {
      await safePauseVideo(videoRef.current);
    }
    setIsExporting(false);
    setExportProgress(0);
  };

  const handleExport = async () => {
    const video = videoRef.current;
    if (!video || !videoSrc) return;

    setExportError(null);
    const prevExportUrl = exportedUrlRef.current;
    exportedUrlRef.current = null;
    setExportedClip(null);
    if (prevExportUrl) {
      setTimeout(() => URL.revokeObjectURL(prevExportUrl), 250);
    }
    cancelExportRef.current = false;
    isExportingRef.current = true;
    setIsExporting(true);
    setExportProgress(2);

    try {
      setIsPlaying(false);

      const mediaDur =
        video.duration && Number.isFinite(video.duration) && video.duration > 0
          ? video.duration
          : 0;
      const effectiveDuration = duration > 0 ? duration : mediaDur;

      let rawStart = trimStart;
      let rawEnd = trimEnd;
      if (draftStart !== null) {
        const parsedStart = parseTimeInput(draftStart);
        if (parsedStart !== null) rawStart = parsedStart;
        setDraftStart(null);
      }
      if (draftEnd !== null) {
        const parsedEnd = parseTimeInput(draftEnd);
        if (parsedEnd !== null) rawEnd = parsedEnd;
        setDraftEnd(null);
      }

      const safeTrimStart = Math.max(
        0,
        Math.min(rawStart, Math.max(0, effectiveDuration - MIN_CLIP_GAP))
      );
      const safeTrimEnd = Math.max(
        safeTrimStart + MIN_CLIP_GAP,
        Math.min(rawEnd, Math.max(MIN_CLIP_GAP, effectiveDuration))
      );
      if (safeTrimStart !== trimStart) setTrimStart(safeTrimStart);
      if (safeTrimEnd !== trimEnd) setTrimEnd(safeTrimEnd);

      let result: { blob: Blob; extension: string } | null = null;

      // Primary path: encode clean, universally playable H.264 + AAC MP4 (+faststart) via FFmpeg WASM
      if (uploadedFileRef.current) {
        const trimEndForFFmpeg =
          safeTrimEnd >= effectiveDuration - 0.1 ? effectiveDuration + 0.5 : safeTrimEnd;
        const ffmpegRes = await trimVideoWithFFmpeg({
          file: uploadedFileRef.current,
          trimStart: safeTrimStart,
          trimEnd: trimEndForFFmpeg,
          playbackSpeed,
          muteAudio,
          targetFps: exportFps,
          onProgress: (pct) => {
            if (!cancelExportRef.current) {
              setExportProgress(pct);
            }
          },
          isCancelled: () => cancelExportRef.current,
        });
        if (ffmpegRes && !cancelExportRef.current) {
          result = ffmpegRes;
          setExportProgress(99);
        }
      }

      if (!result && !cancelExportRef.current) {
        result = await exportProcessedVideo({
          video,
          playPromiseRef,
          duration: effectiveDuration,
          trimStart: safeTrimStart,
          trimEnd: safeTrimEnd,
          playbackSpeed,
          targetFps: exportFps,
          muteAudio,
          onProgress: (pct, timeSec) => {
            setExportProgress(pct);
            setCurrentTime(timeSec);
          },
          isCancelled: () => cancelExportRef.current,
        });
      }

      if (cancelExportRef.current) {
        setIsExporting(false);
        setExportProgress(0);
        return;
      }

      if (!result) {
        setExportError("Could not capture trimmed video frames in this browser.");
        setIsExporting(false);
        setExportProgress(0);
        return;
      }

      const outputFileName = `editshub_trimmed_${Date.now()}.${result.extension}`;
      const downloadUrl = URL.createObjectURL(result.blob);
      exportedUrlRef.current = downloadUrl;
      setExportedClip({
        url: downloadUrl,
        fileName: outputFileName,
        sizeBytes: result.blob.size,
      });
      triggerVideoDownload(downloadUrl, outputFileName);
      analytics.track({
        action: "tool_process",
        category: "video",
        tool: "video_editor",
        backend_used: "wasm",
      });
      analytics.track({
        action: "tool_export",
        category: "video",
        tool: "video_editor",
        backend_used: "wasm",
        metadata: { extension: result.extension },
      });

      setIsExporting(false);
      setExportProgress(0);
      video.currentTime = safeTrimStart;
      setCurrentTime(safeTrimStart);
    } catch (err) {
      console.error("Video trim export error:", err);
      analytics.track({
        action: "tool_error",
        category: "video",
        tool: "video_editor",
        ok: false,
        error_type: "VideoTrimExportFailed",
        backend_used: "wasm",
      });
      setIsExporting(false);
      setExportProgress(0);
      setExportError(
        err instanceof Error ? err.message : "Failed to trim and export video clip."
      );
    } finally {
      isExportingRef.current = false;
    }
  };

  const safeDur = Math.max(MIN_CLIP_GAP, duration);
  const startPct = Math.max(0, Math.min(100, (trimStart / safeDur) * 100));
  const endPct = Math.max(startPct, Math.min(100, (trimEnd / safeDur) * 100));
  const playheadPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));
  const clipDuration = Math.max(0, trimEnd - trimStart);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 space-y-4">
      <input
        ref={changeFileInputRef}
        type="file"
        accept={VIDEO_FILE_ACCEPT}
        onChange={handleFileUpload}
        className="hidden"
      />

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5e7eb] dark:border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <Video className="h-5 w-5 text-[#fb6b6a]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
              Browser Video Trimmer &amp; Speed Editor
            </h1>
          </div>
          <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
            Trim video clips, adjust playback rate, mute audio, and export MP4 directly in browser memory.
          </p>
        </div>

        {videoSrc && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isExporting}
              onClick={() => changeFileInputRef.current?.click()}
              className="h-8 text-xs px-3"
            >
              <Upload className="h-3 w-3 mr-1" />
              Change Video
            </Button>
            {isExporting && (
              <Button
                type="button"
                variant="outline"
                onClick={handleCancelExport}
                className="h-8 text-xs px-3 text-red-500 border-red-500/40 hover:bg-red-500/10"
              >
                Cancel
              </Button>
            )}
            <Button
              onClick={handleExport}
              disabled={isExporting || Boolean(transcodeStatus)}
              className="h-8 text-xs px-3"
            >
              <Download className="h-3 w-3 mr-1" />
              {isExporting ? `Rendering Trim (${exportProgress}%)...` : "Export Trimmed Clip"}
            </Button>
          </div>
        )}
      </div>

      {transcodeStatus && (
        <Card className="p-3 border-[#fb6b6a]/40 bg-[#fff5f5] dark:bg-[var(--bg-burgundy)]/45 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
            <span>{transcodeStatus.message}</span>
            <span className="font-mono text-[#fb6b6a]">{transcodeStatus.percent}%</span>
          </div>
          <div className="w-full bg-white dark:bg-black/40 h-1.5 rounded-full overflow-hidden border border-[#e5e7eb] dark:border-[var(--border)]">
            <div
              className="bg-[#fb6b6a] h-full transition-all duration-150"
              style={{ width: `${transcodeStatus.percent}%` }}
            />
          </div>
        </Card>
      )}

      {exportError && (
        <div className="p-3 rounded-[6px] border border-red-500/40 bg-red-500/10 text-xs text-red-500 flex items-center justify-between">
          <span>{exportError}</span>
          <button type="button" onClick={() => setExportError(null)} className="underline ml-3">
            Dismiss
          </button>
        </div>
      )}

      {exportedClip && (
        <div className="p-3 rounded-[6px] border border-emerald-500/40 bg-emerald-500/10 text-xs text-emerald-600 dark:text-emerald-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            Trimmed video clip ready ({formatBytes(exportedClip.sizeBytes)}):{" "}
            <span className="font-mono">{exportedClip.fileName}</span>
          </span>
          <a
            href={exportedClip.url}
            download={exportedClip.fileName}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-colors"
          >
            <Download className="h-3 w-3" />
            Download Clip
          </a>
        </div>
      )}

      {!videoSrc ? (
        <Card className="max-w-xl mx-auto p-8 glass-card">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              loadVideoFile(e.dataTransfer.files?.[0]);
            }}
            className="flex flex-col items-center justify-center p-8 rounded-[6px] border border-dashed border-[#d1d5db] dark:border-[var(--border)] hover:border-[#fb6b6a] dark:hover:border-[var(--bg-maroon)] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] cursor-pointer transition-colors text-center"
          >
            <Video className="h-8 w-8 text-[#fb6b6a] mb-2" />
            <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
              Select or drop a video file to trim
            </span>
            <span className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] mt-1">
              Supports MP4, WebM, MOV, MKV (In-browser WebCodecs)
            </span>
            <input
              type="file"
              accept={VIDEO_FILE_ACCEPT}
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8">
            <Card className="p-4 glass-card flex flex-col items-center justify-center overflow-hidden space-y-3">
              <video
                ref={videoRef}
                src={videoSrc}
                preload="auto"
                playsInline
                onLoadedMetadata={onLoadedMetadata}
                onTimeUpdate={onTimeUpdate}
                onError={() => {
                  if (videoSrc) {
                    void handleUnsupportedCodec();
                  }
                }}
                muted={muteAudio}
                className="max-h-[400px] w-auto rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)]"
              />

              {/* Video Playback + Dual Start/End Trim Timeline Lines */}
              <div className="w-full pt-3 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-2">
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    size="icon"
                    className="h-8 w-8 rounded-[6px] shrink-0"
                    onClick={togglePlay}
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </Button>

                  {/* Interactive Timeline Track with 2 Vertical Start & End Trim Lines */}
                  <div
                    ref={timelineRef}
                    onPointerDown={(e) => handleTimelinePointerDown(e, "playhead")}
                    onPointerMove={handleTimelinePointerMove}
                    onPointerUp={handleTimelinePointerUp}
                    onPointerCancel={handleTimelinePointerUp}
                    className="relative flex-1 h-10 rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] bg-[#f4f4f5] dark:bg-[var(--bg-elevated)] select-none touch-none cursor-pointer"
                  >
                    {/* Subtle timeline tick marks */}
                    <div className="absolute inset-0 flex justify-between items-center px-2 pointer-events-none opacity-35">
                      {Array.from({ length: 24 }, (_, idx) => (
                        <span
                          key={idx}
                          className={`w-px bg-[#71717a] ${
                            idx % 4 === 0 ? "h-4" : "h-2"
                          }`}
                        />
                      ))}
                    </div>

                    {/* Dimmed trimmed-out sections before Start & after End */}
                    <div
                      className="absolute inset-y-0 left-0 bg-black/30 dark:bg-black/55 rounded-l-[5px] pointer-events-none"
                      style={{ width: `${startPct}%` }}
                    />
                    <div
                      className="absolute inset-y-0 right-0 bg-black/30 dark:bg-black/55 rounded-r-[5px] pointer-events-none"
                      style={{ width: `${100 - endPct}%` }}
                    />

                    {/* Active Trim Window Highlight */}
                    <div
                      className="absolute inset-y-0 border-y-2 border-[#fb6b6a] bg-[#fb6b6a]/15 pointer-events-none"
                      style={{
                        left: `${startPct}%`,
                        width: `${Math.max(0, endPct - startPct)}%`,
                      }}
                    />

                    {/* Playhead Vertical Indicator */}
                    <div
                      className="absolute inset-y-0 w-[2px] bg-[#111827] dark:bg-white pointer-events-none z-10 -translate-x-1/2"
                      style={{ left: `${playheadPct}%` }}
                    >
                      <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#111827] dark:bg-white" />
                    </div>

                    {/* LINE 1: Draggable START Trim Handle Line */}
                    <div
                      role="slider"
                      aria-label="Trim start marker"
                      aria-valuemin={0}
                      aria-valuemax={trimEnd}
                      aria-valuenow={trimStart}
                      tabIndex={0}
                      onPointerDown={(e) => handleTimelinePointerDown(e, "start")}
                      style={{ left: `${startPct}%` }}
                      className="absolute -inset-y-1.5 w-10 -translate-x-1/2 z-20 touch-none cursor-ew-resize flex items-center justify-center group"
                    >
                      <span className="h-full w-[3px] rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)] group-hover:w-1 transition-all" />
                      <span
                        className={`absolute -top-6 px-1.5 py-0.5 rounded-[3px] bg-emerald-600 text-white font-mono text-[9px] whitespace-nowrap shadow transition-opacity ${
                          activeTimelineDrag === "start"
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        Start {formatTime(trimStart)}
                      </span>
                    </div>

                    {/* LINE 2: Draggable END Trim Handle Line */}
                    <div
                      role="slider"
                      aria-label="Trim end marker"
                      aria-valuemin={trimStart}
                      aria-valuemax={duration}
                      aria-valuenow={trimEnd}
                      tabIndex={0}
                      onPointerDown={(e) => handleTimelinePointerDown(e, "end")}
                      style={{ left: `${endPct}%` }}
                      className="absolute -inset-y-1.5 w-10 -translate-x-1/2 z-20 touch-none cursor-ew-resize flex items-center justify-center group"
                    >
                      <span className="h-full w-[3px] rounded-full bg-[#fb6b6a] shadow-[0_0_8px_rgba(251,107,106,0.85)] group-hover:w-1 transition-all" />
                      <span
                        className={`absolute -top-6 px-1.5 py-0.5 rounded-[3px] bg-[#fb6b6a] text-white font-mono text-[9px] whitespace-nowrap shadow transition-opacity ${
                          activeTimelineDrag === "end"
                            ? "opacity-100"
                            : "opacity-0 group-hover:opacity-100"
                        }`}
                      >
                        End {formatTime(trimEnd)}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs text-[#111827] dark:text-[var(--text-primary)]">
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </div>
                    <div className="font-mono text-[10px] text-[#fb6b6a]">
                      Clip: {formatTime(clipDuration)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  <span>
                    Drag the <span className="text-emerald-500 font-semibold">green Start line</span> and{" "}
                    <span className="text-[#fb6b6a] font-semibold">coral End line</span> directly on the timeline, or click anywhere to seek.
                  </span>
                </div>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <Card className="p-4 glass-card space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#e5e7eb] dark:border-[var(--border)]">
                <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  Trim &amp; Speed Options
                </span>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => {
                    setTrimStart(0);
                    setTrimEnd(duration);
                    if (videoRef.current) videoRef.current.currentTime = 0;
                  }}
                  className="inline-flex items-center gap-1 text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a] disabled:opacity-50"
                >
                  <RotateCcw className="h-3 w-3" />
                  Full Clip
                </button>
              </div>

              {/* Trim In Point — Editable Timer Input + Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                  <span>Trim In Point (Start)</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => applyTrimStart(currentTime, false)}
                      className="text-[10px] px-1.5 py-0.5 rounded-[4px] border glass-subtle hover:border-emerald-500 hover:text-emerald-500 transition-colors disabled:opacity-50"
                      title="Set Start to current playhead"
                    >
                      Set Now
                    </button>
                    <Input
                      type="text"
                      disabled={isExporting}
                      value={draftStart ?? formatTime(trimStart)}
                      aria-label="Trim start time"
                      onFocus={() => setDraftStart(formatTime(trimStart))}
                      onChange={(e) => setDraftStart(e.target.value)}
                      onBlur={() => commitTypedTime("start")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        } else if (e.key === "Escape") {
                          setDraftStart(null);
                          e.currentTarget.blur();
                        }
                      }}
                      placeholder="00:00.0"
                      className="h-7 w-24 px-2 font-mono text-xs text-right text-emerald-500 font-semibold"
                    />
                  </div>
                </div>
                <Slider
                  value={[trimStart]}
                  min={0}
                  max={duration}
                  step={0.1}
                  disabled={isExporting}
                  onValueChange={(v) => applyTrimStart(v[0], true)}
                />
              </div>

              {/* Trim Out Point — Editable Timer Input + Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                  <span>Trim Out Point (End)</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => applyTrimEnd(currentTime, false)}
                      className="text-[10px] px-1.5 py-0.5 rounded-[4px] border glass-subtle hover:border-[#fb6b6a] hover:text-[#fb6b6a] transition-colors disabled:opacity-50"
                      title="Set End to current playhead"
                    >
                      Set Now
                    </button>
                    <Input
                      type="text"
                      disabled={isExporting}
                      value={draftEnd ?? formatTime(trimEnd)}
                      aria-label="Trim end time"
                      onFocus={() => setDraftEnd(formatTime(trimEnd))}
                      onChange={(e) => setDraftEnd(e.target.value)}
                      onBlur={() => commitTypedTime("end")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.currentTarget.blur();
                        } else if (e.key === "Escape") {
                          setDraftEnd(null);
                          e.currentTarget.blur();
                        }
                      }}
                      placeholder="00:30.0"
                      className="h-7 w-24 px-2 font-mono text-xs text-right text-[#fb6b6a] font-semibold"
                    />
                  </div>
                </div>
                <Slider
                  value={[trimEnd]}
                  min={0}
                  max={duration}
                  step={0.1}
                  disabled={isExporting}
                  onValueChange={(v) => applyTrimEnd(v[0], true)}
                />
                <p className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  Type `MM:SS.d` (e.g. `02:16.5`), `HH:MM:SS`, or seconds and press Enter.
                </p>
              </div>

              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-2">
                <div className="flex justify-between text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                  <span>Playback Speed</span>
                  <span className="font-mono text-[#fb6b6a]">
                    {playbackSpeed === 1 ? "1x (Original)" : `${playbackSpeed.toFixed(2)}x`}
                  </span>
                </div>
                <Slider
                  value={[playbackSpeed * 100]}
                  min={25}
                  max={200}
                  step={5}
                  disabled={isExporting}
                  onValueChange={([v]) => setPlaybackSpeed(Number((v / 100).toFixed(2)))}
                />
                <div className="grid grid-cols-4 gap-1">
                  {VIDEO_SPEED_PRESETS.map((s) => (
                    <button
                      key={s}
                      disabled={isExporting}
                      onClick={() => setPlaybackSpeed(s)}
                      className={`py-1 text-[11px] font-mono rounded-[4px] border transition-colors disabled:opacity-50 ${
                        Math.abs(playbackSpeed - s) < 0.01
                          ? "bg-[#fb6b6a] text-white border-transparent font-medium"
                          : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                      }`}
                    >
                      {s === 1 ? "1x Orig" : `${s}x`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-1.5">
                <div className="flex justify-between text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                  <span>Export Frame Rate (FPS)</span>
                  <span className="font-mono text-[#fb6b6a]">
                    {exportFps === "original" || exportFps === "auto" ? "Original FPS" : `${exportFps} FPS`}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(["original", 30, 60] as ExportFpsOption[]).map((fpsOpt) => (
                    <button
                      key={String(fpsOpt)}
                      disabled={isExporting}
                      onClick={() => setExportFps(fpsOpt)}
                      className={`py-1 text-[11px] font-mono rounded-[4px] border transition-colors disabled:opacity-50 ${
                        exportFps === fpsOpt
                          ? "bg-[#fb6b6a] text-white border-transparent font-medium"
                          : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                      }`}
                    >
                      {fpsOpt === "original" ? "Original" : `${fpsOpt} FPS`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                <Label className="text-xs text-[#111827] dark:text-[var(--text-primary)]">Mute Audio</Label>
                <Switch
                  checked={muteAudio}
                  onCheckedChange={setMuteAudio}
                  disabled={isExporting}
                />
              </div>
            </Card>

            {exportedClip && (
              <div ref={exportedCardRef}>
                <Card className="p-4 border-emerald-500/40 bg-emerald-500/5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <span>Exported Clip Preview</span>
                    <span className="font-mono text-[11px]">{formatBytes(exportedClip.sizeBytes)}</span>
                  </div>
                  <video
                    key={exportedClip.url}
                    src={exportedClip.url}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-[180px] rounded-[6px] bg-black border border-[#e5e7eb] dark:border-[var(--border)]"
                  />
                  <a
                    href={exportedClip.url}
                    download={exportedClip.fileName}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[6px] bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Trimmed Video ({formatBytes(exportedClip.sizeBytes)})
                  </a>
                  <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    If your browser blocked automatic download after a long trim, click Download above.
                  </p>
                </Card>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
