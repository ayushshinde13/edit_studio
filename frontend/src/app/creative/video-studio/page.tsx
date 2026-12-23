"use client";

import * as React from "react";
import {
  Film,
  Scissors,
  Type,
  Sparkles,
  Sliders,
  Volume2,
  VolumeX,
  Gauge,
  Maximize,
  Upload,
  Download,
  Play,
  Pause,
  RotateCcw,
  Undo2,
  Redo2,
  Plus,
  Trash2,
  Copy,
  Music,
  ImagePlus,
  Video,
  ZoomIn,
  ZoomOut,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  SkipBack,
  Palette,
  Check,
  ChevronDown,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import fixWebmDuration from "fix-webm-duration";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { Badge } from "@/design-system/primitives/badge";
import { formatTime } from "@/lib/utils";
import { resolveVideoDuration, triggerVideoDownload } from "@/lib/video/videoMedia";
import { convertBlobToMp4WithFFmpeg } from "@/lib/video/ffmpegTranscode";
import { analytics } from "@/lib/analytics/tracker";
import { TextPresetPanel } from "@/components/video-studio/TextPresetPanel";
import { TextOverlayInspector } from "@/components/video-studio/TextOverlayInspector";
import { FiltersPanel } from "@/components/video-studio/FiltersPanel";
import { EffectsPanel } from "@/components/video-studio/EffectsPanel";
import {
  FilterPresetId as SharedFilterPresetId,
  VIDEO_FILTER_PRESET_MAP,
} from "@/lib/video/filterPresets";
import { renderWebGLFilteredCanvas } from "@/lib/video/webglFilterEngine";
import {
  BASE_EFFECT_SETTINGS,
  ClipEffectSettings,
  EffectPresetId as SharedEffectPresetId,
  VIDEO_EFFECT_MAP,
} from "@/lib/video/effects";
import { renderWebGLEffectCanvas } from "@/lib/video/webglEffectEngine";
import {
  TextOverlayBounds,
  TextOverlayItem,
  createOverlayFromPreset,
  renderTextOverlayFrame,
} from "@/lib/video/textPresets";

type AspectRatioId = "9:16" | "16:9" | "1:1" | "4:5";
type EffectPresetId = SharedEffectPresetId;
type FilterPresetId = SharedFilterPresetId;
type SidebarTabId = "media" | "text" | "filters" | "effects" | "colors" | "audio" | "speed" | "aspect";

interface MediaAsset {
  id: string;
  kind: "video" | "image" | "audio";
  name: string;
  url: string;
  duration: number;
  width?: number;
  height?: number;
  thumbnails: string[];
}

interface VideoTimelineClip {
  id: string;
  assetId: string;
  kind: "video" | "image";
  name: string;
  url: string;
  timelineStart: number; // computed sequentially
  duration: number; // output duration on timeline (in seconds)
  sourceOffset: number; // offset inside original video in seconds
  sourceTotalDuration: number;
  speed: number; // 0.25 .. 3.0
  volume: number; // 0 .. 100
  muted: boolean;
  fadeIn: number; // 0 .. 2s
  fadeOut: number; // 0 .. 2s
  effect: EffectPresetId;
  effectSettings?: ClipEffectSettings;
  effectSeed?: number;
  filter: FilterPresetId;
  filterIntensity: number; // 0..100
  brightness: number; // 30..170 (100 = 0 Exposure)
  contrast: number; // 30..170 (100 = 0 Contrast)
  saturation: number; // 0..200 (100 = 0 Saturation)
  temperature: number; // -100..100 (0 = neutral)
  transparency: number; // 0..100 (0 = opaque)
  blendMode: GlobalCompositeOperation; // "source-over" = Normal
  scale: number; // 50..250 (%)
  rotation: number; // -180..180
  flipX: boolean;
  panX: number; // -0.5..0.5
  panY: number; // -0.5..0.5
  thumbnails: string[];
}

type TextTimelineOverlay = TextOverlayItem;

interface AudioTimelineClip {
  id: string;
  assetId: string;
  name: string;
  url: string;
  timelineStart: number;
  duration: number;
  sourceOffset: number;
  sourceTotalDuration: number;
  volume: number; // 0..100
  muted: boolean;
  fadeIn: number;
  fadeOut: number;
}

interface TimelineSnapshot {
  clips: VideoTimelineClip[];
  texts: TextTimelineOverlay[];
  audios: AudioTimelineClip[];
  aspectRatio: AspectRatioId;
  backdropColor: string;
}

const ASPECT_PRESETS: Array<{ id: AspectRatioId; label: string; w: number; h: number }> = [
  { id: "9:16", label: "9:16 Reels / Shorts", w: 720, h: 1280 },
  { id: "16:9", label: "16:9 YouTube / HD", w: 1280, h: 720 },
  { id: "1:1", label: "1:1 Square Feed", w: 1080, h: 1080 },
  { id: "4:5", label: "4:5 Portrait", w: 864, h: 1080 },
];

function recomputeSequentialStarts(clips: VideoTimelineClip[]): VideoTimelineClip[] {
  let cursor = 0;
  return clips.map((c) => {
    const updated = { ...c, timelineStart: cursor };
    cursor += c.duration;
    return updated;
  });
}

async function extractFilmstripThumbnails(url: string, duration: number, count = 8): Promise<string[]> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.src = url;
    v.muted = true;
    v.playsInline = true;
    v.crossOrigin = "anonymous";
    const thumbs: string[] = [];

    const onLoaded = async () => {
      const c = document.createElement("canvas");
      const targetH = 44;
      const aspect = v.videoHeight > 0 ? v.videoWidth / v.videoHeight : 16 / 9;
      c.width = Math.max(36, Math.round(targetH * aspect));
      c.height = targetH;
      const ctx = c.getContext("2d");
      if (!ctx) {
        resolve([]);
        return;
      }

      const safeDur = Math.max(0.4, duration);
      for (let i = 0; i < count; i++) {
        const t = Math.min(safeDur - 0.05, (i / count) * safeDur);
        await new Promise<void>((res) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(tm);
            v.removeEventListener("seeked", finish);
            try {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              thumbs.push(c.toDataURL("image/jpeg", 0.55));
            } catch {}
            res();
          };
          const tm = setTimeout(finish, 700);
          v.addEventListener("seeked", finish);
          try {
            v.currentTime = t;
          } catch {
            finish();
          }
        });
      }
      resolve(thumbs);
    };

    const failTimer = setTimeout(() => resolve(thumbs), 5500);
    v.addEventListener("loadeddata", () => {
      clearTimeout(failTimer);
      void onLoaded();
    }, { once: true });
    v.addEventListener("error", () => {
      clearTimeout(failTimer);
      resolve([]);
    }, { once: true });
  });
}

export default function VideoStudioPage() {
  const [assets, setAssets] = React.useState<MediaAsset[]>([]);
  const [clips, setClips] = React.useState<VideoTimelineClip[]>([]);
  const [texts, setTexts] = React.useState<TextTimelineOverlay[]>([]);
  const [audios, setAudios] = React.useState<AudioTimelineClip[]>([]);

  const [aspectRatio, setAspectRatio] = React.useState<AspectRatioId>("9:16");
  const [backdropColor, setBackdropColor] = React.useState("#09090b");
  const [activeTab, setActiveTab] = React.useState<SidebarTabId>("media");
  const [drawerOpen, setDrawerOpen] = React.useState(true);
  const [textPanelView, setTextPanelView] = React.useState<"presets" | "inspector">("presets");
  const [blendMenuOpen, setBlendMenuOpen] = React.useState(false);
  const blendDropdownRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!blendMenuOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (blendDropdownRef.current && !blendDropdownRef.current.contains(ev.target as Node)) {
        setBlendMenuOpen(false);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setBlendMenuOpen(false);
    };
    window.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [blendMenuOpen]);
  const [timelineZoom, setTimelineZoom] = React.useState(56); // px per second

  const [selectedClipId, setSelectedClipId] = React.useState<string | null>(null);
  const [selectedClipIds, setSelectedClipIds] = React.useState<string[]>([]);
  const [selectedTextId, setSelectedTextId] = React.useState<string | null>(null);
  const [selectedAudioId, setSelectedAudioId] = React.useState<string | null>(null);

  const [currentTime, setCurrentTime] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [previewMuted, setPreviewMuted] = React.useState(false);
  const [isLoadingMedia, setIsLoadingMedia] = React.useState(false);

  // Undo / Redo stacks
  const [undoStack, setUndoStack] = React.useState<TimelineSnapshot[]>([]);
  const [redoStack, setRedoStack] = React.useState<TimelineSnapshot[]>([]);

  // Export state
  const [isExporting, setIsExporting] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);
  const [exportStage, setExportStage] = React.useState("");
  const [exportedVideo, setExportedVideo] = React.useState<{
    url: string;
    fileName: string;
    sizeBytes: number;
  } | null>(null);

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const mediaInputRef = React.useRef<HTMLInputElement | null>(null);
  const audioInputRef = React.useRef<HTMLInputElement | null>(null);

  const videoElementsRef = React.useRef<Map<string, HTMLVideoElement>>(new Map());
  const imageElementsRef = React.useRef<Map<string, HTMLImageElement>>(new Map());
  const audioElementsRef = React.useRef<Map<string, HTMLAudioElement>>(new Map());
  const logoImagesRef = React.useRef<Map<string, HTMLImageElement>>(new Map());
  const textBoxBoundsRef = React.useRef<Map<string, TextOverlayBounds>>(new Map());
  const textDragStateRef = React.useRef<{
    id: string;
    mode: "drag" | "resize" | "rotate";
    startSize: number;
    startDist: number;
    startAngle: number;
    startRot: number;
  } | null>(null);
  const [logoTick, setLogoTick] = React.useState(0);
  const isScrubbingTimelineRef = React.useRef(false);
  const timelineContainerRef = React.useRef<HTMLDivElement | null>(null);
  const idCounterRef = React.useRef(0);
  const stageClipBufferRef = React.useRef<HTMLCanvasElement | null>(null);
  const objectUrlsRef = React.useRef<string[]>([]);

  const totalDuration = React.useMemo(() => {
    const clipEnd = clips.reduce((acc, c) => Math.max(acc, c.timelineStart + c.duration), 0);
    const textEnd = texts.reduce((acc, t) => Math.max(acc, t.endTime), 0);
    const audioEnd = audios.reduce((acc, a) => Math.max(acc, a.timelineStart + a.duration), 0);
    return Math.max(clipEnd, textEnd, audioEnd, 0);
  }, [clips, texts, audios]);

  const currentAspectSpec = React.useMemo(
    () => ASPECT_PRESETS.find((a) => a.id === aspectRatio) || ASPECT_PRESETS[0],
    [aspectRatio]
  );

  React.useEffect(() => {
    return () => {
      for (const u of objectUrlsRef.current) URL.revokeObjectURL(u);
    };
  }, []);

  const pushSnapshot = React.useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-19),
      {
        clips: clips.map((c) => ({
          ...c,
          effectSettings: c.effectSettings ? { ...c.effectSettings } : undefined,
        })),
        texts: texts.map((t) => ({ ...t })),
        audios: audios.map((a) => ({ ...a })),
        aspectRatio,
        backdropColor,
      },
    ]);
    setRedoStack([]);
  }, [clips, texts, audios, aspectRatio, backdropColor]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnap = undoStack[undoStack.length - 1];
    setRedoStack((r) => [
      ...r,
      { clips, texts, audios, aspectRatio, backdropColor },
    ]);
    setUndoStack((u) => u.slice(0, -1));
    setClips(prevSnap.clips);
    setTexts(prevSnap.texts);
    setAudios(prevSnap.audios);
    setAspectRatio(prevSnap.aspectRatio);
    setBackdropColor(prevSnap.backdropColor);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnap = redoStack[redoStack.length - 1];
    setUndoStack((u) => [
      ...u,
      { clips, texts, audios, aspectRatio, backdropColor },
    ]);
    setRedoStack((r) => r.slice(0, -1));
    setClips(nextSnap.clips);
    setTexts(nextSnap.texts);
    setAudios(nextSnap.audios);
    setAspectRatio(nextSnap.aspectRatio);
    setBackdropColor(nextSnap.backdropColor);
  };

  // Preload/register HTML elements for uploaded assets
  const registerMediaElement = (asset: MediaAsset) => {
    if (asset.kind === "video" && !videoElementsRef.current.has(asset.url)) {
      const v = document.createElement("video");
      v.src = asset.url;
      v.playsInline = true;
      v.preload = "auto";
      v.addEventListener("loadeddata", () => setLogoTick((x) => x + 1));
      videoElementsRef.current.set(asset.url, v);
    } else if (asset.kind === "image" && !imageElementsRef.current.has(asset.url)) {
      const img = new Image();
      img.addEventListener("load", () => setLogoTick((x) => x + 1));
      img.src = asset.url;
      imageElementsRef.current.set(asset.url, img);
    } else if (asset.kind === "audio" && !audioElementsRef.current.has(asset.url)) {
      const aud = document.createElement("audio");
      aud.src = asset.url;
      aud.preload = "auto";
      audioElementsRef.current.set(asset.url, aud);
    }
  };

  const appendAssetToTimeline = (asset: MediaAsset) => {
    pushSnapshot();
    idCounterRef.current += 1;
    if (asset.kind === "audio") {
      const start = audios.reduce((m, a) => Math.max(m, a.timelineStart + a.duration), 0);
      const newAudio: AudioTimelineClip = {
        id: `aud-${idCounterRef.current}`,
        assetId: asset.id,
        name: asset.name,
        url: asset.url,
        timelineStart: start,
        duration: asset.duration,
        sourceOffset: 0,
        sourceTotalDuration: asset.duration,
        volume: 85,
        muted: false,
        fadeIn: 0.4,
        fadeOut: 0.6,
      };
      setAudios((prev) => [...prev, newAudio]);
      setSelectedAudioId(newAudio.id);
      setSelectedClipId(null);
      setSelectedTextId(null);
      return;
    }

    const newClip: VideoTimelineClip = {
      id: `clip-${idCounterRef.current}`,
      assetId: asset.id,
      kind: asset.kind,
      name: asset.name,
      url: asset.url,
      timelineStart: 0,
      duration: asset.duration,
      sourceOffset: 0,
      sourceTotalDuration: asset.duration,
      speed: 1.0,
      volume: 100,
      muted: false,
      fadeIn: 0,
      fadeOut: 0,
      effect: "none",
      effectSettings: { ...BASE_EFFECT_SETTINGS },
      effectSeed: 17 + idCounterRef.current,
      filter: "none",
      filterIntensity: 100,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      temperature: 0,
      transparency: 0,
      blendMode: "source-over",
      scale: 100,
      rotation: 0,
      flipX: false,
      panX: 0,
      panY: 0,
      thumbnails: asset.thumbnails,
    };

    setClips((prev) => recomputeSequentialStarts([...prev, newClip]));
    setSelectedClipId(newClip.id);
    setSelectedClipIds([newClip.id]);
    setSelectedTextId(null);
    setSelectedAudioId(null);
  };

  const handleUploadFiles = async (files: FileList | null, forceAudio = false) => {
    if (!files || files.length === 0) return;
    setIsLoadingMedia(true);

    try {
      for (const file of Array.from(files)) {
        const url = URL.createObjectURL(file);
        objectUrlsRef.current.push(url);

        const isAudio =
          forceAudio || file.type.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|aac)$/i.test(file.name);
        const isImage = !isAudio && file.type.startsWith("image/");

        if (isAudio) {
          const aud = document.createElement("audio");
          aud.src = url;
          const dur = await new Promise<number>((res) => {
            const tm = setTimeout(() => res(15), 2500);
            aud.addEventListener(
              "loadedmetadata",
              () => {
                clearTimeout(tm);
                res(Number.isFinite(aud.duration) && aud.duration > 0 ? aud.duration : 15);
              },
              { once: true }
            );
          });
          idCounterRef.current += 1;
          const asset: MediaAsset = {
            id: `asset-${idCounterRef.current}`,
            kind: "audio",
            name: file.name,
            url,
            duration: Math.round(dur * 10) / 10,
            thumbnails: [],
          };
          registerMediaElement(asset);
          setAssets((prev) => [...prev, asset]);
          appendAssetToTimeline(asset);
        } else if (isImage) {
          const img = new Image();
          img.src = url;
          await new Promise<void>((res) => {
            img.onload = () => res();
            img.onerror = () => res();
          });
          idCounterRef.current += 1;
          const asset: MediaAsset = {
            id: `asset-${idCounterRef.current}`,
            kind: "image",
            name: file.name,
            url,
            duration: 5.0,
            width: img.naturalWidth,
            height: img.naturalHeight,
            thumbnails: [url],
          };
          registerMediaElement(asset);
          setAssets((prev) => [...prev, asset]);
          appendAssetToTimeline(asset);
        } else if (file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name)) {
          const v = document.createElement("video");
          v.src = url;
          v.playsInline = true;
          v.muted = true;
          await new Promise<void>((res) => {
            const tm = setTimeout(() => res(), 3500);
            v.addEventListener(
              "loadedmetadata",
              () => {
                clearTimeout(tm);
                res();
              },
              { once: true }
            );
            v.addEventListener("error", () => {
              clearTimeout(tm);
              res();
            }, { once: true });
          });

          const dur = await resolveVideoDuration(v, 10);
          // Auto-match aspect ratio on first uploaded video clip
          if (clips.length === 0 && v.videoWidth > 0 && v.videoHeight > 0) {
            if (v.videoWidth > v.videoHeight * 1.15) setAspectRatio("16:9");
            else if (v.videoHeight > v.videoWidth * 1.15) setAspectRatio("9:16");
            else setAspectRatio("1:1");
          }

          const thumbs = await extractFilmstripThumbnails(url, dur, 8);
          idCounterRef.current += 1;
          const asset: MediaAsset = {
            id: `asset-${idCounterRef.current}`,
            kind: "video",
            name: file.name,
            url,
            duration: dur,
            width: v.videoWidth,
            height: v.videoHeight,
            thumbnails: thumbs,
          };
          registerMediaElement(asset);
          setAssets((prev) => [...prev, asset]);
          appendAssetToTimeline(asset);
        }
      }
    } finally {
      setIsLoadingMedia(false);
    }
  };

  const resolveMediaElement = React.useCallback(
    (url: string, kind: "video" | "image") => {
      return kind === "video"
        ? videoElementsRef.current.get(url) ?? null
        : imageElementsRef.current.get(url) ?? null;
    },
    []
  );

  // Render scene at arbitrary timeline timestamp `t` onto any canvas
  const drawTimelineFrameAt = React.useCallback(
    (
      canvas: HTMLCanvasElement,
      t: number,
      previewScale = 1,
      forExport = false
    ) => {
      const targetW = Math.round(currentAspectSpec.w * previewScale);
      const targetH = Math.round(currentAspectSpec.h * previewScale);
      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.fillStyle = backdropColor;
      ctx.fillRect(0, 0, targetW, targetH);

      // 1. Active video or image clip at time `t`
      const activeClip = clips.find(
        (c) => t >= c.timelineStart && t <= c.timelineStart + c.duration + 0.001
      );

      if (activeClip) {
        const localT = Math.max(0, t - activeClip.timelineStart);

        // Fade In / Fade Out + Clip Transparency alpha
        let alpha = 1 - Math.max(0, Math.min(100, activeClip.transparency ?? 0)) / 100;
        if (activeClip.fadeIn > 0 && localT < activeClip.fadeIn) {
          alpha = Math.min(alpha, Math.max(0, localT / activeClip.fadeIn));
        }
        if (activeClip.fadeOut > 0 && activeClip.duration - localT < activeClip.fadeOut) {
          alpha = Math.min(
            alpha,
            Math.max(0, (activeClip.duration - localT) / activeClip.fadeOut)
          );
        }

        const sourceEl =
          activeClip.kind === "video"
            ? videoElementsRef.current.get(activeClip.url)
            : imageElementsRef.current.get(activeClip.url);

        if (sourceEl) {
          const srcW =
            sourceEl instanceof HTMLVideoElement ? sourceEl.videoWidth : sourceEl.naturalWidth;
          const srcH =
            sourceEl instanceof HTMLVideoElement ? sourceEl.videoHeight : sourceEl.naturalHeight;

          if (srcW > 0 && srcH > 0) {
            const activeFilterPreset = VIDEO_FILTER_PRESET_MAP[activeClip.filter];
            const intensity01 = Math.max(
              0,
              Math.min(1, (activeClip.filterIntensity ?? 100) / 100)
            );
            // 1. Shared WebGL Filter pass (source media stays unbaked & intact)
            const gradedFrame =
              activeFilterPreset && activeFilterPreset.id !== "none" && intensity01 > 0.001
                ? renderWebGLFilteredCanvas(
                    sourceEl,
                    Math.min(targetW, srcW),
                    Math.min(targetH, srcH),
                    activeFilterPreset.id,
                    activeFilterPreset.params,
                    intensity01,
                    localT
                  )
                : null;
            const filteredSource: CanvasImageSource = gradedFrame || sourceEl;

            const tempVal = activeClip.temperature ?? 0;
            const tempCss =
              tempVal > 0
                ? `sepia(${Math.round((tempVal / 100) * 26)}%) saturate(${Math.round(100 + (tempVal / 100) * 18)}%)`
                : tempVal < 0
                  ? `hue-rotate(${Math.round((Math.abs(tempVal) / 100) * 14)}deg)`
                  : "";
            const adjustFilterCss = `brightness(${activeClip.brightness}%) contrast(${activeClip.contrast}%) saturate(${activeClip.saturation}%) ${tempCss}`.trim();
            const fitRatio = Math.min(targetW / srcW, targetH / srcH);
            const drawW = srcW * fitRatio;
            const drawH = srcH * fitRatio;

            // 2. Shared WebGL Effect Module pass (works together with filters + trim/split)
            const activeEffectMod =
              activeClip.effect !== "none" ? VIDEO_EFFECT_MAP[activeClip.effect] : undefined;

            let finalClipSource: CanvasImageSource = filteredSource;
            let preFramedStageEffect = false;

            if (activeEffectMod) {
              if (!stageClipBufferRef.current) {
                stageClipBufferRef.current = document.createElement("canvas");
              }
              const buf = stageClipBufferRef.current;
              if (buf.width !== targetW || buf.height !== targetH) {
                buf.width = targetW;
                buf.height = targetH;
              }
              const bctx = buf.getContext("2d");
              if (bctx) {
                bctx.clearRect(0, 0, targetW, targetH);
                bctx.save();
                bctx.filter = adjustFilterCss;
                bctx.translate(
                  targetW / 2 + activeClip.panX * targetW,
                  targetH / 2 + activeClip.panY * targetH
                );
                if (activeClip.rotation !== 0) {
                  bctx.rotate((activeClip.rotation * Math.PI) / 180);
                }
                const userScale = activeClip.scale / 100;
                bctx.scale(activeClip.flipX ? -userScale : userScale, userScale);
                bctx.drawImage(filteredSource, -drawW / 2, -drawH / 2, drawW, drawH);
                bctx.restore();

                const fxOut = renderWebGLEffectCanvas(
                  buf,
                  targetW,
                  targetH,
                  activeEffectMod,
                  activeClip.effectSettings,
                  localT,
                  activeClip.duration,
                  activeClip.effectSeed ?? 17
                );
                if (fxOut) {
                  finalClipSource = fxOut;
                  preFramedStageEffect = true;
                }
              }
            }

            const activeBlend = activeClip.blendMode || "source-over";
            const isDefaultDarkBackdrop =
              backdropColor === "#09090b" || backdropColor === "#000000";

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.globalCompositeOperation =
              activeBlend !== "source-over" && isDefaultDarkBackdrop
                ? "source-over"
                : activeBlend;

            if (preFramedStageEffect) {
              ctx.drawImage(finalClipSource, 0, 0, targetW, targetH);
              if (activeBlend !== "source-over" && isDefaultDarkBackdrop) {
                ctx.save();
                ctx.globalCompositeOperation = activeBlend;
                ctx.globalAlpha = alpha * 0.65;
                ctx.drawImage(finalClipSource, 0, 0, targetW, targetH);
                ctx.restore();
              }
            } else {
              ctx.filter = adjustFilterCss;
              ctx.translate(
                targetW / 2 + activeClip.panX * targetW,
                targetH / 2 + activeClip.panY * targetH
              );
              if (activeClip.rotation !== 0) {
                ctx.rotate((activeClip.rotation * Math.PI) / 180);
              }
              const userScale = activeClip.scale / 100;
              ctx.scale(activeClip.flipX ? -userScale : userScale, userScale);
              ctx.drawImage(finalClipSource, -drawW / 2, -drawH / 2, drawW, drawH);

              if (activeBlend !== "source-over" && isDefaultDarkBackdrop) {
                ctx.save();
                ctx.globalCompositeOperation = activeBlend;
                ctx.globalAlpha = alpha * 0.65;
                ctx.drawImage(finalClipSource, -drawW / 2, -drawH / 2, drawW, drawH);
                ctx.restore();
              }

              if ((activeClip.temperature ?? 0) !== 0) {
                const tv = activeClip.temperature ?? 0;
                ctx.filter = "none";
                ctx.globalCompositeOperation = "soft-light";
                ctx.fillStyle =
                  tv > 0
                    ? `rgba(249, 115, 22, ${((tv / 100) * 0.35).toFixed(3)})`
                    : `rgba(59, 130, 246, ${((Math.abs(tv) / 100) * 0.35).toFixed(3)})`;
                ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
              }
            }
            ctx.restore();
          }
        }
      }

      // 2. Render active text overlays at time `t` via shared renderer
      if (!forExport) textBoxBoundsRef.current.clear();

      for (const txt of texts) {
        if (t < txt.startTime || t > txt.endTime) continue;
        const localT = t - txt.startTime;
        const bounds = renderTextOverlayFrame(ctx, txt, localT, targetW, targetH, {
          isSelected: !forExport && txt.id === selectedTextId,
          logoImages: logoImagesRef.current,
        });
        if (!forExport) {
          textBoxBoundsRef.current.set(txt.id, bounds);
        }
      }
    },
    [currentAspectSpec, backdropColor, clips, texts, selectedTextId]
  );

  // Pause all HTML media elements
  const pauseAllMediaElements = React.useCallback(() => {
    for (const v of videoElementsRef.current.values()) {
      if (!v.paused) v.pause();
    }
    for (const a of audioElementsRef.current.values()) {
      if (!a.paused) a.pause();
    }
  }, []);

  // Seek media elements cleanly when scrubbing or pausing
  const syncMediaForTime = React.useCallback(
    (t: number, playing: boolean) => {
      const activeClip = clips.find(
        (c) => t >= c.timelineStart && t <= c.timelineStart + c.duration + 0.001
      );

      for (const [url, v] of videoElementsRef.current.entries()) {
        if (activeClip && activeClip.kind === "video" && activeClip.url === url) {
          const desiredSrcT = Math.min(
            activeClip.sourceTotalDuration - 0.03,
            activeClip.sourceOffset + Math.max(0, t - activeClip.timelineStart) * activeClip.speed
          );
          v.muted = previewMuted || activeClip.muted || activeClip.volume === 0;
          v.volume = Math.max(0, Math.min(1, activeClip.volume / 100));
          v.playbackRate = Math.max(0.25, Math.min(4, activeClip.speed));
          if (Math.abs(v.currentTime - desiredSrcT) > (playing ? 0.22 : 0.04)) {
            v.currentTime = desiredSrcT;
          }
          if (playing && v.paused) {
            void v.play().catch(() => {});
          } else if (!playing && !v.paused) {
            v.pause();
          }
        } else if (!v.paused) {
          v.pause();
        }
      }

      const activeAudios = audios.filter(
        (a) => t >= a.timelineStart && t <= a.timelineStart + a.duration + 0.001
      );
      for (const [url, aud] of audioElementsRef.current.entries()) {
        const match = activeAudios.find((a) => a.url === url);
        if (match) {
          const desiredSrcT = Math.min(
            match.sourceTotalDuration - 0.05,
            match.sourceOffset + Math.max(0, t - match.timelineStart)
          );
          aud.muted = previewMuted || match.muted || match.volume === 0;
          aud.volume = Math.max(0, Math.min(1, match.volume / 100));
          if (Math.abs(aud.currentTime - desiredSrcT) > (playing ? 0.25 : 0.06)) {
            aud.currentTime = desiredSrcT;
          }
          if (playing && aud.paused) {
            void aud.play().catch(() => {});
          } else if (!playing && !aud.paused) {
            aud.pause();
          }
        } else if (!aud.paused) {
          aud.pause();
        }
      }
    },
    [clips, audios, previewMuted]
  );

  // Preload optional Intro/Outro uploaded logos for preview & export
  React.useEffect(() => {
    for (const t of texts) {
      if (t.logoUrl && !logoImagesRef.current.has(t.logoUrl)) {
        const img = new Image();
        img.onload = () => setLogoTick((v) => v + 1);
        img.src = t.logoUrl;
        logoImagesRef.current.set(t.logoUrl, img);
      }
    }
  }, [texts]);

  // Redraw preview canvas whenever idle state or scrub position updates
  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    syncMediaForTime(currentTime, isPlaying);
    drawTimelineFrameAt(canvas, currentTime, 0.5, false);
  }, [currentTime, isPlaying, syncMediaForTime, drawTimelineFrameAt, logoTick]);

  // Real-time playback animation loop
  React.useEffect(() => {
    if (!isPlaying) {
      pauseAllMediaElements();
      return;
    }
    let rafId = 0;
    let lastTs = performance.now();
    let localTime = currentTime;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      localTime += dt;

      if (localTime >= totalDuration) {
        setCurrentTime(0);
        setIsPlaying(false);
        pauseAllMediaElements();
        return;
      }

      setCurrentTime(localTime);
      syncMediaForTime(localTime, true);
      if (canvasRef.current) {
        drawTimelineFrameAt(canvasRef.current, localTime, 0.5, false);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // Intentionally drive playback from isPlaying & totalDuration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, totalDuration]);

  // Split selected Video Clip, Text Overlay, or Audio Clip right at playhead `currentTime`
  const handleSplitAtPlayhead = () => {
    const t = currentTime;

    if (selectedTextId) {
      const target = texts.find((x) => x.id === selectedTextId);
      if (target && t > target.startTime + 0.2 && t < target.endTime - 0.2) {
        pushSnapshot();
        idCounterRef.current += 1;
        const first: TextTimelineOverlay = { ...target, endTime: t };
        const second: TextTimelineOverlay = {
          ...target,
          id: `txt-${idCounterRef.current}`,
          startTime: t,
        };
        setTexts((prev) => prev.flatMap((x) => (x.id === target.id ? [first, second] : [x])));
        setSelectedTextId(second.id);
        return;
      }
    }

    if (selectedAudioId) {
      const target = audios.find((a) => a.id === selectedAudioId);
      if (target && t > target.timelineStart + 0.25 && t < target.timelineStart + target.duration - 0.25) {
        pushSnapshot();
        idCounterRef.current += 1;
        const dur1 = t - target.timelineStart;
        const dur2 = target.duration - dur1;
        const first: AudioTimelineClip = { ...target, duration: dur1 };
        const second: AudioTimelineClip = {
          ...target,
          id: `aud-${idCounterRef.current}`,
          timelineStart: t,
          duration: dur2,
          sourceOffset: target.sourceOffset + dur1,
        };
        setAudios((prev) => prev.flatMap((a) => (a.id === target.id ? [first, second] : [a])));
        setSelectedAudioId(second.id);
        return;
      }
    }

    // Default: split selected video clip OR whichever video clip sits under the playhead
    const clipToSplit =
      (selectedClipId ? clips.find((c) => c.id === selectedClipId) : null) ||
      clips.find((c) => t > c.timelineStart + 0.25 && t < c.timelineStart + c.duration - 0.25);

    if (
      clipToSplit &&
      t > clipToSplit.timelineStart + 0.25 &&
      t < clipToSplit.timelineStart + clipToSplit.duration - 0.25
    ) {
      pushSnapshot();
      idCounterRef.current += 1;
      const firstDur = Math.round((t - clipToSplit.timelineStart) * 100) / 100;
      const secondDur = Math.round((clipToSplit.duration - firstDur) * 100) / 100;
      const secondSrcOffset =
        clipToSplit.kind === "video"
          ? clipToSplit.sourceOffset + firstDur * clipToSplit.speed
          : 0;

      const first: VideoTimelineClip = {
        ...clipToSplit,
        duration: firstDur,
        effectSettings: clipToSplit.effectSettings ? { ...clipToSplit.effectSettings } : undefined,
      };
      const second: VideoTimelineClip = {
        ...clipToSplit,
        id: `clip-${idCounterRef.current}`,
        duration: secondDur,
        sourceOffset: secondSrcOffset,
        effectSettings: clipToSplit.effectSettings ? { ...clipToSplit.effectSettings } : undefined,
      };

      setClips((prev) =>
        recomputeSequentialStarts(
          prev.flatMap((c) => (c.id === clipToSplit.id ? [first, second] : [c]))
        )
      );
      setSelectedClipId(second.id);
      setSelectedTextId(null);
      setSelectedAudioId(null);
    }
  };

  const handleAddTextPreset = (presetId: string, startAt?: number) => {
    pushSnapshot();
    idCounterRef.current += 1;
    const insertAt = Math.max(0, startAt !== undefined ? startAt : currentTime);
    const item = createOverlayFromPreset(presetId, insertAt, `txt-${idCounterRef.current}`);
    setTexts((prev) => [...prev, item]);
    setSelectedTextId(item.id);
    setSelectedClipId(null);
    setSelectedAudioId(null);
    setActiveTab("text");
    setDrawerOpen(true);
    setCurrentTime(Math.max(0, insertAt + 0.05));
  };

  const handleAddTextOverlay = () => {
    handleAddTextPreset("plain-text");
  };

  const handleDeleteSelected = () => {
    if (selectedTextId) {
      pushSnapshot();
      setTexts((prev) => prev.filter((t) => t.id !== selectedTextId));
      setSelectedTextId(null);
    } else if (selectedAudioId) {
      pushSnapshot();
      setAudios((prev) => prev.filter((a) => a.id !== selectedAudioId));
      setSelectedAudioId(null);
    } else if (selectedClipId) {
      pushSnapshot();
      setClips((prev) =>
        recomputeSequentialStarts(prev.filter((c) => c.id !== selectedClipId))
      );
      setSelectedClipId(null);
    }
  };

  const handleDuplicateSelected = () => {
    if (selectedClipId) {
      const src = clips.find((c) => c.id === selectedClipId);
      if (!src) return;
      pushSnapshot();
      idCounterRef.current += 1;
      const copy: VideoTimelineClip = {
        ...src,
        id: `clip-${idCounterRef.current}`,
        effectSettings: src.effectSettings ? { ...src.effectSettings } : undefined,
      };
      setClips((prev) => recomputeSequentialStarts([...prev, copy]));
      setSelectedClipId(copy.id);
    } else if (selectedTextId) {
      const src = texts.find((t) => t.id === selectedTextId);
      if (!src) return;
      pushSnapshot();
      idCounterRef.current += 1;
      const dur = src.endTime - src.startTime;
      const copy: TextTimelineOverlay = {
        ...src,
        id: `txt-${idCounterRef.current}`,
        startTime: src.endTime,
        endTime: src.endTime + dur,
      };
      setTexts((prev) => [...prev, copy]);
      setSelectedTextId(copy.id);
    }
  };

  const moveClipOrder = (clipId: string, dir: -1 | 1) => {
    const idx = clips.findIndex((c) => c.id === clipId);
    if (idx === -1) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= clips.length) return;
    pushSnapshot();
    const copy = [...clips];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    setClips(recomputeSequentialStarts(copy));
  };

  const updateClip = (id: string, patch: Partial<VideoTimelineClip>) => {
    setClips((prev) => {
      const mapped = prev.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        if (patch.speed !== undefined && c.kind === "video") {
          const baseContentSec = c.duration * c.speed;
          next.duration = Math.max(0.4, Math.round((baseContentSec / patch.speed) * 100) / 100);
        }
        return next;
      });
      return recomputeSequentialStarts(mapped);
    });
  };

  // Persist project settings & non-destructive clip filters locally
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const projectData = {
        aspectRatio,
        backdropColor,
        clips: clips.map((c) => ({
          id: c.id,
          name: c.name,
          filter: c.filter,
          filterIntensity: c.filterIntensity ?? 100,
          effect: c.effect,
          effectSettings: c.effectSettings,
          effectSeed: c.effectSeed,
          brightness: c.brightness,
          contrast: c.contrast,
          saturation: c.saturation,
          temperature: c.temperature,
          transparency: c.transparency,
          blendMode: c.blendMode,
        })),
        updatedAt: Date.now(),
      };
      window.localStorage.setItem("edito_video_studio_project", JSON.stringify(projectData));
    } catch {}
  }, [clips, aspectRatio, backdropColor]);

  const updateText = (id: string, patch: Partial<TextTimelineOverlay>) => {
    setTexts((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const updateAudio = (id: string, patch: Partial<AudioTimelineClip>) => {
    setAudios((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  // Interactive text dragging, corner resizing, and top-handle rotation on preview canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;

    // Prioritize selected text handles (rotate / resize) before body hit test
    if (selectedTextId) {
      const sel = texts.find((t) => t.id === selectedTextId);
      const selBox = textBoxBoundsRef.current.get(selectedTextId);
      if (sel && selBox) {
        if (Math.hypot(cx - selBox.rotateHandleX, cy - selBox.rotateHandleY) <= 14) {
          e.currentTarget.setPointerCapture(e.pointerId);
          textDragStateRef.current = {
            id: sel.id,
            mode: "rotate",
            startSize: sel.size,
            startDist: 1,
            startAngle: Math.atan2(cy - selBox.cy, cx - selBox.cx),
            startRot: sel.rotation,
          };
          return;
        }
        if (Math.hypot(cx - selBox.resizeHandleX, cy - selBox.resizeHandleY) <= 14) {
          e.currentTarget.setPointerCapture(e.pointerId);
          textDragStateRef.current = {
            id: sel.id,
            mode: "resize",
            startSize: sel.size,
            startDist: Math.max(12, Math.hypot(cx - selBox.cx, cy - selBox.cy)),
            startAngle: 0,
            startRot: sel.rotation,
          };
          return;
        }
      }
    }

    const visibleTexts = texts.filter(
      (t) => currentTime >= t.startTime && currentTime <= t.endTime
    );
    for (let i = visibleTexts.length - 1; i >= 0; i--) {
      const t = visibleTexts[i];
      const box = textBoxBoundsRef.current.get(t.id);
      if (!box) continue;
      const rad = (-box.rotation * Math.PI) / 180;
      const dx = cx - box.cx;
      const dy = cy - box.cy;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);

      if (Math.abs(lx) <= box.w / 2 + 10 && Math.abs(ly) <= box.h / 2 + 10) {
        e.currentTarget.setPointerCapture(e.pointerId);
        textDragStateRef.current = {
          id: t.id,
          mode: "drag",
          startSize: t.size,
          startDist: 1,
          startAngle: 0,
          startRot: t.rotation,
        };
        setSelectedTextId(t.id);
        setSelectedClipId(null);
        setSelectedAudioId(null);
        setActiveTab("text");
        setDrawerOpen(true);
        setTextPanelView("inspector");
        return;
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = textDragStateRef.current;
    const canvas = canvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();

    if (drag.mode === "drag") {
      const nx = Math.max(0.03, Math.min(0.97, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0.03, Math.min(0.97, (e.clientY - rect.top) / rect.height));
      updateText(drag.id, { x: nx, y: ny });
      return;
    }

    const box = textBoxBoundsRef.current.get(drag.id);
    if (!box) return;
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;

    if (drag.mode === "resize") {
      const dist = Math.max(12, Math.hypot(cx - box.cx, cy - box.cy));
      const nextSize = Math.round(
        Math.max(14, Math.min(150, drag.startSize * (dist / drag.startDist)))
      );
      updateText(drag.id, { size: nextSize });
    } else if (drag.mode === "rotate") {
      const angle = Math.atan2(cy - box.cy, cx - box.cx);
      let deg = Math.round(drag.startRot + ((angle - drag.startAngle) * 180) / Math.PI);
      while (deg > 180) deg -= 360;
      while (deg < -180) deg += 360;
      updateText(drag.id, { rotation: deg });
    }
  };

  const handleCanvasPointerUp = () => {
    textDragStateRef.current = null;
  };

  // Timeline scrub click/drag
  const scrubFromClientX = (clientX: number) => {
    const el = timelineContainerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left + el.scrollLeft - 96); // 96px track label column
    const t = Math.max(0, Math.min(Math.max(0.5, totalDuration), x / timelineZoom));
    setCurrentTime(Math.round(t * 20) / 20);
  };

  // Full Timeline Export (Render all clips + Zoom/Filters + Text Overlays + Audio -> WebM/MP4)
  const handleExportTimeline = async () => {
    if (totalDuration <= 0) return;
    setIsPlaying(false);
    pauseAllMediaElements();
    setIsExporting(true);
    setExportProgress(2);
    setExportStage("Preparing video canvas & audio timeline...");

    let exportAudioCtx: AudioContext | null = null;
    const cleanupNodes: Array<() => void> = [];

    try {
      const exportCanvas = document.createElement("canvas");
      exportCanvas.width = currentAspectSpec.w;
      exportCanvas.height = currentAspectSpec.h;

      const stream = exportCanvas.captureStream(30);

      // Mix video/audio tracks cleanly in AudioContext if available
      const hasAudioSources =
        clips.some((c) => c.kind === "video" && !c.muted && c.volume > 0) ||
        audios.some((a) => !a.muted && a.volume > 0);

      let audioDest: MediaStreamAudioDestinationNode | null = null;
      if (hasAudioSources) {
        exportAudioCtx = new AudioContext();
        audioDest = exportAudioCtx.createMediaStreamDestination();
        const masterAudioTrack = audioDest.stream.getAudioTracks()[0];
        if (masterAudioTrack) stream.addTrack(masterAudioTrack);
      }

      const mimeCandidates = hasAudioSources
        ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
        : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
      const chosenMime =
        mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";

      drawTimelineFrameAt(exportCanvas, 0, 1, true);
      const recorder = new MediaRecorder(stream, {
        mimeType: chosenMime,
        videoBitsPerSecond: 4_500_000,
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime }));
      });

      // Helper clones for export playback so preview DOM stays pristine
      const expVideos = new Map<string, HTMLVideoElement>();
      const expAudios = new Map<string, HTMLAudioElement>();
      for (const c of clips) {
        if (c.kind === "video" && !expVideos.has(c.url)) {
          const ev = document.createElement("video");
          ev.src = c.url;
          ev.playsInline = true;
          ev.crossOrigin = "anonymous";
          await new Promise<void>((res) => {
            const tm = setTimeout(() => res(), 2000);
            ev.addEventListener("loadeddata", () => { clearTimeout(tm); res(); }, { once: true });
          });
          if (exportAudioCtx && audioDest) {
            try {
              const node = exportAudioCtx.createMediaElementSource(ev);
              node.connect(audioDest);
              cleanupNodes.push(() => node.disconnect());
            } catch {}
          }
          expVideos.set(c.url, ev);
        }
      }
      for (const a of audios) {
        if (!expAudios.has(a.url)) {
          const ea = document.createElement("audio");
          ea.src = a.url;
          if (exportAudioCtx && audioDest) {
            try {
              const node = exportAudioCtx.createMediaElementSource(ea);
              node.connect(audioDest);
              cleanupNodes.push(() => node.disconnect());
            } catch {}
          }
          expAudios.set(a.url, ea);
        }
      }

      // Swap video pool temporarily so drawTimelineFrameAt draws from expVideos
      const origVideos = videoElementsRef.current;
      videoElementsRef.current = expVideos;

      recorder.start(200);
      setExportStage("Rendering timeline effects & overlays...");

      const startWall = performance.now();
      await new Promise<void>((resolve) => {
        const step = () => {
          const elapsed = (performance.now() - startWall) / 1000;
          if (elapsed >= totalDuration) {
            for (const v of expVideos.values()) v.pause();
            for (const a of expAudios.values()) a.pause();
            resolve();
            return;
          }

          const activeClip = clips.find(
            (c) => elapsed >= c.timelineStart && elapsed <= c.timelineStart + c.duration + 0.001
          );
          for (const [url, v] of expVideos.entries()) {
            if (activeClip && activeClip.kind === "video" && activeClip.url === url) {
              const desired = Math.min(
                activeClip.sourceTotalDuration - 0.03,
                activeClip.sourceOffset + (elapsed - activeClip.timelineStart) * activeClip.speed
              );
              v.muted = activeClip.muted || activeClip.volume === 0;
              v.volume = Math.max(0, Math.min(1, activeClip.volume / 100));
              v.playbackRate = Math.max(0.25, Math.min(4, activeClip.speed));
              if (Math.abs(v.currentTime - desired) > 0.25) v.currentTime = desired;
              if (v.paused) void v.play().catch(() => {});
            } else if (!v.paused) {
              v.pause();
            }
          }

          const activeAud = audios.filter(
            (a) => elapsed >= a.timelineStart && elapsed <= a.timelineStart + a.duration + 0.001
          );
          for (const [url, aud] of expAudios.entries()) {
            const m = activeAud.find((x) => x.url === url);
            if (m) {
              const desired = Math.min(
                m.sourceTotalDuration - 0.05,
                m.sourceOffset + (elapsed - m.timelineStart)
              );
              aud.muted = m.muted || m.volume === 0;
              aud.volume = Math.max(0, Math.min(1, m.volume / 100));
              if (Math.abs(aud.currentTime - desired) > 0.25) aud.currentTime = desired;
              if (aud.paused) void aud.play().catch(() => {});
            } else if (!aud.paused) {
              aud.pause();
            }
          }

          drawTimelineFrameAt(exportCanvas, elapsed, 1, true);
          setExportProgress(Math.min(90, Math.max(4, Math.round((elapsed / totalDuration) * 90))));
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });

      videoElementsRef.current = origVideos;
      recorder.stop();
      let finalBlob = await recordingDone;
      let finalExt = "webm";

      setExportStage("Finalizing video duration & MP4 container...");
      setExportProgress(94);
      try {
        finalBlob = await Promise.race([
          fixWebmDuration(finalBlob, Math.round(totalDuration * 1000)),
          new Promise<Blob>((res) => setTimeout(() => res(finalBlob), 3500)),
        ]);
      } catch {}

      try {
        const mp4 = await convertBlobToMp4WithFFmpeg(finalBlob, "webm");
        if (mp4) {
          finalBlob = mp4.blob;
          finalExt = mp4.extension;
        }
      } catch {}

      const outUrl = URL.createObjectURL(finalBlob);
      objectUrlsRef.current.push(outUrl);
      setExportedVideo({
        url: outUrl,
        fileName: `edito_video_studio_${Date.now()}.${finalExt}`,
        sizeBytes: finalBlob.size,
      });
      setExportProgress(100);
      setExportStage("Export Ready!");
      analytics.track({ action: "tool_export", tool: "video-studio", category: "video" });
    } catch (err) {
      console.error("Video Studio export error:", err);
      setExportStage("Export failed — please retry.");
    } finally {
      for (const fn of cleanupNodes) fn();
      if (exportAudioCtx) void exportAudioCtx.close().catch(() => {});
      setIsExporting(false);
    }
  };

  const selectedClip = selectedClipId
    ? clips.find((c) => c.id === selectedClipId)
    : clips.find((c) => currentTime >= c.timelineStart && currentTime <= c.timelineStart + c.duration);
  const selectedText = selectedTextId ? texts.find((t) => t.id === selectedTextId) : undefined;
  const selectedAudio = selectedAudioId ? audios.find((a) => a.id === selectedAudioId) : undefined;

  const timelineTrackWidth = Math.max(680, Math.ceil((totalDuration + 4) * timelineZoom));

  return (
    <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-4 py-4 space-y-3">
      <input
        ref={mediaInputRef}
        type="file"
        accept="video/*,image/*,.mp4,.webm,.mov,.m4v,.mkv"
        multiple
        onChange={(e) => {
          void handleUploadFiles(e.target.files, false);
          e.target.value = "";
        }}
        className="hidden"
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg"
        multiple
        onChange={(e) => {
          void handleUploadFiles(e.target.files, true);
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* Top Clipchamp-Style Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#e5e7eb] dark:border-[#27272a]">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-[6px] bg-[#a855f7]/15 text-[#a855f7] border border-[#a855f7]/30 flex items-center justify-center">
            <Film className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#111827] dark:text-[#f4f4f5]">
                Video Editor Studio
              </h1>
              <Badge variant="outline" className="text-[10px]">
                {aspectRatio}
              </Badge>
            </div>
            <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
              Split clips, apply Zoom In / Zoom Out &amp; motion effects, style animated text, upload media &amp; music.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="h-8 px-2.5 text-xs"
            title="Undo"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="h-8 px-2.5 text-xs"
            title="Redo"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => mediaInputRef.current?.click()}
            className="h-8 px-3 text-xs"
          >
            <Upload className="h-3.5 w-3.5 mr-1.5" />
            Upload Media
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={totalDuration <= 0 || isExporting}
            onClick={handleExportTimeline}
            className="h-8 px-3.5 text-xs font-semibold bg-[#a855f7] hover:bg-[#9333ea] text-white"
          >
            {isExporting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                Exporting {exportProgress}%
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Export Video
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Main Workspace: Preview Canvas + Clipchamp-style Right Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* Center Video Preview Stage */}
        <Card
          className={`${
            drawerOpen ? "lg:col-span-8" : "lg:col-span-11"
          } border-[#e5e7eb] dark:border-[#27272a] bg-[#0b0b0f] p-3 flex flex-col justify-between min-h-[380px]`}
        >
          {/* Stage Top Micro-Toolbar */}
          <div className="flex items-center justify-between gap-2 pb-2 text-[11px] text-[#a1a1aa]">
            <div className="flex items-center gap-1.5">
              {ASPECT_PRESETS.map((ap) => (
                <button
                  key={ap.id}
                  type="button"
                  onClick={() => setAspectRatio(ap.id)}
                  className={`px-2 py-0.5 rounded-[4px] border font-mono text-[10px] transition-colors ${
                    aspectRatio === ap.id
                      ? "border-[#a855f7] bg-[#a855f7]/20 text-white"
                      : "border-[#27272a] hover:border-[#3f3f46]"
                  }`}
                >
                  {ap.id}
                </button>
              ))}
            </div>
            <span className="font-mono text-[10px]">
              {selectedText
                ? "Drag text to move • Corner to resize • Top dot to rotate"
                : selectedClip
                  ? `${selectedClip.name} (${selectedClip.effect})`
                  : "Upload media or pick a Text preset to start"}
            </span>
          </div>

          {/* Canvas Viewport */}
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("application/x-edito-text-preset")) {
                e.preventDefault();
              }
            }}
            onDrop={(e) => {
              const presetId = e.dataTransfer.getData("application/x-edito-text-preset");
              if (presetId) {
                e.preventDefault();
                handleAddTextPreset(presetId, currentTime);
              }
            }}
            className="flex-1 flex items-center justify-center py-2 overflow-hidden"
          >
            {clips.length === 0 && texts.length === 0 ? (
              <div
                onClick={() => mediaInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleUploadFiles(e.dataTransfer.files, false);
                }}
                className="w-full max-w-md border-2 border-dashed border-[#27272a] hover:border-[#a855f7] rounded-[8px] p-10 text-center cursor-pointer transition-colors bg-[#121218]"
              >
                {isLoadingMedia ? (
                  <div className="flex flex-col items-center gap-2 text-[#f4f4f5]">
                    <Loader2 className="h-8 w-8 animate-spin text-[#a855f7]" />
                    <span className="text-xs font-medium">Loading media &amp; generating filmstrip...</span>
                  </div>
                ) : (
                  <>
                    <div className="mx-auto h-11 w-11 rounded-full bg-[#a855f7]/15 text-[#a855f7] flex items-center justify-center mb-2.5">
                      <Upload className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-semibold text-white">
                      Upload Videos, Photos, or Audio Clips
                    </p>
                    <p className="text-[11px] text-[#a1a1aa] mt-1">
                      MP4, WebM, MOV, PNG, JPG, MP3 • Multi-clip timeline inside browser
                    </p>
                  </>
                )}
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                className="max-h-[46vh] max-w-full rounded-[4px] border border-[#27272a] shadow-lg touch-none cursor-crosshair"
              />
            )}
          </div>

          {/* Transport Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#27272a]">
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCurrentTime(0)}
                disabled={totalDuration === 0}
                className="h-7 w-7 p-0 border-[#27272a] bg-[#18181c] text-white"
                title="Jump to start"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCurrentTime((t) => Math.max(0, t - 5))}
                disabled={totalDuration === 0}
                className="h-7 px-2 text-[10px] font-mono border-[#27272a] bg-[#18181c] text-white"
              >
                -5s
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={totalDuration === 0}
                onClick={() => {
                  if (currentTime >= totalDuration) setCurrentTime(0);
                  setIsPlaying((p) => !p);
                }}
                className="h-8 w-8 rounded-full p-0 bg-white text-black hover:bg-white/90"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCurrentTime((t) => Math.min(totalDuration, t + 5))}
                disabled={totalDuration === 0}
                className="h-7 px-2 text-[10px] font-mono border-[#27272a] bg-[#18181c] text-white"
              >
                +5s
              </Button>
            </div>

            <div className="font-mono text-xs text-[#f4f4f5]">
              {formatTime(currentTime)}{" "}
              <span className="text-[#71717a]">/ {formatTime(totalDuration)}</span>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPreviewMuted((m) => !m)}
              className="h-7 px-2 text-xs text-[#a1a1aa] hover:text-white"
            >
              {previewMuted ? <VolumeX className="h-3.5 w-3.5 mr-1" /> : <Volume2 className="h-3.5 w-3.5 mr-1" />}
              {previewMuted ? "Muted" : "Sound"}
            </Button>
          </div>
        </Card>

        {/* Right Clipchamp-Style Inspector + Vertical Tool Rail */}
        <Card
          className={`${
            drawerOpen ? "lg:col-span-4" : "lg:col-span-1"
          } border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] flex overflow-hidden min-h-[380px]`}
        >
          {/* Tool Drawer Content */}
          {drawerOpen && (
          <div className="flex-1 p-3.5 overflow-y-auto max-h-[54vh] space-y-3 bg-white dark:bg-[#121216]">
            {activeTab === "media" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
                  Your Media Library
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => mediaInputRef.current?.click()}
                    className="h-8 text-[11px] bg-[#a855f7] hover:bg-[#9333ea] text-white"
                  >
                    <ImagePlus className="h-3.5 w-3.5 mr-1" />
                    Video / Photo
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => audioInputRef.current?.click()}
                    className="h-8 text-[11px]"
                  >
                    <Music className="h-3.5 w-3.5 mr-1" />
                    Add Music
                  </Button>
                </div>

                {assets.length === 0 ? (
                  <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] py-4 text-center">
                    Uploaded videos, images, and music appear here so you can reuse or re-insert clips anytime.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {assets.map((asset) => (
                      <div
                        key={asset.id}
                        className="p-2 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {asset.thumbnails[0] ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={asset.thumbnails[0]}
                              alt={asset.name}
                              className="h-8 w-11 rounded-[3px] object-cover shrink-0 bg-black"
                            />
                          ) : (
                            <div className="h-8 w-11 rounded-[3px] bg-[#10b981]/15 text-[#10b981] flex items-center justify-center shrink-0">
                              <Music className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium truncate">{asset.name}</div>
                            <div className="text-[10px] font-mono text-[#6b7280] dark:text-[#a1a1aa]">
                              {asset.kind.toUpperCase()} • {asset.duration.toFixed(1)}s
                            </div>
                          </div>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => appendAssetToTimeline(asset)}
                          className="h-6 px-2 text-[10px] shrink-0"
                        >
                          <Plus className="h-3 w-3 mr-0.5" /> Add
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "text" &&
              (textPanelView === "inspector" && selectedText ? (
                <TextOverlayInspector
                  overlay={selectedText}
                  onUpdate={(patch) => updateText(selectedText.id, patch)}
                  onBackToPresets={() => setTextPanelView("presets")}
                  onCollapse={() => setDrawerOpen(false)}
                  onDelete={handleDeleteSelected}
                />
              ) : (
                <TextPresetPanel
                  onAddPreset={(presetId) => handleAddTextPreset(presetId)}
                  onCollapse={() => setDrawerOpen(false)}
                  hasSelectedOverlay={Boolean(selectedText)}
                  onOpenInspector={() => setTextPanelView("inspector")}
                />
              ))}

            {activeTab === "effects" && (() => {
              const targetClip = selectedClip ?? clips[0] ?? null;
              const effectiveSelectedIds =
                selectedClipIds.length > 0
                  ? selectedClipIds.filter((id) => clips.some((c) => c.id === id))
                  : targetClip
                    ? [targetClip.id]
                    : [];
              const activeKey = targetClip
                ? `${targetClip.id}:${targetClip.url}:${Math.floor(currentTime * 2)}:${logoTick}`
                : "empty";
              const activeMod = targetClip ? VIDEO_EFFECT_MAP[targetClip.effect] : undefined;
              const currentSettings: ClipEffectSettings = {
                ...BASE_EFFECT_SETTINGS,
                ...(activeMod?.defaultSettings || {}),
                ...(targetClip?.effectSettings || {}),
              };

              return (
                <EffectsPanel
                  activeEffectId={targetClip?.effect ?? "none"}
                  effectSettings={currentSettings}
                  selectedClipCount={effectiveSelectedIds.length}
                  clipUrl={targetClip?.url ?? null}
                  clipKind={targetClip?.kind ?? null}
                  resolveMediaElement={resolveMediaElement}
                  sourceKey={activeKey}
                  onSelectEffect={(effectId) => {
                    if (effectiveSelectedIds.length === 0) return;
                    pushSnapshot();
                    const mod = VIDEO_EFFECT_MAP[effectId];
                    const nextSettings = {
                      ...BASE_EFFECT_SETTINGS,
                      ...(mod?.defaultSettings || {}),
                    };
                    setClips((prev) =>
                      prev.map((c) =>
                        effectiveSelectedIds.includes(c.id)
                          ? { ...c, effect: effectId, effectSettings: { ...nextSettings } }
                          : c
                      )
                    );
                  }}
                  onUpdateSettings={(patch) => {
                    if (effectiveSelectedIds.length === 0) return;
                    setClips((prev) =>
                      prev.map((c) => {
                        if (!effectiveSelectedIds.includes(c.id)) return c;
                        const mod = VIDEO_EFFECT_MAP[c.effect];
                        return {
                          ...c,
                          effectSettings: {
                            ...BASE_EFFECT_SETTINGS,
                            ...(mod?.defaultSettings || {}),
                            ...(c.effectSettings || {}),
                            ...patch,
                          },
                        };
                      })
                    );
                  }}
                  onResetSettings={() => {
                    if (effectiveSelectedIds.length === 0 || !targetClip) return;
                    pushSnapshot();
                    const mod = VIDEO_EFFECT_MAP[targetClip.effect];
                    const resetVals = {
                      ...BASE_EFFECT_SETTINGS,
                      ...(mod?.defaultSettings || {}),
                    };
                    setClips((prev) =>
                      prev.map((c) =>
                        effectiveSelectedIds.includes(c.id)
                          ? { ...c, effectSettings: { ...resetVals } }
                          : c
                      )
                    );
                  }}
                  onCollapse={() => setDrawerOpen(false)}
                />
              );
            })()}

            {activeTab === "filters" && (() => {
              const targetClip = selectedClip ?? clips[0] ?? null;
              const effectiveSelectedIds =
                selectedClipIds.length > 0
                  ? selectedClipIds.filter((id) => clips.some((c) => c.id === id))
                  : targetClip
                    ? [targetClip.id]
                    : [];
              const activeKey = targetClip
                ? `${targetClip.id}:${targetClip.url}:${Math.floor(currentTime * 2)}:${logoTick}`
                : "empty";

              return (
                <FiltersPanel
                  activeFilterId={targetClip?.filter ?? "none"}
                  filterIntensity={targetClip?.filterIntensity ?? 100}
                  selectedClipCount={effectiveSelectedIds.length}
                  totalClipCount={clips.length}
                  clipUrl={targetClip?.url ?? null}
                  clipKind={targetClip?.kind ?? null}
                  resolveMediaElement={resolveMediaElement}
                  sourceKey={activeKey}
                  onSelectFilter={(filterId) => {
                    if (effectiveSelectedIds.length === 0) return;
                    pushSnapshot();
                    const patch: Partial<VideoTimelineClip> = { filter: filterId };
                    if (filterId !== "none" && (targetClip?.filterIntensity ?? 100) === 0) {
                      patch.filterIntensity = 100;
                    }
                    setClips((prev) =>
                      prev.map((c) =>
                        effectiveSelectedIds.includes(c.id) ? { ...c, ...patch } : c
                      )
                    );
                  }}
                  onChangeIntensity={(val) => {
                    if (effectiveSelectedIds.length === 0) return;
                    setClips((prev) =>
                      prev.map((c) =>
                        effectiveSelectedIds.includes(c.id)
                          ? { ...c, filterIntensity: val }
                          : c
                      )
                    );
                  }}
                  onApplyToAll={() => {
                    if (clips.length === 0 || !targetClip) return;
                    pushSnapshot();
                    const flt = targetClip.filter;
                    const inten = targetClip.filterIntensity ?? 100;
                    setClips((prev) =>
                      prev.map((c) => ({ ...c, filter: flt, filterIntensity: inten }))
                    );
                  }}
                  onCollapse={() => setDrawerOpen(false)}
                />
              );
            })()}

            {activeTab === "colors" && (() => {
              const targetClip = selectedClip ?? clips[0] ?? null;
              const blendModes: Array<{ value: GlobalCompositeOperation; label: string }> = [
                { value: "source-over", label: "Normal" },
                { value: "darken", label: "Darken" },
                { value: "multiply", label: "Multiply" },
                { value: "lighten", label: "Lighten" },
                { value: "screen", label: "Screen" },
                { value: "overlay", label: "Overlay" },
              ];
              const activeBlendMode = targetClip?.blendMode ?? "source-over";
              const activeBlendLabel =
                blendModes.find((b) => b.value === activeBlendMode)?.label ?? "Normal";
              const rangeThumbClass =
                "w-full h-1 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#8b5cf6] [&::-webkit-slider-thumb]:ring-4 [&::-webkit-slider-thumb]:ring-[#8b5cf6]/30 [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#18181b] [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#8b5cf6] [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[#18181b]";

              return (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
                        Adjust colors
                      </span>
                      {targetClip && (
                        <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#f4f4f5] dark:bg-[#1c1c21] px-1.5 py-0.5 text-[10px] font-mono text-[#6b7280] dark:text-[#d4d4d8]">
                          <Play className="h-2.5 w-2.5" />
                          {Math.max(1, clips.findIndex((c) => c.id === targetClip.id) + 1)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBlendMenuOpen(false);
                        setActiveTab("media");
                      }}
                      title="Back to Media panel"
                      aria-label="Close Adjust colors panel"
                      className="h-6 w-6 rounded-[4px] flex items-center justify-center text-[#6b7280] dark:text-[#a1a1aa] hover:bg-[#f4f4f5] dark:hover:bg-[#1c1c21] hover:text-[#111827] dark:hover:text-white transition-colors"
                    >
                      <PanelRightClose className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {targetClip ? (
                    <>
                      <div className="space-y-4">
                        {/* Exposure */}
                        <div className="space-y-2">
                          <div className="flex justify-between text-xs font-medium text-[#111827] dark:text-[#f4f4f5]">
                            <span>Exposure</span>
                            <span className="font-mono text-[11px] text-[#a855f7]">
                              {targetClip.brightness - 100 > 0
                                ? `+${targetClip.brightness - 100}`
                                : targetClip.brightness - 100}
                            </span>
                          </div>
                          <input
                            type="range"
                            aria-label="Exposure"
                            min={30}
                            max={170}
                            step={1}
                            value={targetClip.brightness}
                            onChange={(e) => {
                              if (!selectedClipId) setSelectedClipId(targetClip.id);
                              updateClip(targetClip.id, { brightness: Number(e.target.value) });
                            }}
                            className={rangeThumbClass}
                            style={{
                              background:
                                "linear-gradient(90deg, #3f3f46 0%, #71717a 45%, #ffffff 100%)",
                            }}
                          />
                        </div>

                        {/* Contrast */}
                        <div className="space-y-2">
                          <div className="flex justify-between text-xs font-medium text-[#111827] dark:text-[#f4f4f5]">
                            <span>Contrast</span>
                            <span className="font-mono text-[11px] text-[#a855f7]">
                              {targetClip.contrast - 100 > 0
                                ? `+${targetClip.contrast - 100}`
                                : targetClip.contrast - 100}
                            </span>
                          </div>
                          <input
                            type="range"
                            aria-label="Contrast"
                            min={30}
                            max={170}
                            step={1}
                            value={targetClip.contrast}
                            onChange={(e) => {
                              if (!selectedClipId) setSelectedClipId(targetClip.id);
                              updateClip(targetClip.id, { contrast: Number(e.target.value) });
                            }}
                            className={rangeThumbClass}
                            style={{
                              background:
                                "linear-gradient(90deg, #3f3f46 0%, #71717a 45%, #ffffff 100%)",
                            }}
                          />
                        </div>

                        {/* Saturation */}
                        <div className="space-y-2">
                          <div className="flex justify-between text-xs font-medium text-[#111827] dark:text-[#f4f4f5]">
                            <span>Saturation</span>
                            <span className="font-mono text-[11px] text-[#a855f7]">
                              {targetClip.saturation - 100 > 0
                                ? `+${targetClip.saturation - 100}`
                                : targetClip.saturation - 100}
                            </span>
                          </div>
                          <input
                            type="range"
                            aria-label="Saturation"
                            min={0}
                            max={200}
                            step={1}
                            value={targetClip.saturation}
                            onChange={(e) => {
                              if (!selectedClipId) setSelectedClipId(targetClip.id);
                              updateClip(targetClip.id, { saturation: Number(e.target.value) });
                            }}
                            className={rangeThumbClass}
                            style={{
                              background:
                                "linear-gradient(90deg, #3f3f46 0%, #71717a 48%, #4ade80 100%)",
                            }}
                          />
                        </div>

                        {/* Temperature */}
                        <div className="space-y-2">
                          <div className="flex justify-between text-xs font-medium text-[#111827] dark:text-[#f4f4f5]">
                            <span>Temperature</span>
                            <span className="font-mono text-[11px] text-[#a855f7]">
                              {(targetClip.temperature ?? 0) > 0
                                ? `+${targetClip.temperature}`
                                : (targetClip.temperature ?? 0)}
                            </span>
                          </div>
                          <input
                            type="range"
                            aria-label="Temperature"
                            min={-100}
                            max={100}
                            step={1}
                            value={targetClip.temperature ?? 0}
                            onChange={(e) => {
                              if (!selectedClipId) setSelectedClipId(targetClip.id);
                              updateClip(targetClip.id, { temperature: Number(e.target.value) });
                            }}
                            className={rangeThumbClass}
                            style={{
                              background:
                                "linear-gradient(90deg, #3b82f6 0%, #93c5fd 40%, #d4d4d8 50%, #fdba74 62%, #f97316 100%)",
                            }}
                          />
                        </div>

                        {/* Transparency */}
                        <div className="space-y-2">
                          <div className="flex justify-between text-xs font-medium text-[#111827] dark:text-[#f4f4f5]">
                            <span>Transparency</span>
                            <span className="font-mono text-[11px] text-[#a855f7]">
                              {targetClip.transparency ?? 0}%
                            </span>
                          </div>
                          <input
                            type="range"
                            aria-label="Transparency"
                            min={0}
                            max={100}
                            step={1}
                            value={targetClip.transparency ?? 0}
                            onChange={(e) => {
                              if (!selectedClipId) setSelectedClipId(targetClip.id);
                              updateClip(targetClip.id, { transparency: Number(e.target.value) });
                            }}
                            className={rangeThumbClass}
                            style={{
                              background: `linear-gradient(90deg, #8b5cf6 0%, #8b5cf6 ${
                                targetClip.transparency ?? 0
                              }%, #3f3f46 ${targetClip.transparency ?? 0}%, #3f3f46 100%)`,
                            }}
                          />
                        </div>

                        {/* Blend mode custom popover menu */}
                        <div ref={blendDropdownRef} className="relative space-y-1.5 pt-1">
                          <span className="block text-xs font-medium text-[#111827] dark:text-[#f4f4f5]">
                            Blend mode
                          </span>

                          {blendMenuOpen && (
                            <div
                              role="listbox"
                              aria-label="Blend mode options"
                              className="absolute bottom-9 left-0 right-0 z-30 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#1c1c21] p-1.5 shadow-xl space-y-0.5"
                            >
                              {blendModes.map((bm) => {
                                const isSelected = activeBlendMode === bm.value;
                                return (
                                  <button
                                    key={bm.value}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => {
                                      if (!selectedClipId) setSelectedClipId(targetClip.id);
                                      updateClip(targetClip.id, { blendMode: bm.value });
                                      setBlendMenuOpen(false);
                                    }}
                                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-xs text-left transition-colors ${
                                      isSelected
                                        ? "border border-[#111827]/70 dark:border-white/75 bg-[#f4f4f5] dark:bg-[#27272e] text-[#111827] dark:text-white font-medium"
                                        : "border border-transparent text-[#374151] dark:text-[#e4e4e7] hover:bg-[#f4f4f5] dark:hover:bg-[#27272a]"
                                    }`}
                                  >
                                    <span className="w-4 flex items-center justify-center shrink-0">
                                      {isSelected && <Check className="h-3.5 w-3.5" />}
                                    </span>
                                    <span>{bm.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <button
                            type="button"
                            aria-haspopup="listbox"
                            aria-expanded={blendMenuOpen}
                            onClick={() => setBlendMenuOpen((prev) => !prev)}
                            className="w-full h-9 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] px-3 text-xs text-[#111827] dark:text-[#f4f4f5] flex items-center justify-between hover:border-[#8b5cf6] transition-colors"
                          >
                            <span>{activeBlendLabel}</span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 text-[#6b7280] dark:text-[#a1a1aa] transition-transform ${
                                blendMenuOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full h-9 text-xs font-medium border-[#e5e7eb] dark:border-[#27272a]"
                        onClick={() => {
                          setBlendMenuOpen(false);
                          updateClip(targetClip.id, {
                            brightness: 100,
                            contrast: 100,
                            saturation: 100,
                            temperature: 0,
                            transparency: 0,
                            blendMode: "source-over",
                          });
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Reset
                      </Button>
                    </>
                  ) : (
                    <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                      Select or upload a clip on the timeline to adjust colors.
                    </p>
                  )}
                </div>
              );
            })()}

            {activeTab === "audio" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
                  Audio &amp; Background Music
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => audioInputRef.current?.click()}
                  className="w-full h-8 text-xs"
                >
                  <Music className="h-3.5 w-3.5 mr-1.5" />
                  Upload Music / Voiceover (MP3/WAV)
                </Button>

                {selectedAudio && (
                  <div className="space-y-2 pt-2 border-t border-[#e5e7eb] dark:border-[#27272a]">
                    <div className="text-[11px] font-medium truncate">{selectedAudio.name}</div>
                    <div className="flex justify-between text-[11px] text-[#6b7280]">
                      <span>Track Volume</span>
                      <span className="font-mono text-[#10b981]">{selectedAudio.volume}%</span>
                    </div>
                    <Slider
                      value={[selectedAudio.muted ? 0 : selectedAudio.volume]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={([v]) =>
                        updateAudio(selectedAudio.id, { volume: v, muted: v === 0 })
                      }
                    />
                  </div>
                )}

                {selectedClip && selectedClip.kind === "video" && (
                  <div className="space-y-2 pt-2 border-t border-[#e5e7eb] dark:border-[#27272a]">
                    <div className="text-[11px] font-medium truncate">
                      Clip Audio: {selectedClip.name}
                    </div>
                    <div className="flex justify-between text-[11px] text-[#6b7280]">
                      <span>Clip Volume</span>
                      <span className="font-mono text-[#a855f7]">{selectedClip.volume}%</span>
                    </div>
                    <Slider
                      value={[selectedClip.muted ? 0 : selectedClip.volume]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={([v]) =>
                        updateClip(selectedClip.id, { volume: v, muted: v === 0 })
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {activeTab === "speed" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
                  Clip Speed &amp; Duration
                </div>
                {selectedClip ? (
                  <>
                    <div className="flex justify-between text-[11px] text-[#6b7280]">
                      <span>Playback Speed</span>
                      <span className="font-mono text-[#a855f7]">{selectedClip.speed.toFixed(2)}x</span>
                    </div>
                    <Slider
                      value={[selectedClip.speed * 100]}
                      min={25}
                      max={300}
                      step={5}
                      onValueChange={([v]) => updateClip(selectedClip.id, { speed: v / 100 })}
                    />
                    <div className="grid grid-cols-4 gap-1">
                      {[0.5, 1, 1.5, 2].map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          onClick={() => updateClip(selectedClip.id, { speed: sp })}
                          className={`py-1 rounded border text-[10px] font-mono ${
                            selectedClip.speed === sp
                              ? "border-[#a855f7] bg-[#a855f7]/15 text-[#a855f7]"
                              : "border-[#27272a] text-[#6b7280]"
                          }`}
                        >
                          {sp}x
                        </button>
                      ))}
                    </div>
                    {selectedClip.kind === "image" && (
                      <div className="space-y-1 pt-2 border-t border-[#e5e7eb] dark:border-[#27272a]">
                        <div className="flex justify-between text-[11px] text-[#6b7280]">
                          <span>Photo Slide Duration</span>
                          <span className="font-mono">{selectedClip.duration.toFixed(1)}s</span>
                        </div>
                        <Slider
                          value={[selectedClip.duration * 10]}
                          min={10}
                          max={150}
                          step={5}
                          onValueChange={([v]) => updateClip(selectedClip.id, { duration: v / 10 })}
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-[11px] text-[#6b7280]">Select a clip on the timeline to change its speed.</p>
                )}
              </div>
            )}

            {activeTab === "aspect" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
                  Canvas Size &amp; Backdrop
                </div>
                <div className="space-y-1.5">
                  {ASPECT_PRESETS.map((ap) => (
                    <button
                      key={ap.id}
                      type="button"
                      onClick={() => setAspectRatio(ap.id)}
                      className={`w-full p-2 rounded-[6px] border text-left text-xs flex items-center justify-between ${
                        aspectRatio === ap.id
                          ? "border-[#a855f7] bg-[#a855f7]/15 text-[#a855f7] font-semibold"
                          : "border-[#e5e7eb] dark:border-[#27272a]"
                      }`}
                    >
                      <span>{ap.label}</span>
                      <span className="font-mono text-[10px] opacity-80">
                        {ap.w}x{ap.h}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="space-y-1 pt-1">
                  <div className="text-[11px] text-[#6b7280]">Canvas Background</div>
                  <div className="flex items-center gap-1.5">
                    {["#09090b", "#18181b", "#ffffff", "#1e1b4b", "#450a0a"].map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        onClick={() => setBackdropColor(bg)}
                        className={`h-6 w-6 rounded border ${
                          backdropColor === bg ? "ring-2 ring-[#a855f7]" : "border-[#3f3f46]"
                        }`}
                        style={{ backgroundColor: bg }}
                      />
                    ))}
                    <input
                      type="color"
                      value={backdropColor}
                      onChange={(e) => setBackdropColor(e.target.value)}
                      className="h-6 w-8 rounded border border-[#27272a] bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Far-Right Clipchamp Icon Rail */}
          <div className="w-14 shrink-0 border-l border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#0e0e12] py-2 flex flex-col items-center gap-1">
            {!drawerOpen && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                title="Expand panel"
                aria-label="Expand panel"
                className="w-10 h-8 mb-1 rounded-[6px] border border-[#27272a] bg-[#18181c] text-[#a1a1aa] hover:text-white flex items-center justify-center"
              >
                <PanelRightOpen className="h-3.5 w-3.5" />
              </button>
            )}
            {(
              [
                { id: "media", label: "Media", Icon: Video },
                { id: "text", label: "Text", Icon: Type },
                { id: "filters", label: "Filters", Icon: Palette },
                { id: "effects", label: "Effects", Icon: Sparkles },
                { id: "colors", label: "Adjust", Icon: Sliders },
                { id: "audio", label: "Audio", Icon: Volume2 },
                { id: "speed", label: "Speed", Icon: Gauge },
                { id: "aspect", label: "Size", Icon: Maximize },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  setDrawerOpen(true);
                  if (id === "text" && !selectedTextId) setTextPanelView("presets");
                }}
                className={`w-12 py-1.5 rounded-[6px] flex flex-col items-center gap-0.5 text-[9px] font-medium transition-colors ${
                  activeTab === id
                    ? "bg-[#a855f7]/15 text-[#a855f7]"
                    : "text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#111827] dark:hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {/* Export Status / Ready Banner */}
      {(isExporting || exportedVideo) && (
        <Card className="p-3 border-[#a855f7]/30 bg-[#a855f7]/5 flex flex-wrap items-center justify-between gap-3">
          {isExporting ? (
            <div className="flex-1 min-w-[220px] space-y-1.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-[#a855f7] font-semibold">{exportStage}</span>
                <span>{exportProgress}%</span>
              </div>
              <div className="w-full h-1.5 bg-[#27272a] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#a855f7] transition-all"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>
            </div>
          ) : (
            exportedVideo && (
              <>
                <div className="flex items-center gap-2 text-xs">
                  <CheckCircle2 className="h-4 w-4 text-[#10b981]" />
                  <span className="font-semibold">
                    {exportedVideo.fileName} ready!
                  </span>
                </div>
                <Button
                  size="sm"
                  onClick={() => triggerVideoDownload(exportedVideo.url, exportedVideo.fileName)}
                  className="h-8 px-3 text-xs bg-[#10b981] hover:bg-[#059669] text-white"
                >
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Download Video
                </Button>
              </>
            )
          )}
        </Card>
      )}

      {/* ========================================================================= */}
      {/* CLIPCHAMP-STYLE MULTI-TRACK TIMELINE DOCK */}
      {/* ========================================================================= */}
      <Card className="border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] p-3 space-y-2.5">
        {/* Timeline Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#e5e7eb] dark:border-[#27272a]">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSplitAtPlayhead}
              disabled={totalDuration === 0}
              className="h-7 px-2.5 text-xs border-[#a855f7]/40 text-[#a855f7] hover:bg-[#a855f7]/10"
              title="Split clip or text right at the white playhead line"
            >
              <Scissors className="h-3.5 w-3.5 mr-1" />
              Split
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => handleAddTextOverlay()}
              className="h-7 px-2.5 text-xs"
            >
              <Type className="h-3.5 w-3.5 mr-1" />
              + Text
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => mediaInputRef.current?.click()}
              className="h-7 px-2.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              + Media
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => audioInputRef.current?.click()}
              className="h-7 px-2.5 text-xs"
            >
              <Music className="h-3.5 w-3.5 mr-1" />
              + Audio
            </Button>

            {selectedClip && clips.length > 1 && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => moveClipOrder(selectedClip.id, -1)}
                  className="h-7 w-7 p-0"
                  title="Move clip left"
                >
                  <ArrowLeft className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => moveClipOrder(selectedClip.id, 1)}
                  className="h-7 w-7 p-0"
                  title="Move clip right"
                >
                  <ArrowRight className="h-3 w-3" />
                </Button>
              </>
            )}

            {(selectedClipId || selectedTextId || selectedAudioId) && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleDuplicateSelected}
                  className="h-7 w-7 p-0"
                  title="Duplicate selected"
                >
                  <Copy className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleDeleteSelected}
                  className="h-7 px-2 text-xs text-[#fb6b6a] hover:border-[#fb6b6a]"
                >
                  <Trash2 className="h-3 w-3 mr-1" />
                  Delete
                </Button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setTimelineZoom((z) => Math.max(20, z - 12))}
              className="h-7 w-7 p-0"
              title="Zoom out timeline"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setTimelineZoom((z) => Math.min(140, z + 12))}
              className="h-7 w-7 p-0"
              title="Zoom in timeline"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setTimelineZoom(totalDuration > 0 ? Math.max(24, Math.min(90, Math.round(680 / totalDuration))) : 56)}
              className="h-7 px-2 text-[10px] font-mono"
            >
              Fit
            </Button>
          </div>
        </div>

        {/* Scrollable Multi-Track Canvas Area */}
        <div
          ref={timelineContainerRef}
          className="overflow-x-auto rounded-[6px] border border-[#27272a] bg-[#0b0b0f] select-none"
          onPointerMove={(e) => {
            if (isScrubbingTimelineRef.current) scrubFromClientX(e.clientX);
          }}
          onPointerUp={() => {
            isScrubbingTimelineRef.current = false;
          }}
        >
          <div className="relative" style={{ width: `${timelineTrackWidth + 96}px` }}>
            {/* Time Ruler */}
            <div
              className="h-7 flex items-end border-b border-[#27272a] bg-[#14141b] cursor-pointer"
              onPointerDown={(e) => {
                isScrubbingTimelineRef.current = true;
                scrubFromClientX(e.clientX);
              }}
            >
              <div className="w-24 shrink-0 px-2 pb-1 text-[10px] font-mono text-[#71717a] border-r border-[#27272a]">
                TIMELINE
              </div>
              <div className="relative flex-1 h-full">
                {Array.from({ length: Math.ceil(totalDuration + 4) + 1 }).map((_, sec) => {
                  if (sec % 2 !== 0 && timelineZoom < 45) return null;
                  return (
                    <div
                      key={sec}
                      style={{ left: `${sec * timelineZoom}px` }}
                      className="absolute bottom-0 text-[9px] font-mono text-[#a1a1aa] pl-1 border-l border-[#27272a] h-3 leading-none"
                    >
                      {formatTime(sec)}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* White Scrubber Playhead Overlay */}
            <div
              style={{ left: `${96 + currentTime * timelineZoom}px` }}
              className="absolute top-0 bottom-0 w-0.5 bg-white z-20 pointer-events-none"
            >
              <div className="w-2.5 h-2.5 -ml-[4px] rounded-full bg-white shadow" />
            </div>

            {/* Track 1: T + Add Text Track (supports drag-and-drop presets!) */}
            <div
              className="flex items-center min-h-[42px] border-b border-[#27272a]/70 bg-[#101016]"
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("application/x-edito-text-preset")) {
                  e.preventDefault();
                }
              }}
              onDrop={(e) => {
                const presetId = e.dataTransfer.getData("application/x-edito-text-preset");
                if (!presetId) return;
                e.preventDefault();
                const el = timelineContainerRef.current;
                if (!el) {
                  handleAddTextPreset(presetId, currentTime);
                  return;
                }
                const rect = el.getBoundingClientRect();
                const xPx = Math.max(0, e.clientX - rect.left + el.scrollLeft - 96);
                const dropSec = Math.max(0, Math.round((xPx / timelineZoom) * 10) / 10);
                handleAddTextPreset(presetId, dropSec);
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveTab("text");
                  setDrawerOpen(true);
                  setTextPanelView("presets");
                }}
                className="w-24 shrink-0 px-2 h-full flex items-center gap-1 text-[11px] font-medium text-[#a1a1aa] hover:text-white border-r border-[#27272a]"
              >
                <Type className="h-3 w-3 text-[#a855f7]" />
                <span>+ Text</span>
              </button>
              <div className="relative flex-1 h-9">
                {texts.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("text");
                      setDrawerOpen(true);
                      setTextPanelView("presets");
                    }}
                    className="m-1 px-3 h-7 rounded-[4px] border border-dashed border-[#27272a] text-[10px] text-[#71717a] hover:border-[#a855f7] hover:text-[#a855f7]"
                  >
                    T + Click or drop a text preset here
                  </button>
                ) : (
                  texts.map((t) => {
                    const leftPx = t.startTime * timelineZoom;
                    const widthPx = Math.max(44, (t.endTime - t.startTime) * timelineZoom);
                    return (
                      <div
                        key={t.id}
                        onClick={() => {
                          setSelectedTextId(t.id);
                          setSelectedClipId(null);
                          setSelectedAudioId(null);
                          setActiveTab("text");
                          setDrawerOpen(true);
                          setTextPanelView("inspector");
                        }}
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                        className={`absolute top-1 h-7 rounded-[4px] px-2 flex items-center text-[10px] font-medium truncate cursor-pointer border ${
                          selectedTextId === t.id
                            ? "bg-[#a855f7]/35 border-[#a855f7] text-white"
                            : "bg-[#a855f7]/20 border-[#a855f7]/40 text-[#e9d5ff]"
                        }`}
                      >
                        T {t.content}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Track 2: Main Video & Media Strip Track */}
            <div className="flex items-center min-h-[60px] border-b border-[#27272a]/70 bg-[#0d0d12]">
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="w-24 shrink-0 px-2 h-full flex items-center gap-1 text-[11px] font-medium text-[#a1a1aa] hover:text-white border-r border-[#27272a]"
              >
                <Film className="h-3 w-3 text-[#fb6b6a]" />
                <span>Video</span>
              </button>
              <div className="relative flex-1 h-14">
                {clips.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => mediaInputRef.current?.click()}
                    className="m-2 px-4 h-10 rounded-[6px] border border-dashed border-[#27272a] text-xs text-[#71717a] hover:border-[#a855f7] hover:text-white"
                  >
                    + Upload or drop video / image clips onto timeline
                  </button>
                ) : (
                  clips.map((c) => {
                    const leftPx = c.timelineStart * timelineZoom;
                    const widthPx = Math.max(48, c.duration * timelineZoom);
                    const isSel = selectedClipId === c.id || selectedClipIds.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        onClick={(ev) => {
                          if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
                            setSelectedClipIds((prev) =>
                              prev.includes(c.id)
                                ? prev.filter((id) => id !== c.id)
                                : [...prev, c.id]
                            );
                          } else {
                            setSelectedClipIds([c.id]);
                            if (currentTime < c.timelineStart || currentTime > c.timelineStart + c.duration) {
                              setCurrentTime(Math.round((c.timelineStart + 0.05) * 20) / 20);
                            }
                          }
                          setSelectedClipId(c.id);
                          setSelectedTextId(null);
                          setSelectedAudioId(null);
                        }}
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                        className={`absolute top-1 h-12 rounded-[6px] overflow-hidden cursor-pointer border-2 transition-colors flex ${
                          isSel
                            ? "border-[#a855f7] ring-1 ring-[#a855f7]/50"
                            : "border-[#3f3f46] hover:border-[#a855f7]/70"
                        }`}
                      >
                        {/* Filmstrip Frames */}
                        <div className="absolute inset-0 flex opacity-85">
                          {(c.thumbnails.length > 0 ? c.thumbnails : [""]).map((th, i) =>
                            th ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={i}
                                src={th}
                                alt=""
                                className="h-full flex-1 object-cover pointer-events-none"
                              />
                            ) : (
                              <div key={i} className="h-full flex-1 bg-[#18181c]" />
                            )
                          )}
                        </div>
                        {/* Clip Overlay Labels */}
                        <div className="relative z-10 w-full px-1.5 py-0.5 flex flex-col justify-between bg-gradient-to-t from-black/75 via-transparent to-black/60 text-white">
                          <div className="flex items-center justify-between gap-1 text-[9px] font-mono">
                            <span className="truncate font-semibold">{c.name}</span>
                            <span className="shrink-0">{c.duration.toFixed(1)}s</span>
                          </div>
                          <div className="flex items-center gap-1 text-[8px] font-mono">
                            {c.effect !== "none" && (
                              <span className="px-1 rounded bg-[#a855f7]/80 text-white">
                                {c.effect}
                              </span>
                            )}
                            {c.speed !== 1 && (
                              <span className="px-1 rounded bg-sky-500/80 text-white">
                                {c.speed}x
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Track 3: Audio / Music Track */}
            <div className="flex items-center min-h-[42px] bg-[#101016]">
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                className="w-24 shrink-0 px-2 h-full flex items-center gap-1 text-[11px] font-medium text-[#a1a1aa] hover:text-white border-r border-[#27272a]"
              >
                <Music className="h-3 w-3 text-[#10b981]" />
                <span>+ Audio</span>
              </button>
              <div className="relative flex-1 h-9">
                {audios.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="m-1 px-3 h-7 rounded-[4px] border border-dashed border-[#27272a] text-[10px] text-[#71717a] hover:border-[#10b981] hover:text-[#10b981]"
                  >
                    ♪ + Add background music or audio
                  </button>
                ) : (
                  audios.map((a) => {
                    const leftPx = a.timelineStart * timelineZoom;
                    const widthPx = Math.max(48, a.duration * timelineZoom);
                    return (
                      <div
                        key={a.id}
                        onClick={() => {
                          setSelectedAudioId(a.id);
                          setSelectedClipId(null);
                          setSelectedTextId(null);
                          setActiveTab("audio");
                        }}
                        style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                        className={`absolute top-1 h-7 rounded-[4px] px-2 flex items-center text-[10px] font-medium truncate cursor-pointer border ${
                          selectedAudioId === a.id
                            ? "bg-[#10b981]/35 border-[#10b981] text-white"
                            : "bg-[#10b981]/20 border-[#10b981]/40 text-[#a7f3d0]"
                        }`}
                      >
                        ♪ {a.name} ({a.duration.toFixed(1)}s)
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
