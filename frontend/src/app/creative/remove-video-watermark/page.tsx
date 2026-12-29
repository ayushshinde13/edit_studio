"use client";

import * as React from "react";
import Link from "next/link";
import {
  Video,
  Upload,
  Download,
  Play,
  Pause,
  Sparkles,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Move,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Plus,
  Trash2,
  Image as ImageIcon,
  MousePointerClick,
  Eraser,
  Paintbrush,
  Layers,
  CheckCircle2,
  PlayCircle,
  PencilLine,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { formatTime } from "@/lib/utils";
import { analytics } from "@/lib/analytics/tracker";
import {
  WatermarkBox,
  applyWatermarkRemovalToFrame,
} from "@/lib/video/videoWatermark";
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

type DragMode = "none" | "draw" | "move" | "resize-nw" | "resize-ne" | "resize-se" | "resize-sw";

export default function RemoveVideoWatermarkPage() {
  const [videoSrc, setVideoSrc] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState<string>("video.mp4");
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const [videoDims, setVideoDims] = React.useState<{ width: number; height: number }>({
    width: 1280,
    height: 720,
  });

  // Default circular selector (Starts in Real Clean Background Clone mode with Zero Blur)
  const [boxes, setBoxes] = React.useState<WatermarkBox[]>([
    {
      id: "box_1",
      name: "Watermark",
      x: 72,
      y: 83,
      width: 22,
      height: 11,
      shape: "circle",
      mode: "clone",
      cloneDirection: "auto",
      feather: 0,
      blurIntensity: 0,
      mosaicSize: 12,
      enabled: true,
    },
  ]);
  const [selectedBoxId, setSelectedBoxId] = React.useState<string>("box_1");

  // Playback, Audio & Compare
  const [isMuted, setIsMuted] = React.useState(false);
  const [volume, setVolume] = React.useState(1.0);
  const [playbackSpeed, setPlaybackSpeed] = React.useState(1.0);
  const [exportFps, setExportFps] = React.useState<ExportFpsOption>("original");
  const [compareOriginal, setCompareOriginal] = React.useState(false);
  const [showBoxOverlay, setShowBoxOverlay] = React.useState(true);
  const [previewMode, setPreviewMode] = React.useState<"editor" | "result">("editor");
  const [showAdvanced, setShowAdvanced] = React.useState(false);
  const [trimStart, setTrimStart] = React.useState(0);
  const [trimEnd, setTrimEnd] = React.useState(0);

  // CURSOR INTERACTION STATE (Drawing, Moving, Resizing from any corner)
  const [dragMode, setDragMode] = React.useState<DragMode>("none");
  const dragStartRef = React.useRef<{
    startXPercent: number;
    startYPercent: number;
    boxSnapshot: WatermarkBox;
  } | null>(null);

  // Export State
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
    signature: string;
  } | null>(null);
  const cancelExportRef = React.useRef(false);
  const isExportingRef = React.useRef(false);
  const isTranscodingRef = React.useRef(false);
  const hasAutoTranscodedRef = React.useRef(false);
  const uploadedFileRef = React.useRef<File | null>(null);
  const playPromiseRef = React.useRef<Promise<void> | null>(null);
  const exportedUrlRef = React.useRef<string | null>(null);
  const hasRestoredRef = React.useRef(false);
  const pendingRestoredTrimRef = React.useRef<{ start: number; end: number } | null>(null);

  // DOM Refs
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const stageRef = React.useRef<HTMLDivElement | null>(null);
  const animFrameRef = React.useRef<number | null>(null);

  // Render Frame on Canvas
  const renderFrame = React.useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    if (!compareOriginal) {
      applyWatermarkRemovalToFrame(ctx, canvas.width, canvas.height, boxes);
    }
  }, [boxes, compareOriginal]);

  // Animation Loop when playing
  React.useEffect(() => {
    let active = true;

    const animLoop = () => {
      if (!active) return;
      if (videoRef.current && isPlaying && !isExportingRef.current) {
        renderFrame();
        setCurrentTime(videoRef.current.currentTime);

        if (trimEnd > 0 && videoRef.current.currentTime >= trimEnd) {
          videoRef.current.currentTime = trimStart;
        }
      }
      animFrameRef.current = requestAnimationFrame(animLoop);
    };

    animFrameRef.current = requestAnimationFrame(animLoop);
    return () => {
      active = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isPlaying, renderFrame, trimEnd, trimStart]);

  React.useEffect(() => {
    const v = videoRef.current;
    if (v && !isExportingRef.current) {
      v.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoSrc]);

  // Re-render when paused or updated
  React.useEffect(() => {
    if (!isPlaying && !isExportingRef.current) {
      renderFrame();
    }
  }, [renderFrame, isPlaying, currentTime, boxes, compareOriginal]);

  React.useEffect(() => {
    return () => {
      if (videoSrc) URL.revokeObjectURL(videoSrc);
    };
  }, [videoSrc]);

  React.useEffect(() => {
    return () => {
      if (exportedUrlRef.current) URL.revokeObjectURL(exportedUrlRef.current);
    };
  }, []);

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

  // Load video metadata
  const handleLoadedMetadata = async () => {
    const v = videoRef.current;
    if (!v) return;

    if (v.videoWidth === 0 || v.videoHeight === 0) {
      await handleUnsupportedCodec();
      return;
    }

    const w = v.videoWidth;
    const h = v.videoHeight;
    const d = await resolveVideoDuration(v, 10);

    setVideoDims({ width: w, height: h });
    setDuration(d);
    if (pendingRestoredTrimRef.current) {
      const s = Math.max(0, Math.min(d, pendingRestoredTrimRef.current.start));
      const e = Math.max(s, Math.min(d, pendingRestoredTrimRef.current.end || d));
      setTrimStart(s);
      setTrimEnd(e);
      pendingRestoredTrimRef.current = null;
    } else {
      setTrimStart(0);
      setTrimEnd(d);
    }
    v.muted = isMuted;
    v.volume = volume;

    if (canvasRef.current) {
      canvasRef.current.width = w;
      canvasRef.current.height = h;
    }
    renderFrame();
  };

  // Sync mute & volume changes directly onto HTMLVideoElement
  React.useEffect(() => {
    const v = videoRef.current;
    if (v) {
      v.muted = isMuted;
      v.volume = volume;
    }
  }, [isMuted, volume]);

  const loadVideoFile = React.useCallback((file: File | undefined | null) => {
    if (!file) return;
    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
    }
    uploadedFileRef.current = file;
    hasAutoTranscodedRef.current = false;
    isTranscodingRef.current = false;
    setTranscodeStatus(null);
    setExportedClip(null);
    setPreviewMode("editor");
    setShowBoxOverlay(true);
    setExportError(null);
    const url = URL.createObjectURL(file);
    setVideoSrc((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    setFileName(file.name);
    setIsPlaying(false);
    setCurrentTime(0);
    setIsMuted(false);
    setVolume(1.0);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("remove-video-watermark", projectId).then((ws) => {
      if (cancelled) return;
      if (ws && ws.files[0]) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        if (Array.isArray(st.boxes) && st.boxes.length > 0) {
          const sanitizedBoxes = (st.boxes as WatermarkBox[]).map((b) => ({
            ...b,
            mode: b.mode === "blur" ? ("inpaint" as const) : b.mode,
            feather: typeof b.feather === "number" ? Math.min(6, Math.max(0, b.feather)) : 0,
            blurIntensity: 0,
          }));
          setBoxes(sanitizedBoxes);
          setSelectedBoxId(sanitizedBoxes[0].id || "box_1");
        }
        if (typeof st.isMuted === "boolean") setIsMuted(st.isMuted);
        if (typeof st.volume === "number") setVolume(st.volume);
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
        toolId: "remove-video-watermark",
        toolName: "Video Watermark Remover",
        category: "video",
        type: "video",
        route: "/creative/remove-video-watermark",
        files: [{ file: f }],
        state: { boxes, isMuted, volume, trimStart, trimEnd },
      },
      240
    );
    return () => {
      flushToolWorkspaceSave("remove-video-watermark");
    };
  }, [videoSrc, boxes, isMuted, volume, trimStart, trimEnd]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    loadVideoFile(file);
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.paused || isPlaying) {
      await safePauseMedia(v, playPromiseRef);
      setIsPlaying(false);
    } else {
      v.muted = isMuted;
      v.volume = volume;
      setIsPlaying(true);
      try {
        const started = await safePlayMedia(v, playPromiseRef);
        setIsPlaying(started);
      } catch {
        v.muted = true;
        setIsMuted(true);
        try {
          const started = await safePlayMedia(v, playPromiseRef);
          setIsPlaying(started);
        } catch {
          setIsPlaying(false);
        }
      }
    }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    const nextMuted = !isMuted;
    v.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && (v.volume === 0 || volume === 0)) {
      v.volume = 1.0;
      setVolume(1.0);
    }
  };

  const handleVolumeChange = (newVol: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = newVol;
    setVolume(newVol);
    if (newVol > 0 && isMuted) {
      v.muted = false;
      setIsMuted(false);
    } else if (newVol === 0 && !isMuted) {
      v.muted = true;
      setIsMuted(true);
    }
  };

  const handleSeek = (newTime: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = newTime;
    setCurrentTime(newTime);
    if (!isPlaying) renderFrame();
  };

  const updateSelectedBox = React.useCallback(
    (patch: Partial<WatermarkBox>) => {
      setBoxes((prev) =>
        prev.map((b) => (b.id === selectedBoxId ? { ...b, ...patch } : b))
      );
    },
    [selectedBoxId]
  );

  const selectedBox = boxes.find((b) => b.id === selectedBoxId) || boxes[0];
  const vidW = Math.max(1, videoDims.width || 1280);
  const vidH = Math.max(1, videoDims.height || 720);
  const minVidDim = Math.min(vidW, vidH);
  const currentCirclePx = ((selectedBox.width / 100) * vidW + (selectedBox.height / 100) * vidH) * 0.5;
  const circleSizePct = Math.round(Math.max(4, Math.min(60, (currentCirclePx / minVidDim) * 100)) * 10) / 10;

  const handleCircleSizeChange = (nextPct: number) => {
    const clamped = Math.max(4, Math.min(60, nextPct));
    const targetPx = (clamped / 100) * minVidDim;
    const newW = Math.round(Math.max(2, Math.min(90, (targetPx / vidW) * 100)) * 10) / 10;
    const newH = Math.round(Math.max(2, Math.min(90, (targetPx / vidH) * 100)) * 10) / 10;
    const cx = selectedBox.x + selectedBox.width / 2;
    const cy = selectedBox.y + selectedBox.height / 2;
    const nextX = Math.round(Math.max(0, Math.min(100 - newW, cx - newW / 2)) * 10) / 10;
    const nextY = Math.round(Math.max(0, Math.min(100 - newH, cy - newH / 2)) * 10) / 10;
    updateSelectedBox({ x: nextX, y: nextY, width: newW, height: newH, shape: "circle" });
  };

  // Helper: Convert screen cursor coordinates to video stage percentage (0 to 100%)
  const getStagePercentCoords = (clientX: number, clientY: number) => {
    const stage = stageRef.current;
    if (!stage) return { x: 0, y: 0 };
    const rect = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  };

  // 1. Stage PointerDown: User clicks/touches on canvas to DRAW or MOVE circle
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    const coords = getStagePercentCoords(e.clientX, e.clientY);

    setShowBoxOverlay(true);
    dragStartRef.current = {
      startXPercent: coords.x,
      startYPercent: coords.y,
      boxSnapshot: { ...selectedBox },
    };

    setDragMode("draw");
  };

  // 2. Box PointerDown: User clicks/touches inside box to MOVE it
  const handleBoxPointerDown = (e: React.PointerEvent<HTMLDivElement>, boxId: string) => {
    e.stopPropagation();
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setSelectedBoxId(boxId);

    const coords = getStagePercentCoords(e.clientX, e.clientY);
    const box = boxes.find((b) => b.id === boxId) || selectedBox;

    dragStartRef.current = {
      startXPercent: coords.x,
      startYPercent: coords.y,
      boxSnapshot: { ...box },
    };

    setDragMode("move");
  };

  // 3. Handle PointerDown: User grabs any corner handle to RESIZE (works on mouse + mobile/tablet touch)
  const handleCornerHandlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    corner: "nw" | "ne" | "se" | "sw"
  ) => {
    e.stopPropagation();
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

    const coords = getStagePercentCoords(e.clientX, e.clientY);
    dragStartRef.current = {
      startXPercent: coords.x,
      startYPercent: coords.y,
      boxSnapshot: { ...selectedBox },
    };

    setDragMode(`resize-${corner}`);
  };

  // 4. Global PointerMove & PointerUp tracking for seamless mouse + touch control
  React.useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      if (dragMode === "none" || !dragStartRef.current) return;

      const coords = getStagePercentCoords(e.clientX, e.clientY);
      const start = dragStartRef.current;
      const dx = coords.x - start.startXPercent;
      const dy = coords.y - start.startYPercent;

      if (dragMode === "draw") {
        // Drawing a new box between cursor start and cursor current
        const newX = Math.min(start.startXPercent, coords.x);
        const newY = Math.min(start.startYPercent, coords.y);
        const newW = Math.max(3, Math.abs(coords.x - start.startXPercent));
        const newH = Math.max(2, Math.abs(coords.y - start.startYPercent));

        updateSelectedBox({
          x: Math.round(newX * 10) / 10,
          y: Math.round(newY * 10) / 10,
          width: Math.round(newW * 10) / 10,
          height: Math.round(newH * 10) / 10,
        });
      } else if (dragMode === "move") {
        // Moving the box with cursor
        const orig = start.boxSnapshot;
        const newX = Math.max(0, Math.min(100 - orig.width, orig.x + dx));
        const newY = Math.max(0, Math.min(100 - orig.height, orig.y + dy));

        updateSelectedBox({
          x: Math.round(newX * 10) / 10,
          y: Math.round(newY * 10) / 10,
        });
      } else if (dragMode === "resize-se") {
        // Bottom-Right Corner
        const orig = start.boxSnapshot;
        const newW = Math.max(3, Math.min(100 - orig.x, orig.width + dx));
        const newH = Math.max(2, Math.min(100 - orig.y, orig.height + dy));
        updateSelectedBox({ width: Math.round(newW * 10) / 10, height: Math.round(newH * 10) / 10 });
      } else if (dragMode === "resize-sw") {
        // Bottom-Left Corner
        const orig = start.boxSnapshot;
        const newX = Math.max(0, Math.min(orig.x + orig.width - 3, orig.x + dx));
        const newW = orig.width + (orig.x - newX);
        const newH = Math.max(2, Math.min(100 - orig.y, orig.height + dy));
        updateSelectedBox({ x: Math.round(newX * 10) / 10, width: Math.round(newW * 10) / 10, height: Math.round(newH * 10) / 10 });
      } else if (dragMode === "resize-ne") {
        // Top-Right Corner
        const orig = start.boxSnapshot;
        const newY = Math.max(0, Math.min(orig.y + orig.height - 2, orig.y + dy));
        const newH = orig.height + (orig.y - newY);
        const newW = Math.max(3, Math.min(100 - orig.x, orig.width + dx));
        updateSelectedBox({ y: Math.round(newY * 10) / 10, width: Math.round(newW * 10) / 10, height: Math.round(newH * 10) / 10 });
      } else if (dragMode === "resize-nw") {
        // Top-Left Corner
        const orig = start.boxSnapshot;
        const newX = Math.max(0, Math.min(orig.x + orig.width - 3, orig.x + dx));
        const newW = orig.width + (orig.x - newX);
        const newY = Math.max(0, Math.min(orig.y + orig.height - 2, orig.y + dy));
        const newH = orig.height + (orig.y - newY);
        updateSelectedBox({
          x: Math.round(newX * 10) / 10,
          y: Math.round(newY * 10) / 10,
          width: Math.round(newW * 10) / 10,
          height: Math.round(newH * 10) / 10,
        });
      }
    };

    const handleWindowPointerUp = (e: PointerEvent) => {
      if (dragMode === "draw" && dragStartRef.current) {
        const coords = getStagePercentCoords(e.clientX, e.clientY);
        const dist = Math.hypot(
          coords.x - dragStartRef.current.startXPercent,
          coords.y - dragStartRef.current.startYPercent
        );

        // If the user just tapped/clicked a spot without dragging, center the box right there!
        if (dist < 1.8) {
          const w = selectedBox.width;
          const h = selectedBox.height;
          const newX = Math.max(0, Math.min(100 - w, coords.x - w / 2));
          const newY = Math.max(0, Math.min(100 - h, coords.y - h / 2));
          updateSelectedBox({
            x: Math.round(newX * 10) / 10,
            y: Math.round(newY * 10) / 10,
          });
        }
      }

      setDragMode("none");
      dragStartRef.current = null;
    };

    if (dragMode !== "none") {
      window.addEventListener("pointermove", handleWindowPointerMove);
      window.addEventListener("pointerup", handleWindowPointerUp);
      window.addEventListener("pointercancel", handleWindowPointerUp);
    }
    return () => {
      window.removeEventListener("pointermove", handleWindowPointerMove);
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerUp);
    };
  }, [dragMode, selectedBox, updateSelectedBox]);

  // Instant Corner Snaps (Uses Auto-Matching Background Texture by default)
  const snapToCorner = (corner: "top-left" | "top-right" | "bottom-left" | "bottom-right") => {
    const updates: Record<string, Partial<WatermarkBox>> = {
      "top-left": { x: 3, y: 3, width: 22, height: 11, mode: "clone", cloneDirection: "auto" },
      "top-right": { x: 74, y: 3, width: 22, height: 11, mode: "clone", cloneDirection: "auto" },
      "bottom-left": { x: 3, y: 85, width: 22, height: 11, mode: "clone", cloneDirection: "auto" },
      "bottom-right": { x: 74, y: 84, width: 22, height: 11, mode: "clone", cloneDirection: "auto" },
    };
    setShowBoxOverlay(true);
    updateSelectedBox(updates[corner]);
  };

  const currentSettingsSignature = React.useMemo(
    () => JSON.stringify({ boxes, isMuted, trimStart, trimEnd, playbackSpeed, exportFps }),
    [boxes, isMuted, trimStart, trimEnd, playbackSpeed, exportFps]
  );

  const hasFreshCleanPreview = Boolean(
    exportedClip && exportedClip.signature === currentSettingsSignature
  );

  // Remove Watermark / Export Clean Video - 100% Complete Recording without premature cutoffs
  const processCleanVideo = async (autoDownload: boolean) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !videoSrc) return;

    // If an up-to-date clean video was already rendered and user clicked Download, download instantly
    if (autoDownload && hasFreshCleanPreview && exportedClip) {
      triggerVideoDownload(exportedClip.url, exportedClip.fileName);
      analytics.track({
        action: "tool_export",
        category: "video",
        tool: "remove_video_watermark",
        backend_used: "wasm",
      });
      return;
    }

    setExportError(null);
    if (exportedUrlRef.current) {
      URL.revokeObjectURL(exportedUrlRef.current);
      exportedUrlRef.current = null;
    }
    setExportedClip(null);
    setPreviewMode("editor");
    setIsExporting(true);
    setExportProgress(2);
    cancelExportRef.current = false;
    isExportingRef.current = true;

    try {
      await safePauseMedia(video, playPromiseRef);
      setIsPlaying(false);
      const actualDuration =
        video.duration && isFinite(video.duration) && video.duration > 0
          ? video.duration
          : duration || 10;
      const exportStartTime = Math.max(0, trimStart);
      const exportEndTime =
        trimEnd > exportStartTime && trimEnd <= actualDuration
          ? trimEnd
          : actualDuration;

      const targetW = Math.max(2, Math.floor((video.videoWidth || videoDims.width || 1280) / 2) * 2);
      const targetH = Math.max(2, Math.floor((video.videoHeight || videoDims.height || 720) / 2) * 2);
      canvas.width = targetW;
      canvas.height = targetH;

      const result = await exportProcessedVideo({
        video,
        playPromiseRef,
        duration: actualDuration,
        trimStart: exportStartTime,
        trimEnd: exportEndTime,
        playbackSpeed,
        targetFps: exportFps,
        muteAudio: isMuted,
        videoBitsPerSecond: 12_000_000,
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
        setExportError("Could not capture processed video frames in this browser.");
        setIsExporting(false);
        setExportProgress(0);
        return;
      }

      const cleanName = fileName.replace(/\.[^/.]+$/, "");
      const outputName = `${cleanName}_clean_${Date.now()}.${result.extension}`;
      const url = URL.createObjectURL(result.blob);
      exportedUrlRef.current = url;
      setExportedClip({ url, fileName: outputName, signature: currentSettingsSignature });
      setShowBoxOverlay(false);
      setPreviewMode("result");

      analytics.track({
        action: "tool_process",
        category: "video",
        tool: "remove_video_watermark",
        backend_used: "wasm",
      });

      if (autoDownload) {
        triggerVideoDownload(url, outputName);
        analytics.track({
          action: "tool_export",
          category: "video",
          tool: "remove_video_watermark",
          backend_used: "wasm",
          metadata: { extension: result.extension },
        });
      }

      setIsExporting(false);
      setExportProgress(0);
      video.currentTime = exportStartTime;
      setCurrentTime(exportStartTime);
    } catch (err) {
      console.error("Export failed:", err);
      analytics.track({
        action: "tool_error",
        category: "video",
        tool: "remove_video_watermark",
        ok: false,
        error_type: "VideoWatermarkExportFailed",
        backend_used: "wasm",
      });
      setIsExporting(false);
      setExportProgress(0);
      setExportError(
        err instanceof Error ? err.message : "Failed to remove watermark from video."
      );
    } finally {
      isExportingRef.current = false;
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-6 space-y-4 select-none">
      {/* Sleek Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e5e7eb] dark:border-[var(--border)]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[6px] bg-[#fb6b6a]/10 flex items-center justify-center text-[#fb6b6a]">
            <Video className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
              Video Watermark Remover
            </h1>
            <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
              Select the watermark area, click Remove Watermark to preview, then download.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Link href="/creative/remove-background">
            <Button variant="ghost" size="sm" className="h-8 text-xs text-[#6b7280] hover:text-[#111827] dark:hover:text-[var(--text-primary)]">
              <Sparkles className="h-3.5 w-3.5 mr-1 text-[#fb6b6a]" />
              BG Remover
            </Button>
          </Link>
          <Link href="/creative/remove-watermark">
            <Button variant="ghost" size="sm" className="h-8 text-xs text-[#6b7280] hover:text-[#111827] dark:hover:text-[var(--text-primary)]">
              <ImageIcon className="h-3.5 w-3.5 mr-1 text-[#fb6b6a]" />
              Photo Tool
            </Button>
          </Link>
          {videoSrc && (
            <>
              <label className="cursor-pointer">
                <span className="inline-flex items-center h-8 text-xs px-2.5 rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] hover:text-[#111827] dark:hover:text-[var(--text-primary)] hover:border-[#fb6b6a] transition-colors">
                  <Upload className="h-3.5 w-3.5 mr-1" />
                  Change Video
                </span>
                <input
                  type="file"
                  accept={VIDEO_FILE_ACCEPT}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <Button
                onClick={() => void processCleanVideo(false)}
                disabled={isExporting || Boolean(transcodeStatus)}
                variant="outline"
                className="h-8 text-xs px-3 border-[#fb6b6a]/40 text-[#fb6b6a] hover:bg-[#fb6b6a]/10 font-semibold"
              >
                <Eraser className="h-3.5 w-3.5 mr-1.5" />
                {isExporting ? `${exportProgress}%` : "Remove Watermark"}
              </Button>
              <Button
                onClick={() => void processCleanVideo(true)}
                disabled={isExporting || Boolean(transcodeStatus)}
                className="h-8 text-xs px-3.5 bg-[#fb6b6a] hover:bg-[#e05655] text-white shadow-sm font-semibold"
              >
                <Download className="h-3.5 w-3.5 mr-1.5" />
                {isExporting ? `${exportProgress}%` : hasFreshCleanPreview ? "Download Video" : "Export Video"}
              </Button>
            </>
          )}
        </div>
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
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span className="truncate">
              Clean video ready: <span className="font-mono">{exportedClip.fileName}</span>
              {!hasFreshCleanPreview && (
                <span className="ml-2 text-[10px] text-amber-500 font-medium">
                  (Selection changed — click Remove Watermark to update)
                </span>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewMode(previewMode === "result" ? "editor" : "result")}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[5px] border border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-semibold hover:bg-emerald-500/25 transition-colors"
            >
              {previewMode === "result" ? (
                <>
                  <PencilLine className="h-3 w-3" />
                  Edit Selection
                </>
              ) : (
                <>
                  <PlayCircle className="h-3 w-3" />
                  Preview Clean Video
                </>
              )}
            </button>
            <a
              href={exportedClip.url}
              download={exportedClip.fileName}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[5px] bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-colors"
            >
              <Download className="h-3 w-3" />
              Download Video
            </a>
          </div>
        </div>
      )}

      {!videoSrc ? (
        /* Minimal Upload Area */
        <Card className="max-w-lg mx-auto p-10 glass-card text-center">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              loadVideoFile(e.dataTransfer.files?.[0]);
            }}
            className="flex flex-col items-center justify-center p-8 rounded-[8px] border-2 border-dashed border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a] dark:hover:border-[var(--bg-maroon)] cursor-pointer transition-colors"
          >
            <div className="w-12 h-12 rounded-full bg-[#fb6b6a]/10 flex items-center justify-center text-[#fb6b6a] mb-3">
              <Upload className="h-5 w-5" />
            </div>
            <span className="text-sm font-semibold text-[#111827] dark:text-[var(--text-primary)]">
              Select or Drop a Video to Erase Watermarks
            </span>
            <span className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] mt-1">
              Supports MP4, WebM, MOV, MKV (Runs 100% privately on your device)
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
        /* Workspace */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Video Stage Area (7 Cols) */}
          <div className="lg:col-span-7 space-y-2.5">
            <Card className="p-3 glass-card flex flex-col items-center space-y-2.5">
              {/* Top Stage Switcher when Clean Video Preview exists */}
              {exportedClip && (
                <div className="w-full flex items-center justify-between gap-2 pb-2 border-b border-[#e5e7eb] dark:border-[var(--border)]">
                  <div className="flex items-center p-0.5 rounded-[6px] border glass-subtle">
                    <button
                      type="button"
                      onClick={() => setPreviewMode("editor")}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-[4px] flex items-center gap-1.5 transition-colors ${
                        previewMode === "editor"
                          ? "bg-[#fb6b6a] text-white"
                          : "text-[#6b7280] dark:text-[var(--text-muted)]"
                      }`}
                    >
                      <PencilLine className="h-3 w-3" />
                      Edit Selection
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("result")}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-[4px] flex items-center gap-1.5 transition-colors ${
                        previewMode === "result"
                          ? "bg-emerald-600 text-white"
                          : "text-[#6b7280] dark:text-[var(--text-muted)]"
                      }`}
                    >
                      <PlayCircle className="h-3 w-3" />
                      Clean Video Preview
                    </button>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-500 hidden sm:inline">
                    {previewMode === "result" ? "Processed Output (Zero Box)" : "Live Selection Canvas"}
                  </span>
                </div>
              )}

              {/* Processed Clean Video Preview Player (shown after Remove Watermark) */}
              {exportedClip && previewMode === "result" && (
                <div className="w-full flex flex-col items-center space-y-2">
                  <video
                    key={exportedClip.url}
                    src={exportedClip.url}
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-[500px] rounded-[6px] bg-black object-contain"
                  />
                  <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    <span className="flex items-center gap-1.5 text-emerald-500 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Previewing watermark-removed video
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPreviewMode("editor")}
                        className="h-7 text-[11px] px-2.5"
                      >
                        <PencilLine className="h-3 w-3 mr-1" />
                        Adjust Box
                      </Button>
                      <a
                        href={exportedClip.url}
                        download={exportedClip.fileName}
                        className="inline-flex items-center h-7 gap-1.5 px-3 rounded-[5px] bg-[#fb6b6a] hover:bg-[#e05655] text-white text-[11px] font-semibold transition-colors"
                      >
                        <Download className="h-3 w-3" />
                        Download Clean Video
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {/* Interactive Editor Stage (kept mounted so switching back is instant) */}
              <div className={exportedClip && previewMode === "result" ? "hidden" : "w-full flex flex-col items-center"}>
                <div className="w-full flex justify-center rounded-[6px] bg-black/95 overflow-hidden">
                  {/* STAGE CONTAINER WITH DIRECT CURSOR & TOUCH DRAWING */}
                  <div
                    ref={stageRef}
                    id="canvas-stage-wrapper"
                    onPointerDown={handleStagePointerDown}
                    className="relative inline-block overflow-hidden rounded-[6px] bg-black touch-none cursor-crosshair max-w-full max-h-[500px]"
                    title="Click & drag to select the watermark area"
                  >
                    <canvas
                      ref={canvasRef}
                      className="block max-w-full h-auto max-h-[500px] object-contain pointer-events-none"
                    />

                    <video
                      ref={videoRef}
                      src={videoSrc}
                      preload="auto"
                      onLoadedMetadata={handleLoadedMetadata}
                      onLoadedData={renderFrame}
                      onCanPlay={renderFrame}
                      onSeeked={renderFrame}
                      onTimeUpdate={() => {
                        if (videoRef.current && !isExportingRef.current) {
                          setCurrentTime(videoRef.current.currentTime);
                        }
                      }}
                      onEnded={() => setIsPlaying(false)}
                      onError={() => {
                        if (videoSrc) {
                          void handleUnsupportedCodec();
                        }
                      }}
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

                    {/* CURSOR-DRIVEN CIRCULAR / RECTANGULAR SELECTOR (With 4 Resize Handles) */}
                    {!compareOriginal &&
                      showBoxOverlay &&
                      boxes.map((box) => {
                        if (!box.enabled) return null;
                        const isSelected = box.id === selectedBoxId;
                        const isCircle = box.shape !== "rect";

                        return (
                          <div
                            key={box.id}
                            onPointerDown={(e) => handleBoxPointerDown(e, box.id)}
                            className={`absolute select-none touch-none border-2 border-[#fb6b6a] bg-[rgba(251,107,106,0.08)] shadow-[0_0_0_1.5px_rgba(255,255,255,0.9),0_2px_10px_rgba(0,0,0,0.6)] ${
                              isCircle ? "rounded-full" : "rounded-[2px]"
                            } ${dragMode === "move" ? "cursor-grabbing" : "cursor-move"}`}
                            style={{
                              left: `${box.x}%`,
                              top: `${box.y}%`,
                              width: `${box.width}%`,
                              height: `${box.height}%`,
                            }}
                          >
                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none opacity-40 hover:opacity-100 text-white drop-shadow">
                              <Move className="h-3.5 w-3.5 text-white" />
                            </div>

                            {isSelected && !isCircle && (
                              <>
                                <div
                                  onPointerDown={(e) => handleCornerHandlePointerDown(e, "nw")}
                                  className="absolute -top-3.5 -left-3.5 sm:-top-2.5 sm:-left-2.5 w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center touch-none cursor-nwse-resize z-10"
                                >
                                  <span className="w-4 h-4 bg-white border-2 border-[#fb6b6a] rounded-full shadow-[0_1px_4px_rgba(0,0,0,0.6)] transition-transform hover:scale-125 pointer-events-none" />
                                </div>
                                <div
                                  onPointerDown={(e) => handleCornerHandlePointerDown(e, "ne")}
                                  className="absolute -top-3.5 -right-3.5 sm:-top-2.5 sm:-right-2.5 w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center touch-none cursor-nesw-resize z-10"
                                >
                                  <span className="w-4 h-4 bg-white border-2 border-[#fb6b6a] rounded-full shadow-[0_1px_4px_rgba(0,0,0,0.6)] transition-transform hover:scale-125 pointer-events-none" />
                                </div>
                                <div
                                  onPointerDown={(e) => handleCornerHandlePointerDown(e, "sw")}
                                  className="absolute -bottom-3.5 -left-3.5 sm:-bottom-2.5 sm:-left-2.5 w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center touch-none cursor-nesw-resize z-10"
                                >
                                  <span className="w-4 h-4 bg-white border-2 border-[#fb6b6a] rounded-full shadow-[0_1px_4px_rgba(0,0,0,0.6)] transition-transform hover:scale-125 pointer-events-none" />
                                </div>
                                <div
                                  onPointerDown={(e) => handleCornerHandlePointerDown(e, "se")}
                                  className="absolute -bottom-3.5 -right-3.5 sm:-bottom-2.5 sm:-right-2.5 w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center touch-none cursor-nwse-resize z-10"
                                >
                                  <span className="w-4 h-4 bg-white border-2 border-[#fb6b6a] rounded-full shadow-[0_1px_4px_rgba(0,0,0,0.6)] transition-transform hover:scale-125 pointer-events-none" />
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Cursor Help Hint */}
                <div className="flex items-center gap-1.5 mt-2 text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  <MousePointerClick className="h-3.5 w-3.5 text-[#fb6b6a]" />
                  <span>
                    Cursor se circle drag/move karein, aur right side <strong>Circle Size</strong> slider se size adjust karein.
                  </span>
                </div>

                {/* Minimal Player Transport Bar */}
                <div className="w-full mt-2 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={togglePlay}
                      className="h-7 w-7 p-0 shrink-0"
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current ml-0.5" />}
                    </Button>

                    <span className="text-[10px] font-mono text-[#6b7280] min-w-[34px]">
                      {formatTime(currentTime)}
                    </span>

                    <Slider
                      value={[currentTime]}
                      min={0}
                      max={duration || 10}
                      step={0.1}
                      onValueChange={(v) => handleSeek(v[0])}
                      className="flex-1"
                    />

                    <span className="text-[10px] font-mono text-[#6b7280] min-w-[34px] text-right">
                      {formatTime(duration)}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={toggleMute}
                        className="h-7 w-7 p-0 text-[#6b7280] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                        title={isMuted || volume === 0 ? "Unmute audio" : "Mute audio"}
                      >
                        {isMuted || volume === 0 ? (
                          <VolumeX className="h-3.5 w-3.5 text-red-500" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                      <div className="w-14 hidden sm:block">
                        <Slider
                          value={[isMuted ? 0 : volume]}
                          min={0}
                          max={1}
                          step={0.05}
                          onValueChange={(val) => handleVolumeChange(val[0])}
                          className="w-14"
                        />
                      </div>
                    </div>

                    <Button
                      size="sm"
                      variant={showBoxOverlay ? "outline" : "default"}
                      onClick={() => setShowBoxOverlay(!showBoxOverlay)}
                      className={`h-7 text-[10px] px-2 ${!showBoxOverlay ? "bg-[#fb6b6a] text-white" : ""}`}
                      title="Hide or show the selection circle to inspect the removed area"
                    >
                      {showBoxOverlay ? <EyeOff className="h-3 w-3 mr-1" /> : <Eye className="h-3 w-3 mr-1" />}
                      {showBoxOverlay ? "Hide Circle" : "Show Circle"}
                    </Button>

                    <Button
                      size="sm"
                      variant={compareOriginal ? "default" : "outline"}
                      onMouseDown={() => setCompareOriginal(true)}
                      onMouseUp={() => setCompareOriginal(false)}
                      onMouseLeave={() => setCompareOriginal(false)}
                      onTouchStart={() => setCompareOriginal(true)}
                      onTouchEnd={() => setCompareOriginal(false)}
                      className={`h-7 text-[10px] px-2 ${compareOriginal ? "bg-[#fb6b6a] text-white" : ""}`}
                      title="Hold to view original video with watermark"
                    >
                      <Eye className="h-3 w-3 mr-1" />
                      Hold Compare
                    </Button>
                  </div>
                </div>
              </div>
            </Card>

            {/* Exporting Progress */}
            {isExporting && (
              <Card className="p-3 border-[#fb6b6a]/40 bg-[#fff5f5] dark:bg-[var(--bg-burgundy)]/45 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#fb6b6a] animate-spin" />
                    {exportProgress >= 91
                      ? `Finalizing share-ready MP4 (${exportProgress}%)...`
                      : `Removing watermark (${exportProgress}%)...`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      cancelExportRef.current = true;
                    }}
                    className="text-[10px] text-red-500 underline"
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

          {/* Minimal Control Panel (5 Cols) */}
          <div className="lg:col-span-5 space-y-3">
            <Card className="p-4 glass-card space-y-4">
              {/* Quick Corner Snaps */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] flex items-center justify-between">
                  <span>Quick Corner Snaps</span>
                  <span className="text-[10px] text-[#6b7280] font-normal">or use mouse cursor</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => snapToCorner("top-left")}
                    className="h-8 text-xs font-normal justify-start px-2.5 hover:border-[#fb6b6a]"
                  >
                    ↖ Top-Left (Logo)
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => snapToCorner("top-right")}
                    className="h-8 text-xs font-normal justify-start px-2.5 hover:border-[#fb6b6a]"
                  >
                    ↗ Top-Right (CapCut)
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => snapToCorner("bottom-left")}
                    className="h-8 text-xs font-normal justify-start px-2.5 hover:border-[#fb6b6a]"
                  >
                    ↙ Bottom-Left (Date)
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => snapToCorner("bottom-right")}
                    className="h-8 text-xs font-normal justify-start px-2.5 hover:border-[#fb6b6a]"
                  >
                    ↘ Bottom-Right
                  </Button>
                </div>
              </div>

              {/* Erase Method */}
              <div className="space-y-2 pt-1 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                <label className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] flex items-center justify-between">
                  <span>Erase Method</span>
                  <span className="text-[10px] text-[#fb6b6a] font-medium font-mono">
                    {selectedBox.mode === "texture"
                      ? "0% BLUR • TEXTURE WEAVE"
                      : selectedBox.mode === "inpaint"
                        ? "0% BLUR • SMART INPAINT"
                        : "0% BLUR • SEAMLESS HEAL"}
                  </span>
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <Button
                    size="sm"
                    variant={selectedBox.mode === "clone" ? "default" : "outline"}
                    onClick={() => updateSelectedBox({ mode: "clone", cloneDirection: selectedBox.cloneDirection || "auto", feather: 0 })}
                    className={`h-8 text-[11px] flex items-center justify-center gap-1.5 ${
                      selectedBox.mode === "clone"
                        ? "bg-[#fb6b6a] text-white hover:bg-[#e05655] font-semibold"
                        : "text-[#6b7280] dark:text-[var(--text-muted)]"
                    }`}
                  >
                    <Paintbrush className="h-3 w-3 shrink-0" />
                    Clean BG
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedBox.mode === "inpaint" || selectedBox.mode === "blur" ? "default" : "outline"}
                    onClick={() => updateSelectedBox({ mode: "inpaint", feather: 0 })}
                    className={`h-8 text-[11px] flex items-center justify-center gap-1.5 ${
                      selectedBox.mode === "inpaint" || selectedBox.mode === "blur"
                        ? "bg-[#fb6b6a] text-white hover:bg-[#e05655] font-semibold"
                        : "text-[#6b7280] dark:text-[var(--text-muted)]"
                    }`}
                  >
                    <Sparkles className="h-3 w-3 shrink-0" />
                    Smart Inpaint
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedBox.mode === "texture" ? "default" : "outline"}
                    onClick={() => updateSelectedBox({ mode: "texture", feather: 0 })}
                    className={`h-8 text-[11px] flex items-center justify-center gap-1.5 ${
                      selectedBox.mode === "texture"
                        ? "bg-[#fb6b6a] text-white hover:bg-[#e05655] font-semibold"
                        : "text-[#6b7280] dark:text-[var(--text-muted)]"
                    }`}
                  >
                    <Layers className="h-3 w-3 shrink-0" />
                    Texture Fill
                  </Button>
                </div>

                {/* Real Clean Background Texture & Direction Picker */}
                {selectedBox.mode === "clone" && (
                  <div className="p-2 rounded-[6px] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] border border-[#e5e7eb] dark:border-[var(--border)] space-y-1.5">
                    <span className="text-[10px] font-medium text-[#6b7280] dark:text-[var(--text-muted)] block">
                      Background Source Direction (Auto Heals Color & Lighting):
                    </span>
                    <div className="grid grid-cols-5 gap-1">
                      {(
                        [
                          { dir: "auto", label: "Auto" },
                          { dir: "above", label: "Above" },
                          { dir: "below", label: "Below" },
                          { dir: "left", label: "Left" },
                          { dir: "right", label: "Right" },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.dir}
                          type="button"
                          onClick={() => updateSelectedBox({ cloneDirection: item.dir })}
                          className={`text-[10px] py-1 rounded border text-center transition-colors ${
                            (selectedBox.cloneDirection || "auto") === item.dir
                              ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a] font-bold"
                              : "border-[#e5e7eb] dark:border-[var(--border)] text-[#71717a] hover:border-[#fb6b6a]"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Selection Dimensions */}
              <div className="space-y-2 pt-1 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                {(selectedBox.shape || "circle") === "circle" ? (
                  <>
                    <div className="flex justify-between text-xs text-[#6b7280]">
                      <span>Circle Size</span>
                      <span className="font-mono text-[#fb6b6a] font-bold">{Math.round(circleSizePct)}%</span>
                    </div>
                    <Slider
                      value={[circleSizePct]}
                      min={4}
                      max={60}
                      step={0.5}
                      onValueChange={(v) => handleCircleSizeChange(v[0])}
                    />
                  </>
                ) : (
                  <>
                    <div className="flex justify-between text-xs text-[#6b7280]">
                      <span>Box Width</span>
                      <span className="font-mono text-[#fb6b6a] font-bold">{selectedBox.width}%</span>
                    </div>
                    <Slider
                      value={[selectedBox.width]}
                      min={4}
                      max={60}
                      step={1}
                      onValueChange={(v) => updateSelectedBox({ width: v[0] })}
                    />

                    <div className="flex justify-between text-xs text-[#6b7280] pt-1">
                      <span>Box Height</span>
                      <span className="font-mono text-[#fb6b6a] font-bold">{selectedBox.height}%</span>
                    </div>
                    <Slider
                      value={[selectedBox.height]}
                      min={3}
                      max={45}
                      step={1}
                      onValueChange={(v) => updateSelectedBox({ height: v[0] })}
                    />
                  </>
                )}
              </div>

              {/* Optional Advanced Settings Toggle */}
              <div className="pt-1 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="flex items-center justify-between w-full text-xs text-[#6b7280] hover:text-[#111827] dark:hover:text-[var(--text-primary)] py-1"
                >
                  <span className="flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3 w-3" />
                    Advanced (Shape, Multi-Select & Softness)
                  </span>
                  {showAdvanced ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>

                {showAdvanced && (
                  <div className="space-y-3 pt-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-[#6b7280]">Selection Shape:</span>
                      <div className="flex items-center p-0.5 rounded-[5px] border glass-subtle">
                        <button
                          type="button"
                          onClick={() => updateSelectedBox({ shape: "circle" })}
                          className={`px-2 py-0.5 text-[10px] rounded-[4px] ${
                            (selectedBox.shape || "circle") === "circle"
                              ? "bg-[#fb6b6a] text-white font-semibold"
                              : "text-[#6b7280]"
                          }`}
                        >
                          Circle
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSelectedBox({ shape: "rect" })}
                          className={`px-2 py-0.5 text-[10px] rounded-[4px] ${
                            selectedBox.shape === "rect"
                              ? "bg-[#fb6b6a] text-white font-semibold"
                              : "text-[#6b7280]"
                          }`}
                        >
                          Rectangle
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-[#6b7280]">Multiple Regions:</span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const newBox: WatermarkBox = {
                            id: `box_${Date.now()}`,
                            name: `Watermark ${boxes.length + 1}`,
                            x: 74,
                            y: 84,
                            width: 22,
                            height: 11,
                            shape: "circle",
                            mode: "clone",
                            cloneDirection: "auto",
                            feather: 0,
                            blurIntensity: 0,
                            mosaicSize: 12,
                            enabled: true,
                          };
                          setShowBoxOverlay(true);
                          setBoxes([...boxes, newBox]);
                          setSelectedBoxId(newBox.id);
                        }}
                        className="h-6 text-[10px] px-2"
                      >
                        <Plus className="h-2.5 w-2.5 mr-1" />
                        Add 2nd Circle (TikTok)
                      </Button>
                    </div>

                    {boxes.length > 1 && (
                      <div className="flex items-center gap-1 flex-wrap">
                        {boxes.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setSelectedBoxId(b.id)}
                            className={`text-[10px] px-2 py-0.5 rounded border flex items-center gap-1 ${
                              b.id === selectedBoxId
                                ? "border-[#fb6b6a] bg-[#fb6b6a]/10 text-[#fb6b6a] font-bold"
                                : "border-[#e5e7eb] text-[#71717a]"
                            }`}
                          >
                            <span>{b.name}</span>
                            <Trash2
                              onClick={(e) => {
                                e.stopPropagation();
                                const filtered = boxes.filter((x) => x.id !== b.id);
                                setBoxes(filtered);
                                setSelectedBoxId(filtered[0]?.id || "");
                              }}
                              className="h-2.5 w-2.5 hover:text-red-500"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#6b7280]">
                        <span>Edge Transition (0px = Crisp)</span>
                        <span className="font-mono text-[#fb6b6a]">{selectedBox.feather}px</span>
                      </div>
                      <Slider
                        value={[selectedBox.feather]}
                        min={0}
                        max={6}
                        step={1}
                        onValueChange={(v) => updateSelectedBox({ feather: v[0] })}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Speed & Frame Rate Controls */}
              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-2.5">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    <span>Video Speed</span>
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
                        type="button"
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
                        type="button"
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
              </div>

              {/* Primary Action Buttons: Remove Watermark Object + Preview / Download */}
              <div className="pt-2 space-y-2">
                <Button
                  onClick={() => void processCleanVideo(false)}
                  disabled={isExporting || Boolean(transcodeStatus)}
                  className="w-full h-10 text-xs font-semibold bg-[#fb6b6a] hover:bg-[#e05655] text-white shadow-sm"
                >
                  <Eraser className="h-4 w-4 mr-1.5" />
                  {isExporting
                    ? `Removing Watermark (${exportProgress}%)...`
                    : hasFreshCleanPreview
                      ? "Re-Remove Watermark & Preview"
                      : "Remove Watermark Object"}
                </Button>

                {exportedClip && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setPreviewMode(previewMode === "result" ? "editor" : "result")}
                    className="w-full h-9 text-xs font-medium border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                  >
                    {previewMode === "result" ? (
                      <>
                        <PencilLine className="h-3.5 w-3.5 mr-1.5" />
                        Back to Box Editor
                      </>
                    ) : (
                      <>
                        <PlayCircle className="h-3.5 w-3.5 mr-1.5" />
                        Preview Clean Video
                      </>
                    )}
                  </Button>
                )}

                <Button
                  onClick={() => void processCleanVideo(true)}
                  disabled={isExporting || Boolean(transcodeStatus)}
                  variant={hasFreshCleanPreview ? "default" : "outline"}
                  className={`w-full h-9 text-xs font-semibold ${
                    hasFreshCleanPreview
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : "text-[#111827] dark:text-[var(--text-primary)]"
                  }`}
                >
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  {isExporting
                    ? `Processing (${exportProgress}%)...`
                    : hasFreshCleanPreview
                      ? "Download Clean Video"
                      : "Export & Download Video"}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
