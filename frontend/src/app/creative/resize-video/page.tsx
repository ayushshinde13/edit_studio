"use client";

import * as React from "react";
import {
  Maximize,
  Video,
  Upload,
  Download,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Lock,
  Unlock,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/design-system/primitives/input";
import { Switch } from "@/components/ui/switch";
import { formatBytes, formatTime } from "@/lib/utils";
import { analytics } from "@/lib/analytics/tracker";
import {
  VIDEO_FILE_ACCEPT,
  safePlayVideo as safePlayMedia,
  safePauseVideo as safePauseMedia,
  resolveVideoDuration,
  exportProcessedVideo,
  triggerVideoDownload,
} from "@/lib/video/videoMedia";
import { transcodeVideoForBrowser } from "@/lib/video/ffmpegTranscode";
import {
  ExportFpsOption,
  VIDEO_SPEED_PRESETS,
} from "@/lib/video/webcodecsExporter";
import {
  scheduleToolWorkspaceSave,
  flushToolWorkspaceSave,
  loadToolWorkspace,
} from "@/lib/storage/indexeddb";

interface VideoPreset {
  label: string;
  ratio: string;
  w: number;
  h: number;
}

const VIDEO_PRESETS: VideoPreset[] = [
  { label: "YouTube / Landscape 1080p", ratio: "16:9", w: 1920, h: 1080 },
  { label: "YouTube / HD 720p", ratio: "16:9", w: 1280, h: 720 },
  { label: "TikTok / Reels / Shorts", ratio: "9:16", w: 1080, h: 1920 },
  { label: "Vertical HD", ratio: "9:16", w: 720, h: 1280 },
  { label: "Instagram Square", ratio: "1:1", w: 1080, h: 1080 },
  { label: "Instagram Portrait", ratio: "4:5", w: 1080, h: 1350 },
  { label: "Classic 4:3", ratio: "4:3", w: 1440, h: 1080 },
  { label: "SD Web", ratio: "16:9", w: 854, h: 480 },
];

type FitMode = "contain" | "cover" | "stretch";
type BackdropMode = "blur" | "#000000" | "#ffffff" | "#18181b";
type QualityPreset = "high" | "balanced" | "compact";

const BITRATE_MAP: Record<QualityPreset, { label: string; bps: number }> = {
  high: { label: "High (8 Mbps)", bps: 8_000_000 },
  balanced: { label: "Balanced (4 Mbps)", bps: 4_000_000 },
  compact: { label: "Compact (1.5 Mbps)", bps: 1_500_000 },
};

function makeEven(n: number): number {
  const clamped = Math.max(64, Math.min(3840, Math.round(n)));
  return clamped % 2 === 0 ? clamped : clamped + 1;
}

export default function ResizeVideoPage() {
  const [videoSrc, setVideoSrc] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState("video.mp4");
  const [fileSize, setFileSize] = React.useState(0);
  const [origDims, setOrigDims] = React.useState({ w: 1280, h: 720 });
  const [duration, setDuration] = React.useState(0);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);

  // Resize configuration
  const [mode, setMode] = React.useState<"preset" | "exact" | "percent">("preset");
  const [targetWidth, setTargetWidth] = React.useState(1080);
  const [targetHeight, setTargetHeight] = React.useState(1920);
  const [lockAspect, setLockAspect] = React.useState(true);
  const [percentScale, setPercentScale] = React.useState(75);
  const [fitMode, setFitMode] = React.useState<FitMode>("contain");
  const [backdrop, setBackdrop] = React.useState<BackdropMode>("blur");
  const [quality, setQuality] = React.useState<QualityPreset>("balanced");
  const [playbackSpeed, setPlaybackSpeed] = React.useState(1.0);
  const [exportFps, setExportFps] = React.useState<ExportFpsOption>("original");
  const [muteAudio, setMuteAudio] = React.useState(false);

  // Export state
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
  } | null>(null);
  const cancelExportRef = React.useRef(false);
  const isExportingRef = React.useRef(false);
  const isTranscodingRef = React.useRef(false);
  const hasAutoTranscodedRef = React.useRef(false);
  const uploadedFileRef = React.useRef<File | null>(null);
  const playPromiseRef = React.useRef<Promise<void> | null>(null);
  const exportedUrlRef = React.useRef<string | null>(null);
  const hasRestoredRef = React.useRef(false);

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const blurCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = React.useRef<number | null>(null);

  const computedSize = React.useMemo(() => {
    if (mode === "percent") {
      return {
        w: makeEven((origDims.w * percentScale) / 100),
        h: makeEven((origDims.h * percentScale) / 100),
      };
    }
    return {
      w: makeEven(targetWidth || origDims.w),
      h: makeEven(targetHeight || origDims.h),
    };
  }, [mode, percentScale, targetWidth, targetHeight, origDims]);

  // Draw the current video frame onto the target-resolution canvas
  const renderFrame = React.useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;

    const tw = computedSize.w;
    const th = computedSize.h;
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sw = video.videoWidth || origDims.w;
    const sh = video.videoHeight || origDims.h;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (fitMode === "stretch") {
      ctx.drawImage(video, 0, 0, tw, th);
      return;
    }

    if (fitMode === "cover") {
      const scale = Math.max(tw / sw, th / sh);
      const rw = sw * scale;
      const rh = sh * scale;
      const ox = (tw - rw) / 2;
      const oy = (th - rh) / 2;
      ctx.drawImage(video, ox, oy, rw, rh);
      return;
    }

    // Contain mode: fill backdrop first
    if (backdrop === "blur") {
      if (!blurCanvasRef.current) {
        blurCanvasRef.current = document.createElement("canvas");
      }
      const bCanvas = blurCanvasRef.current;
      bCanvas.width = 48;
      bCanvas.height = 48;
      const bCtx = bCanvas.getContext("2d");
      if (bCtx) {
        bCtx.imageSmoothingEnabled = true;
        bCtx.drawImage(video, 0, 0, 48, 48);
        const bgScale = Math.max(tw / sw, th / sh) * 1.1;
        const brw = sw * bgScale;
        const brh = sh * bgScale;
        ctx.drawImage(bCanvas, (tw - brw) / 2, (th - brh) / 2, brw, brh);
        ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
        ctx.fillRect(0, 0, tw, th);
      }
    } else {
      ctx.fillStyle = backdrop;
      ctx.fillRect(0, 0, tw, th);
    }

    const scale = Math.min(tw / sw, th / sh);
    const rw = sw * scale;
    const rh = sh * scale;
    const ox = (tw - rw) / 2;
    const oy = (th - rh) / 2;
    ctx.drawImage(video, ox, oy, rw, rh);
  }, [computedSize, origDims, fitMode, backdrop]);

  // Continuous render loop while playing preview
  React.useEffect(() => {
    const v = videoRef.current;
    if (v && !isExportingRef.current) {
      v.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoSrc]);

  React.useEffect(() => {
    let active = true;
    const loop = () => {
      if (!active) return;
      if (videoRef.current && isPlaying && !isExportingRef.current) {
        renderFrame();
        setCurrentTime(videoRef.current.currentTime);
      }
      animFrameRef.current = requestAnimationFrame(loop);
    };
    animFrameRef.current = requestAnimationFrame(loop);
    return () => {
      active = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isPlaying, renderFrame]);

  // Re-render paused frame whenever parameters change
  React.useEffect(() => {
    const v = videoRef.current;
    if (v && !isExportingRef.current) {
      v.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoSrc]);

  React.useEffect(() => {
    if (!isPlaying && !isExportingRef.current) {
      renderFrame();
    }
  }, [renderFrame, isPlaying, currentTime]);

  // Cleanup object URLs on unmount/change
  React.useEffect(() => {
    const v = videoRef.current;
    if (v && !isExportingRef.current) {
      v.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoSrc]);

  React.useEffect(() => {
    return () => {
      if (videoSrc) URL.revokeObjectURL(videoSrc);
    };
  }, [videoSrc]);

  React.useEffect(() => {
    const v = videoRef.current;
    if (v && !isExportingRef.current) {
      v.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoSrc]);

  React.useEffect(() => {
    return () => {
      if (exportedUrlRef.current) URL.revokeObjectURL(exportedUrlRef.current);
    };
  }, []);

  const loadVideoFile = React.useCallback((f: File | undefined | null) => {
    if (!f) return;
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
    setVideoSrc((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(f);
    });
    setFileName(f.name);
    setFileSize(f.size);
    setIsPlaying(false);
    setCurrentTime(0);
  }, []);

  React.useEffect(() => {
    const v = videoRef.current;
    if (v && !isExportingRef.current) {
      v.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoSrc]);

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("resize-video", projectId).then((ws) => {
      if (cancelled) return;
      if (ws && ws.files[0]) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        if (st.mode === "preset" || st.mode === "exact" || st.mode === "percent") setMode(st.mode);
        if (typeof st.targetWidth === "number") setTargetWidth(st.targetWidth);
        if (typeof st.targetHeight === "number") setTargetHeight(st.targetHeight);
        if (typeof st.lockAspect === "boolean") setLockAspect(st.lockAspect);
        if (typeof st.percentScale === "number") setPercentScale(st.percentScale);
        if (st.fitMode === "contain" || st.fitMode === "cover" || st.fitMode === "stretch") {
          setFitMode(st.fitMode);
        }
        if (
          st.backdrop === "blur" ||
          st.backdrop === "#000000" ||
          st.backdrop === "#ffffff" ||
          st.backdrop === "#18181b"
        ) {
          setBackdrop(st.backdrop);
        }
        if (st.quality === "high" || st.quality === "balanced" || st.quality === "compact") {
          setQuality(st.quality);
        }
        if (typeof st.muteAudio === "boolean") setMuteAudio(st.muteAudio);
        loadVideoFile(ws.files[0].file);
      }
      hasRestoredRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [loadVideoFile]);

  React.useEffect(() => {
    const v = videoRef.current;
    if (v && !isExportingRef.current) {
      v.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoSrc]);

  React.useEffect(() => {
    if (!hasRestoredRef.current || !uploadedFileRef.current || !videoSrc) return;
    const f = uploadedFileRef.current;
    scheduleToolWorkspaceSave(
      {
        toolId: "resize-video",
        toolName: "Video Resizer",
        category: "video",
        type: "video",
        route: "/creative/resize-video",
        files: [{ file: f }],
        state: {
          mode,
          targetWidth,
          targetHeight,
          lockAspect,
          percentScale,
          fitMode,
          backdrop,
          quality,
          muteAudio,
        },
      },
      240
    );
    return () => {
      flushToolWorkspaceSave("resize-video");
    };
  }, [
    videoSrc,
    mode,
    targetWidth,
    targetHeight,
    lockAspect,
    percentScale,
    fitMode,
    backdrop,
    quality,
    muteAudio,
  ]);

  const handleUnsupportedCodec = async () => {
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
      if (videoSrc) URL.revokeObjectURL(videoSrc);
      setVideoSrc(converted.url);
      setFileName(converted.fileName);
      setFileSize(converted.blob.size);
      setIsPlaying(false);
      setCurrentTime(0);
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
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    loadVideoFile(f);
  };

  const handleLoadedMetadata = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.videoWidth === 0 || v.videoHeight === 0) {
      await handleUnsupportedCodec();
      return;
    }
    const w = v.videoWidth;
    const h = v.videoHeight;
    setOrigDims({ w, h });
    const resolvedDur = await resolveVideoDuration(v, 10);
    setDuration(resolvedDur);
    if (mode === "exact") {
      setTargetWidth(w);
      setTargetHeight(h);
    }
    renderFrame();
  };

  const handleWidthChange = (val: number) => {
    const nextW = Math.max(64, Math.min(3840, val || 64));
    setTargetWidth(nextW);
    if (lockAspect && origDims.w > 0) {
      setTargetHeight(makeEven((nextW * origDims.h) / origDims.w));
    }
  };

  const handleHeightChange = (val: number) => {
    const nextH = Math.max(64, Math.min(3840, val || 64));
    setTargetHeight(nextH);
    if (lockAspect && origDims.h > 0) {
      setTargetWidth(makeEven((nextH * origDims.w) / origDims.h));
    }
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.paused || isPlaying) {
      await safePauseMedia(v, playPromiseRef);
      setIsPlaying(false);
    } else {
      v.muted = muteAudio;
      setIsPlaying(true);
      try {
        const started = await safePlayMedia(v, playPromiseRef);
        setIsPlaying(started);
      } catch {
        v.muted = true;
        setMuteAudio(true);
        try {
          const started = await safePlayMedia(v, playPromiseRef);
          setIsPlaying(started);
        } catch {
          setIsPlaying(false);
        }
      }
    }
  };

  const handleSeek = (sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = sec;
    setCurrentTime(sec);
    if (!isPlaying) renderFrame();
  };

  const handleExport = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !videoSrc) return;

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
      setIsPlaying(false);
      canvas.width = computedSize.w;
      canvas.height = computedSize.h;

      const totalDuration = Math.max(0.5, video.duration && Number.isFinite(video.duration) ? video.duration : duration || 5);
      const result = await exportProcessedVideo({
        video,
        playPromiseRef,
        duration: totalDuration,
        trimStart: 0,
        trimEnd: totalDuration,
        playbackSpeed,
        targetFps: exportFps,
        muteAudio,
        videoBitsPerSecond: BITRATE_MAP[quality].bps,
        sourceCanvas: canvas,
        drawFrame: renderFrame,
        onProgress: (pct, timeSec) => {
          setExportProgress(pct);
          setCurrentTime(timeSec);
        },
        isCancelled: () => cancelExportRef.current,
      });

      if (cancelExportRef.current) {
        setIsExporting(false);
        setExportProgress(0);
        return;
      }

      if (!result) {
        setExportError("Could not capture resized video frames in this browser.");
        setIsExporting(false);
        setExportProgress(0);
        return;
      }

      const base = fileName.replace(/\.[^/.]+$/, "");
      const outName = `${base}_${computedSize.w}x${computedSize.h}.${result.extension}`;
      const url = URL.createObjectURL(result.blob);
      exportedUrlRef.current = url;
      setExportedClip({ url, fileName: outName });
      triggerVideoDownload(url, outName);
      analytics.track({
        action: "tool_process",
        category: "video",
        tool: "resize_video",
        backend_used: "wasm",
      });
      analytics.track({
        action: "tool_export",
        category: "video",
        tool: "resize_video",
        backend_used: "wasm",
        metadata: { width: computedSize.w, height: computedSize.h, extension: result.extension },
      });

      setIsExporting(false);
      setExportProgress(0);
      video.currentTime = 0;
      setCurrentTime(0);
    } catch (err) {
      console.error("Video resize export failed:", err);
      analytics.track({
        action: "tool_error",
        category: "video",
        tool: "resize_video",
        ok: false,
        error_type: "VideoResizeFailed",
        backend_used: "wasm",
      });
      setIsExporting(false);
      setExportProgress(0);
      setExportError(
        err instanceof Error ? err.message : "Failed to resize and export video."
      );
    } finally {
      isExportingRef.current = false;
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5e7eb] dark:border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <Maximize className="h-5 w-5 text-[#fb6b6a]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
              Video Resizer & Aspect Ratio Converter
            </h1>
          </div>
          <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
            Resize videos for TikTok, Reels, YouTube, or exact dimensions. 100% client-side with zero uploads.
          </p>
        </div>

        {videoSrc && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                setVideoSrc(null);
                setIsPlaying(false);
              }}
              disabled={isExporting}
            >
              <RotateCcw className="h-3 w-3 mr-1" />
              Change Video
            </Button>
            <Button
              onClick={handleExport}
              disabled={isExporting || Boolean(transcodeStatus)}
              className="h-8 text-xs px-3"
            >
              <Download className="h-3 w-3 mr-1" />
              {isExporting
                ? `Resizing (${exportProgress}%)...`
                : `Export ${computedSize.w}×${computedSize.h}`}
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
          <span>Resized video ready: <span className="font-mono">{exportedClip.fileName}</span></span>
          <a
            href={exportedClip.url}
            download={exportedClip.fileName}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[5px] bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-colors"
          >
            <Download className="h-3 w-3" />
            Download Video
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
            <Upload className="h-8 w-8 text-[#fb6b6a] mb-2" />
            <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
              Select or drop a video file to resize
            </span>
            <span className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] mt-1">
              Supports MP4, WebM, MOV, MKV · Processed privately in your browser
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Live Resized Output Preview */}
          <div className="lg:col-span-8 space-y-3">
            <Card className="p-4 glass-card flex flex-col items-center justify-center overflow-hidden">
              <div className="w-full flex items-center justify-between text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] mb-2.5">
                <span className="truncate max-w-[260px]">
                  {fileName} ({formatBytes(fileSize)})
                </span>
                <span>
                  {origDims.w}×{origDims.h} →{" "}
                  <strong className="text-[#fb6b6a]">
                    {computedSize.w}×{computedSize.h}
                  </strong>
                </span>
              </div>

              <div className="relative w-full flex items-center justify-center bg-[#09090b] rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] p-2 min-h-[340px]">
                <video
                  ref={videoRef}
                  src={videoSrc}
                  preload="auto"
                  onLoadedMetadata={handleLoadedMetadata}
                  onLoadedData={renderFrame}
                  onCanPlay={renderFrame}
                  onSeeked={renderFrame}
                  onEnded={() => setIsPlaying(false)}
                  onError={() => {
                    if (videoSrc) {
                      void handleUnsupportedCodec();
                    }
                  }}
                  muted={muteAudio}
                  playsInline
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: 1,
                    height: 1,
                    opacity: 0,
                    pointerEvents: "none",
                    zIndex: -1,
                  }}
                />
                <canvas
                  ref={canvasRef}
                  className="max-h-[400px] max-w-full w-auto h-auto object-contain rounded-[4px]"
                />
              </div>

              {/* Transport Bar */}
              <div className="w-full flex items-center justify-between gap-3 mt-3 pt-3 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                <Button
                  size="icon"
                  className="h-8 w-8 rounded-[6px] shrink-0"
                  onClick={togglePlay}
                  disabled={isExporting}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </Button>

                <div className="flex-1">
                  <Slider
                    value={[currentTime]}
                    min={0}
                    max={duration || 10}
                    step={0.1}
                    onValueChange={(v) => handleSeek(v[0])}
                    disabled={isExporting}
                  />
                </div>

                <span className="font-mono text-xs text-[#6b7280] dark:text-[var(--text-muted)] shrink-0">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>

                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0"
                  onClick={() => {
                    const next = !muteAudio;
                    setMuteAudio(next);
                    if (videoRef.current) videoRef.current.muted = next;
                  }}
                  title={muteAudio ? "Unmute audio" : "Mute audio"}
                >
                  {muteAudio ? (
                    <VolumeX className="h-4 w-4 text-red-500" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </Card>

            {isExporting && (
              <Card className="p-3 border-[#fb6b6a]/40 bg-[#fff5f5] dark:bg-[var(--bg-burgundy)]/45 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  <span>
                    Rendering resized video ({computedSize.w}×{computedSize.h}) — {exportProgress}%
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      cancelExportRef.current = true;
                    }}
                    className="text-[11px] text-red-500 underline"
                  >
                    Cancel
                  </button>
                </div>
                <div className="w-full bg-white dark:bg-black/40 h-1.5 rounded-full overflow-hidden border border-[#e5e7eb] dark:border-[var(--border)]">
                  <div
                    className="bg-[#fb6b6a] h-full transition-all duration-100"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              </Card>
            )}
          </div>

          {/* Right: Resize Settings */}
          <div className="lg:col-span-4 space-y-4">
            <Card className="p-4 glass-card space-y-4">
              <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] pb-2 border-b border-[#e5e7eb] dark:border-[var(--border)] flex items-center gap-1.5">
                <Video className="h-3.5 w-3.5 text-[#fb6b6a]" />
                <span>Resize Parameters</span>
              </div>

              {/* Mode Selector */}
              <div className="grid grid-cols-3 gap-1 bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] p-0.5 rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)]">
                {(["preset", "exact", "percent"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`py-1 text-[11px] rounded-[4px] font-medium transition-colors ${
                      mode === m
                        ? "bg-[#fb6b6a] text-white"
                        : "text-[#6b7280] dark:text-[var(--text-muted)]"
                    }`}
                  >
                    {m === "preset" ? "Presets" : m === "exact" ? "Exact Px" : "Scale %"}
                  </button>
                ))}
              </div>

              {/* Presets */}
              {mode === "preset" && (
                <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
                  {VIDEO_PRESETS.map((p) => (
                    <button
                      key={`${p.label}-${p.w}x${p.h}`}
                      onClick={() => {
                        setTargetWidth(p.w);
                        setTargetHeight(p.h);
                      }}
                      className={`w-full text-left p-2 rounded-[4px] text-xs flex items-center justify-between border transition-colors ${
                        targetWidth === p.w && targetHeight === p.h
                          ? "bg-[#fb6b6a]/10 border-[#fb6b6a] text-[#fb6b6a] font-medium"
                          : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                      }`}
                    >
                      <span className="truncate">{p.label}</span>
                      <span className="font-mono text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] shrink-0 ml-2">
                        {p.ratio} · {p.w}×{p.h}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Exact Pixels */}
              {mode === "exact" && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                        Width (px)
                      </Label>
                      <Input
                        type="number"
                        min={64}
                        max={3840}
                        step={2}
                        value={targetWidth}
                        onChange={(e) => handleWidthChange(Number(e.target.value))}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                        Height (px)
                      </Label>
                      <Input
                        type="number"
                        min={64}
                        max={3840}
                        step={2}
                        value={targetHeight}
                        onChange={(e) => handleHeightChange(Number(e.target.value))}
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLockAspect(!lockAspect)}
                    className="flex items-center gap-1.5 text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a]"
                  >
                    {lockAspect ? (
                      <Lock className="h-3 w-3 text-[#fb6b6a]" />
                    ) : (
                      <Unlock className="h-3 w-3" />
                    )}
                    <span>{lockAspect ? "Aspect Ratio Locked" : "Aspect Ratio Unlocked"}</span>
                  </button>
                </div>
              )}

              {/* Scale Percentage */}
              {mode === "percent" && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                    <span>Scale Factor</span>
                    <span className="font-mono text-[#fb6b6a] font-semibold">
                      {percentScale}% ({computedSize.w}×{computedSize.h})
                    </span>
                  </div>
                  <Slider
                    value={[percentScale]}
                    min={20}
                    max={150}
                    step={5}
                    onValueChange={(v) => setPercentScale(v[0])}
                  />
                </div>
              )}

              {/* Fit Mode */}
              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-2">
                <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  Framing Mode
                </Label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "contain", label: "Fit (Contain)" },
                      { id: "cover", label: "Fill (Crop)" },
                      { id: "stretch", label: "Stretch" },
                    ] as const
                  ).map((fm) => (
                    <button
                      key={fm.id}
                      onClick={() => setFitMode(fm.id)}
                      className={`py-1.5 px-1 text-[11px] rounded-[4px] border transition-colors ${
                        fitMode === fm.id
                          ? "bg-[#fb6b6a] text-white border-transparent font-medium"
                          : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                      }`}
                    >
                      {fm.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Backdrop Fill when Contain */}
              {fitMode === "contain" && (
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    Padding Backdrop
                  </Label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: "blur", label: "Blur" },
                        { id: "#000000", label: "Black" },
                        { id: "#ffffff", label: "White" },
                        { id: "#18181b", label: "Zinc" },
                      ] as const
                    ).map((bg) => (
                      <button
                        key={bg.id}
                        onClick={() => setBackdrop(bg.id)}
                        className={`py-1 text-[11px] rounded-[4px] border transition-colors ${
                          backdrop === bg.id
                            ? "bg-[#fb6b6a] text-white border-transparent font-medium"
                            : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Export Quality, Speed, FPS & Audio */}
              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    Output Quality
                  </Label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["high", "balanced", "compact"] as const).map((q) => (
                      <button
                        key={q}
                        onClick={() => setQuality(q)}
                        className={`py-1 text-[11px] capitalize rounded-[4px] border transition-colors ${
                          quality === q
                            ? "bg-[#fb6b6a] text-white border-transparent font-medium"
                            : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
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
                    {VIDEO_SPEED_PRESETS.map((sp) => (
                      <button
                        key={sp}
                        disabled={isExporting}
                        onClick={() => setPlaybackSpeed(sp)}
                        className={`py-1 text-[10px] font-mono rounded-[4px] border transition-colors disabled:opacity-50 ${
                          Math.abs(playbackSpeed - sp) < 0.01
                            ? "bg-[#fb6b6a] text-white border-transparent font-medium"
                            : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                        }`}
                      >
                        {sp === 1 ? "1x Orig" : `${sp}x`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    <span>Export FPS</span>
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
                        className={`py-1 text-[10px] font-mono rounded-[4px] border transition-colors disabled:opacity-50 ${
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

                <div className="flex items-center justify-between pt-1">
                  <Label className="text-xs text-[#111827] dark:text-[var(--text-primary)]">
                    Mute Audio Track
                  </Label>
                  <Switch checked={muteAudio} onCheckedChange={setMuteAudio} />
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
