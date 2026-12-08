"use client";

import * as React from "react";
import fixWebmDuration from "fix-webm-duration";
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
  const [muteAudio, setMuteAudio] = React.useState(false);

  // Export state
  const [isExporting, setIsExporting] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);
  const cancelExportRef = React.useRef(false);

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

  // Continuous render loop while playing
  React.useEffect(() => {
    let active = true;
    const loop = () => {
      if (!active) return;
      if (videoRef.current && isPlaying) {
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
    if (!isPlaying) {
      renderFrame();
    }
  }, [renderFrame, isPlaying, currentTime]);

  // Cleanup object URLs on unmount/change
  React.useEffect(() => {
    return () => {
      if (videoSrc) URL.revokeObjectURL(videoSrc);
    };
  }, [videoSrc]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (videoSrc) URL.revokeObjectURL(videoSrc);
    setVideoSrc(URL.createObjectURL(f));
    setFileName(f.name);
    setFileSize(f.size);
    setIsPlaying(false);
    setCurrentTime(0);
    e.target.value = "";
  };

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    const w = v.videoWidth || 1280;
    const h = v.videoHeight || 720;
    setOrigDims({ w, h });
    setDuration(v.duration || 0);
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
    if (isPlaying) {
      v.pause();
      setIsPlaying(false);
    } else {
      v.muted = muteAudio;
      try {
        await v.play();
        setIsPlaying(true);
      } catch {
        v.muted = true;
        setMuteAudio(true);
        await v.play();
        setIsPlaying(true);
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

    cancelExportRef.current = false;
    setIsExporting(true);
    setExportProgress(2);

    try {
      video.pause();
      setIsPlaying(false);

      canvas.width = computedSize.w;
      canvas.height = computedSize.h;

      const totalDuration = Math.max(0.5, video.duration || duration || 5);

      video.currentTime = 0;
      await new Promise<void>((res) => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        const onSeeked = () => {
          if (timer) clearTimeout(timer);
          video.removeEventListener("seeked", onSeeked);
          res();
        };
        timer = setTimeout(onSeeked, 800);
        video.addEventListener("seeked", onSeeked, { once: true });
      });

      renderFrame();

      let mimeType = "video/webm;codecs=vp9,opus";
      let ext = "webm";
      if (typeof MediaRecorder !== "undefined") {
        if (MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")) {
          mimeType = "video/webm;codecs=vp9,opus";
        } else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")) {
          mimeType = "video/webm;codecs=vp8,opus";
        } else if (MediaRecorder.isTypeSupported("video/webm")) {
          mimeType = "video/webm";
        } else if (MediaRecorder.isTypeSupported("video/mp4")) {
          mimeType = "video/mp4";
          ext = "mp4";
        }
      }

      const canvasStream = canvas.captureStream(30);
      let audioTracks: MediaStreamTrack[] = [];
      if (!muteAudio) {
        try {
          const captureVideo = video as HTMLVideoElement & {
            captureStream?: () => MediaStream;
            mozCaptureStream?: () => MediaStream;
          };
          const videoStream =
            typeof captureVideo.captureStream === "function"
              ? captureVideo.captureStream()
              : typeof captureVideo.mozCaptureStream === "function"
              ? captureVideo.mozCaptureStream()
              : null;
          if (videoStream) {
            audioTracks = videoStream.getAudioTracks();
          }
        } catch (err) {
          console.warn("Audio track capture skipped:", err);
        }
      }

      const combinedStream = new MediaStream([
        ...canvasStream.getVideoTracks(),
        ...audioTracks,
      ]);

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: BITRATE_MAP[quality].bps,
      });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        video.pause();
        if (cancelExportRef.current || chunks.length === 0) {
          setIsExporting(false);
          setExportProgress(0);
          return;
        }

        const rawBlob = new Blob(chunks, { type: mimeType });
        let finalBlob = rawBlob;

        if (mimeType.includes("webm")) {
          try {
            finalBlob = await fixWebmDuration(rawBlob, Math.round(totalDuration * 1000));
          } catch (err) {
            console.warn("Could not patch WebM duration:", err);
          }
        }

        const url = URL.createObjectURL(finalBlob);
        const a = document.createElement("a");
        a.href = url;
        const base = fileName.replace(/\.[^/.]+$/, "");
        a.download = `${base}_${computedSize.w}x${computedSize.h}.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        setTimeout(() => URL.revokeObjectURL(url), 45000);
        setIsExporting(false);
        setExportProgress(0);
        video.currentTime = 0;
      };

      recorder.start(100);
      video.muted = muteAudio;
      video.playbackRate = 1.0;
      await video.play();

      const startWallTime = performance.now();
      let isStopping = false;

      const stopRecording = () => {
        if (isStopping) return;
        isStopping = true;
        try {
          if (recorder.state === "recording") {
            recorder.requestData();
            recorder.stop();
          }
        } catch (err) {
          console.warn("Stop recorder error:", err);
        }
      };

      const checkLoop = () => {
        if (cancelExportRef.current) {
          stopRecording();
          video.pause();
          return;
        }

        renderFrame();

        const elapsed = Math.max(0, video.currentTime);
        const pct = Math.min(99, Math.max(1, Math.round((elapsed / totalDuration) * 100)));
        setExportProgress(pct);

        const wallElapsed = performance.now() - startWallTime;
        const hasStarted = wallElapsed > 450 || elapsed > 0.35;

        if (hasStarted && (video.ended || elapsed >= totalDuration - 0.05)) {
          stopRecording();
        } else {
          requestAnimationFrame(checkLoop);
        }
      };

      requestAnimationFrame(checkLoop);
    } catch (err) {
      console.error("Video resize export failed:", err);
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5e7eb] dark:border-[#27272a]">
        <div>
          <div className="flex items-center gap-2">
            <Maximize className="h-5 w-5 text-[#fb6b6a]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[#f4f4f5]">
              Video Resizer & Aspect Ratio Converter
            </h1>
          </div>
          <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa] mt-0.5">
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
              disabled={isExporting}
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

      {!videoSrc ? (
        <Card className="max-w-xl mx-auto p-8 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215]">
          <label className="flex flex-col items-center justify-center p-8 rounded-[6px] border border-dashed border-[#d1d5db] dark:border-[#3f3f46] hover:border-[#fb6b6a] dark:hover:border-[#fb6b6a] bg-[#fbfbfb] dark:bg-[#18181c] cursor-pointer transition-colors text-center">
            <Upload className="h-8 w-8 text-[#fb6b6a] mb-2" />
            <span className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
              Select or drop a video file to resize
            </span>
            <span className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] mt-1">
              Supports MP4, WebM, MOV · Processed privately in your browser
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Live Resized Output Preview */}
          <div className="lg:col-span-8 space-y-3">
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] flex flex-col items-center justify-center overflow-hidden">
              <div className="w-full flex items-center justify-between text-[11px] font-mono text-[#6b7280] dark:text-[#a1a1aa] mb-2.5">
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

              <div className="w-full flex items-center justify-center bg-[#09090b] rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] p-2 min-h-[340px]">
                <video
                  ref={videoRef}
                  src={videoSrc}
                  onLoadedMetadata={handleLoadedMetadata}
                  onEnded={() => setIsPlaying(false)}
                  muted={muteAudio}
                  playsInline
                  className="hidden"
                />
                <canvas
                  ref={canvasRef}
                  className="max-h-[400px] max-w-full w-auto h-auto object-contain rounded-[4px]"
                />
              </div>

              {/* Transport Bar */}
              <div className="w-full flex items-center justify-between gap-3 mt-3 pt-3 border-t border-[#e5e7eb] dark:border-[#27272a]">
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

                <span className="font-mono text-xs text-[#6b7280] dark:text-[#a1a1aa] shrink-0">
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
              <Card className="p-3 border-[#fb6b6a]/40 bg-[#fff5f5] dark:bg-[#201111] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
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
                <div className="w-full bg-white dark:bg-black/40 h-1.5 rounded-full overflow-hidden border border-[#e5e7eb] dark:border-[#27272a]">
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
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-4">
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] pb-2 border-b border-[#e5e7eb] dark:border-[#27272a] flex items-center gap-1.5">
                <Video className="h-3.5 w-3.5 text-[#fb6b6a]" />
                <span>Resize Parameters</span>
              </div>

              {/* Mode Selector */}
              <div className="grid grid-cols-3 gap-1 bg-[#fbfbfb] dark:bg-[#18181c] p-0.5 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a]">
                {(["preset", "exact", "percent"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`py-1 text-[11px] rounded-[4px] font-medium transition-colors ${
                      mode === m
                        ? "bg-[#fb6b6a] text-white"
                        : "text-[#6b7280] dark:text-[#a1a1aa]"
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
                          : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[#111827] dark:text-[#f4f4f5]"
                      }`}
                    >
                      <span className="truncate">{p.label}</span>
                      <span className="font-mono text-[10px] text-[#6b7280] dark:text-[#a1a1aa] shrink-0 ml-2">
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
                      <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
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
                      <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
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
                    className="flex items-center gap-1.5 text-[11px] text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#fb6b6a]"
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
                  <div className="flex justify-between text-xs text-[#6b7280] dark:text-[#a1a1aa]">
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
              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[#27272a] space-y-2">
                <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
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
                          : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[#111827] dark:text-[#f4f4f5]"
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
                  <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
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
                            : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[#111827] dark:text-[#f4f4f5]"
                        }`}
                      >
                        {bg.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Export Quality & Audio */}
              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[#27272a] space-y-2.5">
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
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
                            : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[#111827] dark:text-[#f4f4f5]"
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Label className="text-xs text-[#111827] dark:text-[#f4f4f5]">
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
