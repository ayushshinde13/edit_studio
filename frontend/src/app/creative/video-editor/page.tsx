"use client";

import * as React from "react";
import fixWebmDuration from "fix-webm-duration";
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
import { formatTime } from "@/lib/utils";

const MIN_CLIP_GAP = 0.5;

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
  const [muteAudio, setMuteAudio] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);
  const [exportError, setExportError] = React.useState<string | null>(null);
  const [exportedClip, setExportedClip] = React.useState<{
    url: string;
    fileName: string;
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

  const safePlayVideo = React.useCallback(async (video: HTMLVideoElement): Promise<boolean> => {
    const pending = video.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      throw err;
    });
    playPromiseRef.current = pending;
    await pending;
    playPromiseRef.current = null;
    return !video.paused;
  }, []);

  const safePauseVideo = React.useCallback(async (video: HTMLVideoElement) => {
    if (playPromiseRef.current) {
      try {
        await playPromiseRef.current;
      } catch {
        // Ignore abort/autoplay rejections before pausing
      }
      playPromiseRef.current = null;
    }
    if (!video.paused) {
      video.pause();
    }
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
    }
    setExportedClip(null);
    setExportError(null);
    const url = URL.createObjectURL(f);
    objectUrlRef.current = url;
    setIsPlaying(false);
    setCurrentTime(0);
    setVideoSrc(url);
  };

  const onLoadedMetadata = () => {
    if (videoRef.current) {
      const d = Math.max(MIN_CLIP_GAP, videoRef.current.duration || 60);
      const roundedDur = Math.round(d * 10) / 10;
      setDuration(roundedDur);
      setTrimStart(0);
      setTrimEnd(roundedDur);
      setDraftStart(null);
      setDraftEnd(null);
    }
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
    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
    }
    setExportedClip(null);
    cancelExportRef.current = false;
    isExportingRef.current = true;
    setIsExporting(true);
    setExportProgress(2);

    try {
      await safePauseVideo(video);
      setIsPlaying(false);

      // Seek to trimStart cleanly without hanging if playhead is already at trimStart
      if (Math.abs(video.currentTime - trimStart) > 0.04) {
        await new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            video.removeEventListener("seeked", done);
            resolve();
          };
          const timer = setTimeout(done, 800);
          video.addEventListener("seeked", done, { once: true });
          video.currentTime = trimStart;
        });
      }

      if (cancelExportRef.current) return;

      // Offscreen canvas capture ensures frames record reliably across all video codecs
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 720;
      const offscreen = document.createElement("canvas");
      offscreen.width = vw;
      offscreen.height = vh;
      const offCtx = offscreen.getContext("2d");
      if (offCtx && video.readyState >= 2) {
        offCtx.drawImage(video, 0, 0, vw, vh);
      }

      const canvasStream = offscreen.captureStream(30);

      type CaptureVideoElement = HTMLVideoElement & {
        captureStream?: () => MediaStream;
        mozCaptureStream?: () => MediaStream;
      };
      const capVideo = video as CaptureVideoElement;

      let audioTracks: MediaStreamTrack[] = [];
      if (!muteAudio) {
        try {
          const vStream =
            typeof capVideo.captureStream === "function"
              ? capVideo.captureStream()
              : typeof capVideo.mozCaptureStream === "function"
                ? capVideo.mozCaptureStream()
                : null;
          if (vStream) {
            audioTracks = vStream.getAudioTracks();
          }
        } catch (err) {
          console.warn("Audio track capture skipped:", err);
        }
      }

      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioTracks,
      ]);

      let mimeType = "";
      let extension = "webm";
      if (typeof MediaRecorder !== "undefined") {
        const candidates: Array<{ mime: string; ext: string }> = [
          { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
          { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
          { mime: "video/webm", ext: "webm" },
          { mime: "video/mp4", ext: "mp4" },
        ];
        const chosen = candidates.find((c) => MediaRecorder.isTypeSupported(c.mime));
        if (chosen) {
          mimeType = chosen.mime;
          extension = chosen.ext;
        }
      }

      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 6_000_000 })
          : new MediaRecorder(combinedStream);
      } catch {
        recorder = new MediaRecorder(combinedStream);
        mimeType = recorder.mimeType || "video/webm";
        extension = mimeType.includes("mp4") ? "mp4" : "webm";
      }

      const recordedChunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunks.push(event.data);
        }
      };

      const totalTrimDuration = Math.max(0.5, trimEnd - trimStart);

      const finishExport = async () => {
        await safePauseVideo(video);
        isExportingRef.current = false;

        if (cancelExportRef.current || recordedChunks.length === 0) {
          if (!cancelExportRef.current && recordedChunks.length === 0) {
            setExportError("Could not capture trimmed video frames in this browser.");
          }
          setIsExporting(false);
          setExportProgress(0);
          return;
        }

        const effectiveMime = recorder.mimeType || mimeType || "video/webm";
        const rawBlob = new Blob(recordedChunks, { type: effectiveMime });
        let finalBlob = rawBlob;

        const actualClipMs = Math.round((totalTrimDuration / Math.max(0.25, playbackSpeed)) * 1000);
        if (effectiveMime.includes("webm")) {
          try {
            finalBlob = await Promise.race([
              fixWebmDuration(rawBlob, actualClipMs),
              new Promise<Blob>((res) => setTimeout(() => res(rawBlob), 1500)),
            ]);
          } catch (e) {
            console.warn("Could not patch WebM duration:", e);
          }
        }

        const finalExt = effectiveMime.includes("mp4") ? "mp4" : extension;
        const outputFileName = `edito_trimmed_${Date.now()}.${finalExt}`;
        const downloadUrl = URL.createObjectURL(finalBlob);
        exportedUrlRef.current = downloadUrl;
        setExportedClip({ url: downloadUrl, fileName: outputFileName });

        const a = document.createElement("a");
        a.href = downloadUrl;
        a.download = outputFileName;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          if (a.parentNode) document.body.removeChild(a);
        }, 1000);

        setIsExporting(false);
        setExportProgress(0);
        video.currentTime = trimStart;
        setCurrentTime(trimStart);
      };

      recorder.onstop = finishExport;

      recorder.start(100);
      video.playbackRate = playbackSpeed;
      video.muted = muteAudio;

      try {
        await safePlayVideo(video);
      } catch {
        // Retry muted if browser blocks unmuted programmatic playback
        video.muted = true;
        await safePlayVideo(video);
      }

      const startWallTime = performance.now();
      let isStopping = false;

      const stopRecording = () => {
        if (isStopping) return;
        isStopping = true;
        video.removeEventListener("ended", stopRecording);
        try {
          if (recorder.state === "recording") {
            recorder.requestData();
            recorder.stop();
          }
        } catch (err) {
          console.warn("Stop recorder error:", err);
        }
      };

      video.addEventListener("ended", stopRecording, { once: true });

      const monitorLoop = () => {
        if (cancelExportRef.current) {
          stopRecording();
          return;
        }

        if (offCtx && video.readyState >= 2) {
          offCtx.drawImage(video, 0, 0, vw, vh);
        }

        const elapsed = Math.max(0, video.currentTime - trimStart);
        setCurrentTime(video.currentTime);
        const pct = Math.min(99, Math.max(2, Math.round((elapsed / totalTrimDuration) * 100)));
        setExportProgress(pct);

        const wallElapsed = performance.now() - startWallTime;
        const hasPlayedEnough = wallElapsed > 300 || elapsed > 0.1;

        if (hasPlayedEnough && (video.ended || video.currentTime >= trimEnd - 0.03)) {
          stopRecording();
        } else {
          requestAnimationFrame(monitorLoop);
        }
      };

      requestAnimationFrame(monitorLoop);
    } catch (err) {
      console.error("Video trim export error:", err);
      isExportingRef.current = false;
      setIsExporting(false);
      setExportProgress(0);
      setExportError(
        err instanceof Error ? err.message : "Failed to trim and export video clip."
      );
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
        accept="video/*"
        onChange={handleFileUpload}
        className="hidden"
      />

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5e7eb] dark:border-[#27272a]">
        <div>
          <div className="flex items-center gap-2">
            <Video className="h-5 w-5 text-[#fb6b6a]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[#f4f4f5]">
              Browser Video Trimmer &amp; Speed Editor
            </h1>
          </div>
          <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa] mt-0.5">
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
              disabled={isExporting}
              className="h-8 text-xs px-3"
            >
              <Download className="h-3 w-3 mr-1" />
              {isExporting ? `Rendering Trim (${exportProgress}%)...` : "Export Trimmed Clip"}
            </Button>
          </div>
        )}
      </div>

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
          <span>Trimmed video clip rendered and ready: <span className="font-mono">{exportedClip.fileName}</span></span>
          <a
            href={exportedClip.url}
            download={exportedClip.fileName}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[5px] bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-colors"
          >
            <Download className="h-3 w-3" />
            Download Clip
          </a>
        </div>
      )}

      {!videoSrc ? (
        <Card className="max-w-xl mx-auto p-8 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215]">
          <label className="flex flex-col items-center justify-center p-8 rounded-[6px] border border-dashed border-[#d1d5db] dark:border-[#3f3f46] hover:border-[#fb6b6a] dark:hover:border-[#fb6b6a] bg-[#fbfbfb] dark:bg-[#18181c] cursor-pointer transition-colors text-center">
            <Video className="h-8 w-8 text-[#fb6b6a] mb-2" />
            <span className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
              Select a video file to trim
            </span>
            <span className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] mt-1">
              Supports MP4, WebM, MOV (In-browser WebCodecs)
            </span>
            <input
              type="file"
              accept="video/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8">
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] flex flex-col items-center justify-center overflow-hidden space-y-3">
              <video
                ref={videoRef}
                src={videoSrc}
                onLoadedMetadata={onLoadedMetadata}
                onTimeUpdate={onTimeUpdate}
                muted={muteAudio}
                className="max-h-[400px] w-auto rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a]"
              />

              {/* Video Playback + Dual Start/End Trim Timeline Lines */}
              <div className="w-full pt-3 border-t border-[#e5e7eb] dark:border-[#27272a] space-y-2">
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
                    className="relative flex-1 h-10 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#f4f4f5] dark:bg-[#18181c] select-none touch-none cursor-pointer"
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
                      className="absolute -inset-y-1 w-4 -translate-x-1/2 z-20 cursor-ew-resize flex items-center justify-center group"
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
                      className="absolute -inset-y-1 w-4 -translate-x-1/2 z-20 cursor-ew-resize flex items-center justify-center group"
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
                    <div className="font-mono text-xs text-[#111827] dark:text-[#f4f4f5]">
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </div>
                    <div className="font-mono text-[10px] text-[#fb6b6a]">
                      Clip: {formatTime(clipDuration)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                  <span>
                    Drag the <span className="text-emerald-500 font-semibold">green Start line</span> and{" "}
                    <span className="text-[#fb6b6a] font-semibold">coral End line</span> directly on the timeline, or click anywhere to seek.
                  </span>
                </div>
              </div>
            </Card>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[#e5e7eb] dark:border-[#27272a]">
                <span className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
                  Trim &amp; Speed Options
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTrimStart(0);
                    setTrimEnd(duration);
                    if (videoRef.current) videoRef.current.currentTime = 0;
                  }}
                  className="inline-flex items-center gap-1 text-[10px] text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#fb6b6a]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Full Clip
                </button>
              </div>

              {/* Trim In Point — Editable Timer Input + Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6b7280] dark:text-[#a1a1aa]">
                  <span>Trim In Point (Start)</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyTrimStart(currentTime, false)}
                      className="text-[10px] px-1.5 py-0.5 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] hover:border-emerald-500 hover:text-emerald-500 transition-colors"
                      title="Set Start to current playhead"
                    >
                      Set Now
                    </button>
                    <Input
                      type="text"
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
                  onValueChange={(v) => applyTrimStart(v[0], true)}
                />
              </div>

              {/* Trim Out Point — Editable Timer Input + Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-[#6b7280] dark:text-[#a1a1aa]">
                  <span>Trim Out Point (End)</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyTrimEnd(currentTime, false)}
                      className="text-[10px] px-1.5 py-0.5 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] hover:border-[#fb6b6a] hover:text-[#fb6b6a] transition-colors"
                      title="Set End to current playhead"
                    >
                      Set Now
                    </button>
                    <Input
                      type="text"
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
                  onValueChange={(v) => applyTrimEnd(v[0], true)}
                />
                <p className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa]">
                  Type `MM:SS.d` (e.g. `02:16.5`), `HH:MM:SS`, or seconds and press Enter.
                </p>
              </div>

              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[#27272a] space-y-1.5">
                <div className="flex justify-between text-xs text-[#6b7280] dark:text-[#a1a1aa]">
                  <span>Playback Speed</span>
                  <span className="font-mono text-[#fb6b6a]">{playbackSpeed}x</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[0.5, 1.0, 1.5, 2.0].map((s) => (
                    <button
                      key={s}
                      onClick={() => setPlaybackSpeed(s)}
                      className={`py-1 text-xs font-mono rounded-[4px] border transition-colors ${
                        playbackSpeed === s
                          ? "bg-[#fb6b6a] text-white border-transparent"
                          : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[#111827] dark:text-[#f4f4f5]"
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#e5e7eb] dark:border-[#27272a]">
                <Label className="text-xs text-[#111827] dark:text-[#f4f4f5]">Mute Audio</Label>
                <Switch checked={muteAudio} onCheckedChange={setMuteAudio} />
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
