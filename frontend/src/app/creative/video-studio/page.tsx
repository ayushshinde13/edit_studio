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
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Loader2,
  SkipBack,
  Palette,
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
import {
  ExportFpsOption,
  VIDEO_SPEED_PRESETS,
  resolveExportFpsExact,
  seekVideoFrameExact,
  renderTimelineOfflineAudioWav,
  exportCanvasDeterministicWithWebCodecs,
  TimelineAudioTrackSegment,
} from "@/lib/video/webcodecsExporter";
import { analytics } from "@/lib/analytics/tracker";
import {
  scheduleToolWorkspaceSave,
  flushToolWorkspaceSave,
  loadToolWorkspace,
} from "@/lib/storage/indexeddb";
import { TextPresetPanel } from "@/components/video-studio/TextPresetPanel";
import { TextOverlayInspector } from "@/components/video-studio/TextOverlayInspector";
import { FiltersPanel } from "@/components/video-studio/FiltersPanel";
import { EffectsPanel } from "@/components/video-studio/EffectsPanel";
import {
  AdjustColorsPanel,
  ClipColorValues,
} from "@/components/video-studio/AdjustColorsPanel";
import {
  BlendModeId,
  renderWebGLBlendCanvas,
  renderWebGLColorAdjustCanvas,
} from "@/lib/video/webglColorBlendEngine";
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
  exposure: number; // -100..100 (0 neutral)
  contrast: number; // -100..100 (0 neutral)
  saturation: number; // -100..100 (0 neutral)
  temperature: number; // -100..100 (0 neutral)
  transparency: number; // 0..100 (0 opaque, 100 invisible)
  blendMode: BlendModeId; // "source-over" = Normal
  layer?: number; // 0 = Main track, 1, 2, ... stack upward above lower tracks
  scale: number; // 5..300 (%)
  rotation: number; // -180..180
  flipX: boolean;
  panX: number; // -0.5..0.5
  panY: number; // -0.5..0.5
  thumbnails: string[];
}

type TextTimelineOverlay = TextOverlayItem & { track?: number };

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
  track?: number;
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

function compactTrackNumbers<T>(
  items: T[],
  getTrack: (item: T) => number,
  setTrack: (item: T, nextTrack: number) => T
): T[] {
  const used = Array.from(new Set(items.map((it) => getTrack(it)))).sort((a, b) => a - b);
  if (used.length === 0) return items;
  const remap = new Map<number, number>();
  used.forEach((tr, idx) => remap.set(tr, idx));
  return items.map((it) => {
    const oldTr = getTrack(it);
    const nextTr = remap.get(oldTr) ?? 0;
    return oldTr === nextTr ? it : setTrack(it, nextTr);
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
  const [timelineZoom, setTimelineZoom] = React.useState(56); // px per second

  const [selectedClipId, setSelectedClipId] = React.useState<string | null>(null);
  const [selectedClipIds, setSelectedClipIds] = React.useState<string[]>([]);
  const [selectedTextId, setSelectedTextId] = React.useState<string | null>(null);
  const [selectedAudioId, setSelectedAudioId] = React.useState<string | null>(null);

  const [currentTime, setCurrentTime] = React.useState(0);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [previewMuted, setPreviewMuted] = React.useState(false);
  const [masterSpeed, setMasterSpeed] = React.useState(1.0);
  const [exportFps, setExportFps] = React.useState<ExportFpsOption>("original");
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
  const clipBoxBoundsRef = React.useRef<
    Map<string, { cx: number; cy: number; w: number; h: number; rotation: number }>
  >(new Map());
  const textDragStateRef = React.useRef<{
    id: string;
    mode: "drag" | "resize" | "rotate";
    startSize: number;
    startDist: number;
    startAngle: number;
    startRot: number;
  } | null>(null);
  const clipDragStateRef = React.useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    snapshotPushed: boolean;
  } | null>(null);
  const [draggingClipId, setDraggingClipId] = React.useState<string | null>(null);
  const timelineDragRef = React.useRef<{
    kind: "clip" | "text" | "audio";
    id: string;
    mode: "move" | "trim-left" | "trim-right";
    startClientX: number;
    startClientY: number;
    origStart: number;
    origDur: number;
    origSrcOffset: number;
    origSrcTotal: number;
    origSpeed: number;
    origTrack: number;
    minExistingTrack: number;
    maxExistingTrack: number;
    snapPoints: number[];
    zoom: number;
    isFixedMedia: boolean; // video or audio has finite source bounds; photo & text can extend freely
    snapshotPushed: boolean;
    shouldSeekToClipStart: boolean;
  } | null>(null);
  const [dragSessionId, setDragSessionId] = React.useState(0);
  const [lockedTrackWidth, setLockedTrackWidth] = React.useState<number | null>(null);
  const pushSnapshotRef = React.useRef<() => void>(() => {});
  const undoHandlerRef = React.useRef<() => void>(() => {});
  const redoHandlerRef = React.useRef<() => void>(() => {});
  const deleteHandlerRef = React.useRef<() => void>(() => {});
  const scrubFromClientXRef = React.useRef<(clientX: number) => void>(() => {});
  const togglePlayRef = React.useRef<() => void>(() => {});
  const [activeTimelineDrag, setActiveTimelineDrag] = React.useState<{
    kind: "clip" | "text" | "audio";
    id: string;
    mode: "move" | "trim-left" | "trim-right";
    targetTrack: number;
    isNewTrack: boolean;
    dropSide?: "above" | "below";
  } | null>(null);
  const [snapGuideTime, setSnapGuideTime] = React.useState<number | null>(null);
  const [hoveredTimelineItem, setHoveredTimelineItem] = React.useState<{
    kind: "clip" | "text" | "audio";
    id: string;
  } | null>(null);
  const [logoTick, setLogoTick] = React.useState(0);
  const isScrubbingTimelineRef = React.useRef(false);
  const timelineContainerRef = React.useRef<HTMLDivElement | null>(null);
  const idCounterRef = React.useRef(0);
  const stageClipBufferRef = React.useRef<HTMLCanvasElement | null>(null);
  const stageLowerBufferRef = React.useRef<HTMLCanvasElement | null>(null);
  const objectUrlsRef = React.useRef<string[]>([]);
  const assetFileMapRef = React.useRef<Map<string, File>>(new Map());
  const hasRestoredRef = React.useRef(false);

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

  const appendAssetToTimeline = (asset: MediaAsset, targetLayer = 0, insertAt?: number) => {
    pushSnapshot();
    idCounterRef.current += 1;
    if (asset.kind === "audio") {
      const start = audios
        .filter((a) => (a.track ?? 0) === 0)
        .reduce((m, a) => Math.max(m, a.timelineStart + a.duration), 0);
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
        track: 0,
      };
      setAudios((prev) => [...prev, newAudio]);
      setSelectedAudioId(newAudio.id);
      setSelectedClipId(null);
      setSelectedTextId(null);
      return;
    }

    const layerEnd =
      targetLayer === 0
        ? clips
            .filter((c) => (c.layer ?? 0) === 0)
            .reduce((m, c) => Math.max(m, c.timelineStart + c.duration), 0)
        : Math.max(0, insertAt ?? currentTime);

    const newClip: VideoTimelineClip = {
      id: `clip-${idCounterRef.current}`,
      assetId: asset.id,
      kind: asset.kind,
      name: asset.name,
      url: asset.url,
      timelineStart: Math.round(layerEnd * 100) / 100,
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
      exposure: 0,
      contrast: 0,
      saturation: 0,
      temperature: 0,
      transparency: 0,
      blendMode: "source-over",
      layer: targetLayer,
      scale: 100,
      rotation: 0,
      flipX: false,
      panX: 0,
      panY: 0,
      thumbnails: asset.thumbnails,
    };

    setClips((prev) => [...prev, newClip]);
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
          const assetId = `asset-${idCounterRef.current}`;
          assetFileMapRef.current.set(assetId, file);
          const asset: MediaAsset = {
            id: assetId,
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
          const assetId = `asset-${idCounterRef.current}`;
          assetFileMapRef.current.set(assetId, file);
          const asset: MediaAsset = {
            id: assetId,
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
          const assetId = `asset-${idCounterRef.current}`;
          assetFileMapRef.current.set(assetId, file);
          const asset: MediaAsset = {
            id: assetId,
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

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("video-studio", projectId).then(async (ws) => {
      if (cancelled) return;
      if (ws && ws.files.length > 0) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        const savedAssets = Array.isArray(st.assets) ? (st.assets as MediaAsset[]) : [];
        const savedClips = Array.isArray(st.clips) ? (st.clips as VideoTimelineClip[]) : [];
        const savedTexts = Array.isArray(st.texts) ? (st.texts as TextTimelineOverlay[]) : [];
        const savedAudios = Array.isArray(st.audios) ? (st.audios as AudioTimelineClip[]) : [];

        if (typeof st.aspectRatio === "string") setAspectRatio(st.aspectRatio as AspectRatioId);
        if (typeof st.backdropColor === "string") setBackdropColor(st.backdropColor);
        if (typeof st.idCounter === "number") idCounterRef.current = st.idCounter;

        const fileByAssetId = new Map<string, File>();
        ws.files.forEach((f, idx) => {
          const aid = f.id || savedAssets[idx]?.id || `asset-${idx + 1}`;
          fileByAssetId.set(aid, f.file);
        });

        const urlByAssetId = new Map<string, string>();
        const restoredAssets: MediaAsset[] = [];

        for (const sa of savedAssets) {
          const file = fileByAssetId.get(sa.id);
          if (!file) continue;
          const url = URL.createObjectURL(file);
          objectUrlsRef.current.push(url);
          assetFileMapRef.current.set(sa.id, file);
          urlByAssetId.set(sa.id, url);

          let thumbs = sa.thumbnails || [];
          if (sa.kind === "image") thumbs = [url];
          else if (sa.kind === "video" && thumbs.length === 0) {
            thumbs = await extractFilmstripThumbnails(url, sa.duration || 10, 8);
          }

          const asset: MediaAsset = { ...sa, url, thumbnails: thumbs };
          registerMediaElement(asset);
          restoredAssets.push(asset);
        }

        if (!cancelled && restoredAssets.length > 0) {
          setAssets(restoredAssets);
          const restoredClips = savedClips
            .map((c) => {
              const newUrl = urlByAssetId.get(c.assetId);
              if (!newUrl) return null;
              const assetThumb = restoredAssets.find((a) => a.id === c.assetId)?.thumbnails;
              return { ...c, url: newUrl, thumbnails: assetThumb || c.thumbnails };
            })
            .filter((c): c is VideoTimelineClip => Boolean(c));
          setClips(restoredClips);
          setTexts(savedTexts);
          setAudios(
            savedAudios
              .map((a) => {
                const newUrl = urlByAssetId.get(a.assetId);
                return newUrl ? { ...a, url: newUrl } : null;
              })
              .filter((a): a is AudioTimelineClip => Boolean(a))
          );
          if (restoredClips[0]) {
            setSelectedClipId(restoredClips[0].id);
            setSelectedClipIds([restoredClips[0].id]);
          }
        }
      }
      hasRestoredRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (!hasRestoredRef.current || assets.length === 0 || dragSessionId > 0) return;
    const filesToSave = assets
      .map((a) => {
        const file = assetFileMapRef.current.get(a.id);
        return file ? { id: a.id, file } : null;
      })
      .filter((x): x is { id: string; file: File } => Boolean(x));
    if (filesToSave.length === 0) return;

    const compactAssets = assets.map((a) => ({
      ...a,
      thumbnails: a.kind === "video" ? a.thumbnails.slice(0, 2) : [],
    }));
    const compactClips = clips.map((c) => ({
      ...c,
      thumbnails: [],
    }));
    scheduleToolWorkspaceSave(
      {
        toolId: "video-studio",
        toolName: "Video Studio",
        category: "video",
        type: "video",
        route: "/creative/video-studio",
        files: filesToSave,
        thumbnailDataUrl:
          assets.find((a) => a.thumbnails?.[0])?.thumbnails?.[0] || undefined,
        state: {
          assets: compactAssets,
          clips: compactClips,
          texts,
          audios,
          aspectRatio,
          backdropColor,
          idCounter: idCounterRef.current,
        },
      },
      300
    );
    return () => {
      flushToolWorkspaceSave("video-studio");
    };
  }, [assets, clips, texts, audios, aspectRatio, backdropColor, dragSessionId]);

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

      // 1. Active video/image layers at time `t`, sorted bottom-to-top (layer 0, then layer 1 overlay)
      if (!forExport) clipBoxBoundsRef.current.clear();

      const activeClips = clips
        .filter((c) => t >= c.timelineStart && t <= c.timelineStart + c.duration + 0.001)
        .sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0));

      for (const activeClip of activeClips) {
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

        if (!sourceEl) continue;
        const srcW =
          sourceEl instanceof HTMLVideoElement ? sourceEl.videoWidth : sourceEl.naturalWidth;
        const srcH =
          sourceEl instanceof HTMLVideoElement ? sourceEl.videoHeight : sourceEl.naturalHeight;
        if (srcW <= 0 || srcH <= 0) continue;

        const gradeW = Math.min(targetW, srcW);
        const gradeH = Math.min(targetH, srcH);

        // STEP 1: Color Adjustments WebGL Shader (source -> exposure, contrast, saturation, temperature)
        const hasColorAdj =
          (activeClip.exposure ?? 0) !== 0 ||
          (activeClip.contrast ?? 0) !== 0 ||
          (activeClip.saturation ?? 0) !== 0 ||
          (activeClip.temperature ?? 0) !== 0;

        const colorAdjustedSource: CanvasImageSource =
          (hasColorAdj
            ? renderWebGLColorAdjustCanvas(sourceEl, gradeW, gradeH, {
                exposure: activeClip.exposure ?? 0,
                contrast: activeClip.contrast ?? 0,
                saturation: activeClip.saturation ?? 0,
                temperature: activeClip.temperature ?? 0,
              })
            : null) || sourceEl;

        // STEP 2: Filter WebGL Shader
        const activeFilterPreset = VIDEO_FILTER_PRESET_MAP[activeClip.filter];
        const intensity01 = Math.max(
          0,
          Math.min(1, (activeClip.filterIntensity ?? 100) / 100)
        );
        const filteredSource: CanvasImageSource =
          (activeFilterPreset && activeFilterPreset.id !== "none" && intensity01 > 0.001
            ? renderWebGLFilteredCanvas(
                colorAdjustedSource,
                gradeW,
                gradeH,
                activeFilterPreset.id,
                activeFilterPreset.params,
                intensity01,
                localT
              )
            : null) || colorAdjustedSource;

        const fitRatio = Math.min(targetW / srcW, targetH / srcH);
        const drawW = srcW * fitRatio;
        const drawH = srcH * fitRatio;
        const userScale = activeClip.scale / 100;
        const centerX = targetW / 2 + activeClip.panX * targetW;
        const centerY = targetH / 2 + activeClip.panY * targetH;

        if (!forExport) {
          clipBoxBoundsRef.current.set(activeClip.id, {
            cx: centerX,
            cy: centerY,
            w: drawW * userScale,
            h: drawH * userScale,
            rotation: activeClip.rotation,
          });
        }

        const activeEffectMod =
          activeClip.effect !== "none" ? VIDEO_EFFECT_MAP[activeClip.effect] : undefined;
        const blendMode = activeClip.blendMode || "source-over";

        // Fast direct-draw path when no WebGL effect or non-normal blend is needed
        if (!activeEffectMod && blendMode === "source-over") {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(centerX, centerY);
          if (activeClip.rotation !== 0) {
            ctx.rotate((activeClip.rotation * Math.PI) / 180);
          }
          ctx.scale(activeClip.flipX ? -userScale : userScale, userScale);
          ctx.drawImage(filteredSource, -drawW / 2, -drawH / 2, drawW, drawH);
          ctx.restore();
        } else {
          // Frame the graded clip onto stage-sized transparent buffer with clip transforms
          if (!stageClipBufferRef.current) {
            stageClipBufferRef.current = document.createElement("canvas");
          }
          const clipBuf = stageClipBufferRef.current;
          if (clipBuf.width !== targetW || clipBuf.height !== targetH) {
            clipBuf.width = targetW;
            clipBuf.height = targetH;
          }
          const bctx = clipBuf.getContext("2d");
          if (!bctx) continue;

          bctx.clearRect(0, 0, targetW, targetH);
          bctx.save();
          bctx.translate(centerX, centerY);
          if (activeClip.rotation !== 0) {
            bctx.rotate((activeClip.rotation * Math.PI) / 180);
          }
          bctx.scale(activeClip.flipX ? -userScale : userScale, userScale);
          bctx.drawImage(filteredSource, -drawW / 2, -drawH / 2, drawW, drawH);
          bctx.restore();

          // STEP 3: Effects WebGL Shader
          const fxCanvas = activeEffectMod
            ? renderWebGLEffectCanvas(
                clipBuf,
                targetW,
                targetH,
                activeEffectMod,
                activeClip.effectSettings,
                localT,
                activeClip.duration,
                activeClip.effectSeed ?? 17
              )
            : null;
          const topLayerCanvas = fxCanvas || clipBuf;

          // STEP 4: Transparency & Blend Mode WebGL Shader with lower layers
          if (blendMode === "source-over") {
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(topLayerCanvas, 0, 0, targetW, targetH);
            ctx.restore();
          } else {
            if (!stageLowerBufferRef.current) {
              stageLowerBufferRef.current = document.createElement("canvas");
            }
            const lowerBuf = stageLowerBufferRef.current;
            if (lowerBuf.width !== targetW || lowerBuf.height !== targetH) {
              lowerBuf.width = targetW;
              lowerBuf.height = targetH;
            }
            const lctx = lowerBuf.getContext("2d");
            const blendedCanvas = lctx
              ? (lctx.clearRect(0, 0, targetW, targetH),
                lctx.drawImage(canvas, 0, 0, targetW, targetH),
                renderWebGLBlendCanvas(
                  lowerBuf,
                  topLayerCanvas,
                  targetW,
                  targetH,
                  alpha,
                  blendMode
                ))
              : null;

            if (blendedCanvas) {
              ctx.drawImage(blendedCanvas, 0, 0, targetW, targetH);
            } else {
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.globalCompositeOperation = blendMode;
              ctx.drawImage(topLayerCanvas, 0, 0, targetW, targetH);
              ctx.restore();
            }
          }
        }

        // Visual alignment guides while dragging/sliding clip on preview stage
        if (!forExport && draggingClipId === activeClip.id) {
          ctx.save();
          ctx.strokeStyle = "rgba(168, 85, 247, 0.85)";
          ctx.lineWidth = Math.max(1.5, targetW * 0.0025);
          ctx.setLineDash([6, 4]);
          ctx.translate(centerX, centerY);
          if (activeClip.rotation !== 0) {
            ctx.rotate((activeClip.rotation * Math.PI) / 180);
          }
          ctx.strokeRect(
            -(drawW * userScale) / 2,
            -(drawH * userScale) / 2,
            drawW * userScale,
            drawH * userScale
          );
          ctx.restore();

          if (Math.abs(activeClip.panX) < 0.002 || Math.abs(activeClip.panY) < 0.002) {
            ctx.save();
            ctx.strokeStyle = "rgba(251, 107, 106, 0.75)";
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            if (Math.abs(activeClip.panX) < 0.002) {
              ctx.beginPath();
              ctx.moveTo(targetW / 2, 0);
              ctx.lineTo(targetW / 2, targetH);
              ctx.stroke();
            }
            if (Math.abs(activeClip.panY) < 0.002) {
              ctx.beginPath();
              ctx.moveTo(0, targetH / 2);
              ctx.lineTo(targetW, targetH / 2);
              ctx.stroke();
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
    [currentAspectSpec, backdropColor, clips, texts, selectedTextId, draggingClipId]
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
      const activeClips = clips.filter(
        (c) => t >= c.timelineStart && t <= c.timelineStart + c.duration + 0.001
      );

      for (const [url, v] of videoElementsRef.current.entries()) {
        const activeClip = activeClips.find((c) => c.kind === "video" && c.url === url);
        if (activeClip) {
          const desiredSrcT = Math.min(
            activeClip.sourceTotalDuration - 0.03,
            activeClip.sourceOffset + Math.max(0, t - activeClip.timelineStart) * activeClip.speed
          );
          const wantMuted = previewMuted || activeClip.muted || activeClip.volume === 0;
          const wantVol = Math.max(0, Math.min(1, activeClip.volume / 100));
          const wantRate = Math.max(0.25, Math.min(4, activeClip.speed * masterSpeed));
          if (v.muted !== wantMuted) v.muted = wantMuted;
          if (Math.abs(v.volume - wantVol) > 0.01) v.volume = wantVol;
          if (Math.abs(v.playbackRate - wantRate) > 0.01) v.playbackRate = wantRate;
          if (!v.seeking && Math.abs(v.currentTime - desiredSrcT) > (playing ? 0.48 : 0.04)) {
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
          const wantMuted = previewMuted || match.muted || match.volume === 0;
          const wantVol = Math.max(0, Math.min(1, match.volume / 100));
          const wantRate = Math.max(0.25, Math.min(4, masterSpeed));
          if (aud.muted !== wantMuted) aud.muted = wantMuted;
          if (Math.abs(aud.volume - wantVol) > 0.01) aud.volume = wantVol;
          if (Math.abs(aud.playbackRate - wantRate) > 0.01) aud.playbackRate = wantRate;
          if (!aud.seeking && Math.abs(aud.currentTime - desiredSrcT) > (playing ? 0.48 : 0.06)) {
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
    [clips, audios, previewMuted, masterSpeed]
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

  // Redraw preview canvas whenever idle state or scrub position updates (skipped while rAF loop drives playback)
  React.useEffect(() => {
    if (isPlaying) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    syncMediaForTime(currentTime, false);
    drawTimelineFrameAt(canvas, currentTime, 0.5, false);
  }, [currentTime, isPlaying, syncMediaForTime, drawTimelineFrameAt, logoTick]);

  // Real-time 60fps playback animation loop (throttles React UI state updates to ~20Hz to prevent DOM stutter)
  React.useEffect(() => {
    if (!isPlaying) {
      pauseAllMediaElements();
      return;
    }
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSyncTs = lastTs;
    let localTime = currentTime;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      localTime += dt * masterSpeed;

      if (localTime >= totalDuration) {
        setCurrentTime(0);
        setIsPlaying(false);
        pauseAllMediaElements();
        return;
      }

      syncMediaForTime(localTime, true);
      if (canvasRef.current) {
        drawTimelineFrameAt(canvasRef.current, localTime, 0.5, false);
      }
      if (now - lastUiSyncTs >= 48) {
        lastUiSyncTs = now;
        setCurrentTime(localTime);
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
        timelineStart: Math.round(t * 100) / 100,
        duration: secondDur,
        sourceOffset: secondSrcOffset,
        effectSettings: clipToSplit.effectSettings ? { ...clipToSplit.effectSettings } : undefined,
      };

      setClips((prev) =>
        prev.flatMap((c) => (c.id === clipToSplit.id ? [first, second] : [c]))
      );
      setSelectedClipId(second.id);
      setSelectedClipIds([second.id]);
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
    } else if (selectedClipId || selectedClipIds.length > 0) {
      const removeSet = new Set(
        selectedClipIds.length > 0
          ? selectedClipIds
          : selectedClipId
            ? [selectedClipId]
            : []
      );
      if (removeSet.size === 0) return;
      pushSnapshot();
      setClips((prev) =>
        compactTrackNumbers(
          prev.filter((c) => !removeSet.has(c.id)),
          (c) => c.layer ?? 0,
          (c, tr) => ({ ...c, layer: tr })
        )
      );
      setSelectedClipId(null);
      setSelectedClipIds([]);
    }
  };

  const handleDeleteMediaAsset = (asset: MediaAsset) => {
    const usesClip = clips.some((c) => c.assetId === asset.id || c.url === asset.url);
    const usesAudio = audios.some((a) => a.assetId === asset.id || a.url === asset.url);
    if (usesClip || usesAudio) {
      pushSnapshot();
    }

    setAssets((prev) => prev.filter((a) => a.id !== asset.id));

    if (usesClip) {
      const removedClipIds = new Set(
        clips
          .filter((c) => c.assetId === asset.id || c.url === asset.url)
          .map((c) => c.id)
      );
      setClips((prev) =>
        compactTrackNumbers(
          prev.filter((c) => !removedClipIds.has(c.id)),
          (c) => c.layer ?? 0,
          (c, tr) => ({ ...c, layer: tr })
        )
      );
      if (selectedClipId && removedClipIds.has(selectedClipId)) {
        setSelectedClipId(null);
      }
      setSelectedClipIds((prev) => prev.filter((id) => !removedClipIds.has(id)));
    }

    if (usesAudio) {
      const removedAudioIds = new Set(
        audios
          .filter((a) => a.assetId === asset.id || a.url === asset.url)
          .map((a) => a.id)
      );
      setAudios((prev) => prev.filter((a) => !removedAudioIds.has(a.id)));
      if (selectedAudioId && removedAudioIds.has(selectedAudioId)) {
        setSelectedAudioId(null);
      }
    }

    assetFileMapRef.current.delete(asset.id);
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
        timelineStart: Math.round((src.timelineStart + src.duration) * 100) / 100,
        effectSettings: src.effectSettings ? { ...src.effectSettings } : undefined,
      };
      setClips((prev) => [...prev, copy]);
      setSelectedClipId(copy.id);
      setSelectedClipIds([copy.id]);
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
    } else if (selectedAudioId) {
      const src = audios.find((a) => a.id === selectedAudioId);
      if (!src) return;
      pushSnapshot();
      idCounterRef.current += 1;
      const copy: AudioTimelineClip = {
        ...src,
        id: `aud-${idCounterRef.current}`,
        timelineStart: Math.round((src.timelineStart + src.duration) * 100) / 100,
      };
      setAudios((prev) => [...prev, copy]);
      setSelectedAudioId(copy.id);
    }
  };

  const moveClipOrder = (clipId: string, dir: -1 | 1) => {
    const src = clips.find((c) => c.id === clipId);
    if (!src) return;
    const sameLayer = clips
      .filter((c) => (c.layer ?? 0) === (src.layer ?? 0))
      .sort((a, b) => a.timelineStart - b.timelineStart);
    const idx = sameLayer.findIndex((c) => c.id === clipId);
    const target = sameLayer[idx + dir];
    if (!target) {
      // Fall back to nudging clip 0.5s left/right along the timeline
      pushSnapshot();
      const nextStart = Math.max(0, Math.round((src.timelineStart + dir * 0.5) * 100) / 100);
      setClips((prev) => prev.map((c) => (c.id === src.id ? { ...c, timelineStart: nextStart } : c)));
      return;
    }
    pushSnapshot();
    const first = dir < 0 ? target : src;
    const second = dir < 0 ? src : target;
    const anchor = first.timelineStart;
    setClips((prev) =>
      prev.map((c) => {
        if (c.id === second.id) return { ...c, timelineStart: anchor };
        if (c.id === first.id) return { ...c, timelineStart: Math.round((anchor + second.duration) * 100) / 100 };
        return c;
      })
    );
  };

  const moveSelectedTrack = (delta: 1 | -1) => {
    if (selectedClipId) {
      const target = clips.find((c) => c.id === selectedClipId);
      if (!target) return;
      const nextLayer = (target.layer ?? 0) + delta;
      pushSnapshot();
      setClips((prev) =>
        compactTrackNumbers(
          prev.map((c) => (c.id === target.id ? { ...c, layer: nextLayer } : c)),
          (c) => c.layer ?? 0,
          (c, tr) => ({ ...c, layer: tr })
        )
      );
    } else if (selectedTextId) {
      const target = texts.find((t) => t.id === selectedTextId);
      if (!target) return;
      const nextTrack = (target.track ?? 0) + delta;
      pushSnapshot();
      setTexts((prev) =>
        compactTrackNumbers(
          prev.map((t) => (t.id === target.id ? { ...t, track: nextTrack } : t)),
          (t) => t.track ?? 0,
          (t, tr) => ({ ...t, track: tr })
        )
      );
    } else if (selectedAudioId) {
      const target = audios.find((a) => a.id === selectedAudioId);
      if (!target) return;
      const nextTrack = (target.track ?? 0) + delta;
      pushSnapshot();
      setAudios((prev) =>
        compactTrackNumbers(
          prev.map((a) => (a.id === target.id ? { ...a, track: nextTrack } : a)),
          (a) => a.track ?? 0,
          (a, tr) => ({ ...a, track: tr })
        )
      );
    }
  };

  const updateClip = (id: string, patch: Partial<VideoTimelineClip>) => {
    setClips((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        if (patch.speed !== undefined && c.kind === "video") {
          const baseContentSec = c.duration * c.speed;
          next.duration = Math.max(0.4, Math.round((baseContentSec / patch.speed) * 100) / 100);
        }
        return next;
      })
    );
  };

  // Persist project settings & non-destructive clip filters locally
  React.useEffect(() => {
    if (typeof window === "undefined" || dragSessionId > 0) return;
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
          exposure: c.exposure ?? 0,
          contrast: c.contrast ?? 0,
          saturation: c.saturation ?? 0,
          temperature: c.temperature ?? 0,
          transparency: c.transparency ?? 0,
          blendMode: c.blendMode ?? "source-over",
          layer: c.layer ?? 0,
        })),
        updatedAt: Date.now(),
      };
      window.localStorage.setItem("edito_video_studio_project", JSON.stringify(projectData));
    } catch {}
  }, [clips, aspectRatio, backdropColor, dragSessionId]);

  const updateText = (id: string, patch: Partial<TextTimelineOverlay>) => {
    setTexts((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const updateAudio = (id: string, patch: Partial<AudioTimelineClip>) => {
    setAudios((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  // Interactive text & clip dragging/sliding on preview canvas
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

    // Hit-test active visible video/photo clips (topmost layer first) to allow sliding Up/Down/Left/Right
    const activeClipsTopFirst = clips
      .filter((c) => currentTime >= c.timelineStart && currentTime <= c.timelineStart + c.duration + 0.001)
      .sort((a, b) => (b.layer ?? 0) - (a.layer ?? 0));

    let targetClipToDrag: VideoTimelineClip | undefined;
    for (const c of activeClipsTopFirst) {
      const box = clipBoxBoundsRef.current.get(c.id);
      if (!box) continue;
      const rad = (-box.rotation * Math.PI) / 180;
      const dx = cx - box.cx;
      const dy = cy - box.cy;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      if (Math.abs(lx) <= box.w / 2 + 12 && Math.abs(ly) <= box.h / 2 + 12) {
        targetClipToDrag = c;
        break;
      }
    }
    if (!targetClipToDrag && activeClipsTopFirst.length > 0) {
      targetClipToDrag = activeClipsTopFirst[0];
    }

    if (targetClipToDrag) {
      e.currentTarget.setPointerCapture(e.pointerId);
      clipDragStateRef.current = {
        id: targetClipToDrag.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: targetClipToDrag.panX ?? 0,
        startPanY: targetClipToDrag.panY ?? 0,
        snapshotPushed: false,
      };
      setDraggingClipId(targetClipToDrag.id);
      setSelectedClipId(targetClipToDrag.id);
      setSelectedClipIds([targetClipToDrag.id]);
      setSelectedTextId(null);
      setSelectedAudioId(null);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    const clipDrag = clipDragStateRef.current;
    if (clipDrag) {
      const movedPx = Math.hypot(e.clientX - clipDrag.startClientX, e.clientY - clipDrag.startClientY);
      if (movedPx < 2 && !clipDrag.snapshotPushed) return;
      if (!clipDrag.snapshotPushed) {
        pushSnapshot();
        clipDrag.snapshotPushed = true;
      }
      const dnx = (e.clientX - clipDrag.startClientX) / Math.max(1, rect.width);
      const dny = (e.clientY - clipDrag.startClientY) / Math.max(1, rect.height);
      let nextPanX = Math.max(-1, Math.min(1, clipDrag.startPanX + dnx));
      let nextPanY = Math.max(-1, Math.min(1, clipDrag.startPanY + dny));
      if (Math.abs(nextPanX) < 0.015) nextPanX = 0;
      if (Math.abs(nextPanY) < 0.015) nextPanY = 0;
      updateClip(clipDrag.id, {
        panX: Math.round(nextPanX * 1000) / 1000,
        panY: Math.round(nextPanY * 1000) / 1000,
      });
      return;
    }

    const drag = textDragStateRef.current;
    if (!drag) return;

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
    clipDragStateRef.current = null;
    setDraggingClipId(null);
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
    let exportCanvas: HTMLCanvasElement | null = null;
    const expVideos = new Map<string, HTMLVideoElement>();
    const expAudios = new Map<string, HTMLAudioElement>();
    const cleanupNodes: Array<() => void> = [];
    const origVideos = videoElementsRef.current;

    try {
      exportCanvas = document.createElement("canvas");
      exportCanvas.width = currentAspectSpec.w;
      exportCanvas.height = currentAspectSpec.h;

      // Preload export video clones cleanly before encoding so preview DOM stays pristine
      for (const c of clips) {
        if (c.kind === "video" && !expVideos.has(c.url)) {
          const ev = document.createElement("video");
          ev.src = c.url;
          ev.playsInline = true;
          ev.preload = "auto";
          ev.muted = true; // Mute during deterministic offline frame seeking for faster decode
          ev.crossOrigin = "anonymous";
          // Mount behind UI inside viewport so Chromium never deprioritizes GPU video frame decode
          ev.style.position = "fixed";
          ev.style.left = "0";
          ev.style.top = "0";
          ev.style.width = "2px";
          ev.style.height = "2px";
          ev.style.opacity = "0.001";
          ev.style.zIndex = "-1";
          ev.style.pointerEvents = "none";
          document.body.appendChild(ev);
          await new Promise<void>((res) => {
            if (ev.readyState >= 2) {
              res();
              return;
            }
            const tm = setTimeout(() => res(), 3000);
            ev.addEventListener("loadeddata", () => { clearTimeout(tm); res(); }, { once: true });
          });
          expVideos.set(c.url, ev);
        }
      }

      const firstExpVideo = expVideos.values().next().value ?? null;
      const resolvedFps = await resolveExportFpsExact(exportFps, firstExpVideo);
      const speedScale = Math.max(0.25, Math.min(4, masterSpeed || 1.0));
      const outputDuration = Math.max(0.1, totalDuration / speedScale);

      videoElementsRef.current = expVideos;

      // Primary deterministic path: WebCodecs H.264 frame-by-frame + OfflineAudioContext + FFmpeg +faststart
      setExportStage(`Rendering audio & preparing ${resolvedFps}fps HD export...`);
      const audioSegments: TimelineAudioTrackSegment[] = [
        ...clips
          .filter((c) => c.kind === "video")
          .map((c) => ({
            url: c.url,
            timelineStart: c.timelineStart,
            duration: c.duration,
            sourceOffset: c.sourceOffset,
            speed: c.speed,
            volume: c.volume,
            muted: c.muted,
            fadeIn: c.fadeIn,
            fadeOut: c.fadeOut,
          })),
        ...audios.map((a) => ({
          url: a.url,
          timelineStart: a.timelineStart,
          duration: a.duration,
          sourceOffset: a.sourceOffset,
          speed: 1.0,
          volume: a.volume,
          muted: a.muted,
          fadeIn: a.fadeIn,
          fadeOut: a.fadeOut,
        })),
      ];

      const wavAudioBlob = await renderTimelineOfflineAudioWav({
        segments: audioSegments,
        totalOutputDuration: outputDuration,
        masterSpeed: speedScale,
      });

      setExportStage(`Encoding smooth ${resolvedFps}fps HD video...`);
      const wcResult = await exportCanvasDeterministicWithWebCodecs({
        canvas: exportCanvas,
        outputDurationSec: outputDuration,
        fps: resolvedFps,
        bitrate: 8_000_000,
        wavAudioBlob,
        renderFrameAtOutputTime: async (outputT) => {
          const timelineT = Math.min(totalDuration - 0.001, outputT * speedScale);
          const activeExpClips = clips.filter(
            (c) => timelineT >= c.timelineStart && timelineT <= c.timelineStart + c.duration + 0.001
          );
          for (const c of activeExpClips) {
            if (c.kind === "video") {
              const ev = expVideos.get(c.url);
              if (ev) {
                const desiredSrcT = Math.min(
                  c.sourceTotalDuration - 0.005,
                  c.sourceOffset + Math.max(0, timelineT - c.timelineStart) * c.speed
                );
                await seekVideoFrameExact(ev, desiredSrcT);
              }
            }
          }
          if (exportCanvas) {
            drawTimelineFrameAt(exportCanvas, timelineT, 1, true);
          }
        },
        onProgress: (pct) => setExportProgress(pct),
      });

      let finalBlob: Blob;
      let finalExt: string;

      if (wcResult) {
        finalBlob = wcResult.blob;
        finalExt = wcResult.extension;
      } else {
        // Fallback path: real-time MediaRecorder at target FPS + FFmpeg MP4 finalize
        exportCanvas.style.position = "fixed";
        exportCanvas.style.left = "0";
        exportCanvas.style.top = "0";
        exportCanvas.style.width = "2px";
        exportCanvas.style.height = "2px";
        exportCanvas.style.opacity = "0.001";
        exportCanvas.style.zIndex = "-1";
        exportCanvas.style.pointerEvents = "none";
        document.body.appendChild(exportCanvas);

        const stream = exportCanvas.captureStream(resolvedFps);
        const canvasVideoTrack =
          (stream.getVideoTracks()[0] as MediaStreamTrack & {
            requestFrame?: () => void;
          }) ?? null;

        const hasAudioSources =
          clips.some((c) => c.kind === "video" && !c.muted && c.volume > 0) ||
          audios.some((a) => !a.muted && a.volume > 0);

        let audioDest: MediaStreamAudioDestinationNode | null = null;
        if (hasAudioSources) {
          exportAudioCtx = new AudioContext();
          if (exportAudioCtx.state === "suspended") {
            await exportAudioCtx.resume().catch(() => {});
          }
          audioDest = exportAudioCtx.createMediaStreamDestination();
          const masterAudioTrack = audioDest.stream.getAudioTracks()[0];
          if (masterAudioTrack) stream.addTrack(masterAudioTrack);
        }

        const mimeCandidates = hasAudioSources
          ? ["video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus", "video/webm"]
          : ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm"];
        const chosenMime =
          mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";

        for (const c of clips) {
          if (c.kind === "video") {
            const ev = expVideos.get(c.url);
            if (!ev) continue;
            if (c.timelineStart <= 0.05 && c.sourceOffset > 0.01) {
              await seekVideoFrameExact(ev, c.sourceOffset, 800);
            }
            if (exportAudioCtx && audioDest) {
              try {
                const node = exportAudioCtx.createMediaElementSource(ev);
                node.connect(audioDest);
                cleanupNodes.push(() => node.disconnect());
              } catch {}
            }
          }
        }
        for (const a of audios) {
          if (!expAudios.has(a.url)) {
            const ea = document.createElement("audio");
            ea.src = a.url;
            ea.preload = "auto";
            await new Promise<void>((res) => {
              if (ea.readyState >= 2) {
                res();
                return;
              }
              const tm = setTimeout(() => res(), 2000);
              ea.addEventListener("loadeddata", () => { clearTimeout(tm); res(); }, { once: true });
            });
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

        drawTimelineFrameAt(exportCanvas, 0, 1, true);
        if (typeof canvasVideoTrack?.requestFrame === "function") {
          try { canvasVideoTrack.requestFrame(); } catch {}
        }

        const recorder = new MediaRecorder(stream, {
          mimeType: chosenMime,
          videoBitsPerSecond: 6_000_000,
        });

        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };

        const recordingDone = new Promise<Blob>((resolve) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime }));
        });

        recorder.start(100);
        setExportStage(`Rendering ${resolvedFps}fps timeline & effects...`);

        const startWall = performance.now();
        let lastReportedPct = 4;
        let lastCaptureTs = 0;
        const frameIntervalMs = 1000 / Math.max(12, resolvedFps);
        await new Promise<void>((resolve) => {
          let finished = false;
          let rafId = 0;

          const step = () => {
            if (finished) return;
            const now = performance.now();
            const elapsed = ((now - startWall) / 1000) * speedScale;
            if (elapsed >= totalDuration) {
              finished = true;
              cancelAnimationFrame(rafId);
              for (const v of expVideos.values()) v.pause();
              for (const a of expAudios.values()) a.pause();
              resolve();
              return;
            }

            const activeExpClips = clips.filter(
              (c) => elapsed >= c.timelineStart && elapsed <= c.timelineStart + c.duration + 0.001
            );
            for (const [url, v] of expVideos.entries()) {
              const activeClip = activeExpClips.find((c) => c.kind === "video" && c.url === url);
              if (activeClip) {
                const desired = Math.min(
                  activeClip.sourceTotalDuration - 0.03,
                  activeClip.sourceOffset + (elapsed - activeClip.timelineStart) * activeClip.speed
                );
                v.muted = activeClip.muted || activeClip.volume === 0;
                v.volume = Math.max(0, Math.min(1, activeClip.volume / 100));
                v.playbackRate = Math.max(0.25, Math.min(4, activeClip.speed * speedScale));
                if (!v.seeking && Math.abs(v.currentTime - desired) > 0.12) {
                  v.currentTime = desired;
                }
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
                aud.playbackRate = speedScale;
                if (!aud.seeking && Math.abs(aud.currentTime - desired) > 0.12) {
                  aud.currentTime = desired;
                }
                if (aud.paused) void aud.play().catch(() => {});
              } else if (!aud.paused) {
                aud.pause();
              }
            }

            if (exportCanvas && (lastCaptureTs === 0 || now - lastCaptureTs >= frameIntervalMs * 0.8)) {
              lastCaptureTs = now;
              drawTimelineFrameAt(exportCanvas, elapsed, 1, true);
              if (typeof canvasVideoTrack?.requestFrame === "function") {
                try { canvasVideoTrack.requestFrame(); } catch {}
              }
            }

            const nextPct = Math.min(90, Math.max(4, Math.round((elapsed / totalDuration) * 90)));
            if (nextPct - lastReportedPct >= 2) {
              lastReportedPct = nextPct;
              setExportProgress(nextPct);
            }

            rafId = requestAnimationFrame(step);
          };
          rafId = requestAnimationFrame(step);
        });

        videoElementsRef.current = origVideos;
        recorder.stop();
        finalBlob = await recordingDone;
        finalExt = "webm";

        setExportStage(`Finalizing ${resolvedFps}fps MP4 container...`);
        setExportProgress(94);
        try {
          finalBlob = await Promise.race([
            fixWebmDuration(finalBlob, Math.round(outputDuration * 1000)),
            new Promise<Blob>((res) => setTimeout(() => res(finalBlob), 3500)),
          ]);
        } catch {}

        try {
          const mp4 = await convertBlobToMp4WithFFmpeg(
            finalBlob,
            "webm",
            (pct) => setExportProgress(pct),
            exportFps === "original" || exportFps === "auto" ? "original" : resolvedFps
          );
          if (mp4) {
            finalBlob = mp4.blob;
            finalExt = mp4.extension;
          }
        } catch {}
      }

      const outUrl = URL.createObjectURL(finalBlob);
      objectUrlsRef.current.push(outUrl);
      setExportedVideo({
        url: outUrl,
        fileName: `editshub_video_studio_${Date.now()}.${finalExt}`,
        sizeBytes: finalBlob.size,
      });
      setExportProgress(100);
      setExportStage("Export Ready!");
      analytics.track({ action: "tool_export", tool: "video-studio", category: "video" });
    } catch (err) {
      console.error("Video Studio export error:", err);
      setExportStage("Export failed — please retry.");
    } finally {
      videoElementsRef.current = origVideos;
      for (const v of expVideos.values()) {
        v.pause();
        v.src = "";
        if (v.parentNode) v.parentNode.removeChild(v);
      }
      for (const a of expAudios.values()) {
        a.pause();
        a.src = "";
      }
      if (exportCanvas && exportCanvas.parentNode) {
        exportCanvas.parentNode.removeChild(exportCanvas);
      }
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

  const activeSelectionRange = React.useMemo(() => {
    if (selectedClip) {
      return {
        start: selectedClip.timelineStart,
        duration: selectedClip.duration,
      };
    }
    if (selectedText) {
      return {
        start: selectedText.startTime,
        duration: Math.max(0.1, selectedText.endTime - selectedText.startTime),
      };
    }
    if (selectedAudio) {
      return {
        start: selectedAudio.timelineStart,
        duration: selectedAudio.duration,
      };
    }
    return null;
  }, [selectedClip, selectedText, selectedAudio]);

  const clipTrackLayers = React.useMemo(() => {
    const minLayer = clips.reduce((m, c) => Math.min(m, c.layer ?? 0), 0);
    const maxLayer = clips.reduce((m, c) => Math.max(m, c.layer ?? 0), 0);
    return Array.from({ length: maxLayer - minLayer + 1 }, (_, i) => maxLayer - i);
  }, [clips]);

  const textTrackIndices = React.useMemo(() => {
    const minTr = texts.reduce((m, t) => Math.min(m, t.track ?? 0), 0);
    const maxTr = texts.reduce((m, t) => Math.max(m, t.track ?? 0), 0);
    return Array.from({ length: maxTr - minTr + 1 }, (_, i) => maxTr - i);
  }, [texts]);

  const audioTrackIndices = React.useMemo(() => {
    const minTr = audios.reduce((m, a) => Math.min(m, a.track ?? 0), 0);
    const maxTr = audios.reduce((m, a) => Math.max(m, a.track ?? 0), 0);
    return Array.from({ length: maxTr - minTr + 1 }, (_, i) => minTr + i);
  }, [audios]);

  React.useEffect(() => {
    pushSnapshotRef.current = pushSnapshot;
    undoHandlerRef.current = handleUndo;
    redoHandlerRef.current = handleRedo;
    deleteHandlerRef.current = handleDeleteSelected;
    scrubFromClientXRef.current = scrubFromClientX;
    togglePlayRef.current = () => {
      if (totalDuration <= 0) return;
      if (currentTime >= totalDuration) setCurrentTime(0);
      setIsPlaying((p) => !p);
    };
  });

  // Global keyboard shortcuts: Delete/Backspace, Ctrl/Cmd+Z Undo, Ctrl/Cmd+Y or Ctrl+Shift+Z Redo, Space Play/Pause
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === "z" && !e.shiftKey) {
          e.preventDefault();
          undoHandlerRef.current();
          return;
        }
        if (k === "y" || (k === "z" && e.shiftKey)) {
          e.preventDefault();
          redoHandlerRef.current();
          return;
        }
      }

      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteHandlerRef.current();
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        togglePlayRef.current();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const baseTrackWidth = Math.max(680, Math.ceil((totalDuration + 4) * timelineZoom));

  const startTimelineDrag = React.useCallback(
    (
      e: React.PointerEvent,
      opts: {
        kind: "clip" | "text" | "audio";
        id: string;
        mode: "move" | "trim-left" | "trim-right";
        origStart: number;
        origDur: number;
        origSrcOffset: number;
        origSrcTotal: number;
        origSpeed: number;
        origTrack: number;
        isFixedMedia: boolean;
        shouldSeekToClipStart?: boolean;
      }
    ) => {
      e.preventDefault();
      e.stopPropagation();

      const snapPts = new Set<number>([0, Math.round(currentTime * 100) / 100]);
      for (const c of clips) {
        if (c.id !== opts.id) {
          snapPts.add(c.timelineStart);
          snapPts.add(c.timelineStart + c.duration);
        }
      }
      for (const t of texts) {
        if (t.id !== opts.id) {
          snapPts.add(t.startTime);
          snapPts.add(t.endTime);
        }
      }
      for (const a of audios) {
        if (a.id !== opts.id) {
          snapPts.add(a.timelineStart);
          snapPts.add(a.timelineStart + a.duration);
        }
      }

      const minExistingTrack =
        opts.kind === "clip"
          ? clips.reduce((m, c) => Math.min(m, c.layer ?? 0), 0)
          : opts.kind === "text"
            ? texts.reduce((m, t) => Math.min(m, t.track ?? 0), 0)
            : audios.reduce((m, a) => Math.min(m, a.track ?? 0), 0);

      const maxExistingTrack =
        opts.kind === "clip"
          ? clips.reduce((m, c) => Math.max(m, c.layer ?? 0), 0)
          : opts.kind === "text"
            ? texts.reduce((m, t) => Math.max(m, t.track ?? 0), 0)
            : audios.reduce((m, a) => Math.max(m, a.track ?? 0), 0);

      timelineDragRef.current = {
        ...opts,
        startClientX: e.clientX,
        startClientY: e.clientY,
        minExistingTrack,
        maxExistingTrack,
        snapPoints: Array.from(snapPts),
        zoom: timelineZoom,
        snapshotPushed: false,
        shouldSeekToClipStart: Boolean(opts.shouldSeekToClipStart),
      };
      setLockedTrackWidth(baseTrackWidth);
      setActiveTimelineDrag({
        kind: opts.kind,
        id: opts.id,
        mode: opts.mode,
        targetTrack: opts.origTrack,
        isNewTrack: false,
      });
      setDragSessionId((s) => s + 1);
    },
    [clips, texts, audios, currentTime, timelineZoom, baseTrackWidth]
  );

  React.useEffect(() => {
    let rafId = 0;
    let latestEvent: PointerEvent | null = null;

    const snapTime = (
      val: number,
      points: number[],
      zoom: number
    ): { value: number; snapped: number | null } => {
      const threshold = 9 / Math.max(20, zoom);
      let best = val;
      let bestDiff = threshold;
      let snappedAt: number | null = null;
      for (const pt of points) {
        const diff = Math.abs(val - pt);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = pt;
          snappedAt = pt;
        }
      }
      return { value: Math.round(best * 100) / 100, snapped: snappedAt };
    };

    const resolveTargetTrack = (
      kind: "clip" | "text" | "audio",
      clientY: number,
      drag: NonNullable<typeof timelineDragRef.current>
    ): { track: number; isNewTrack: boolean; dropSide?: "above" | "below" } => {
      const container = timelineContainerRef.current;
      if (!container) return { track: drag.origTrack, isNewTrack: false };
      const rows = Array.from(
        container.querySelectorAll<HTMLElement>(`[data-track-kind="${kind}"]`)
      );
      if (rows.length === 0) return { track: drag.origTrack, isNewTrack: false };

      const rects = rows.map((el) => ({
        index: Number(el.getAttribute("data-track-index") ?? "0"),
        rect: el.getBoundingClientRect(),
      }));

      if (kind === "clip" || kind === "text") {
        const topRow = rects[0];
        const bottomRow = rects[rects.length - 1];
        if (clientY < topRow.rect.top - 4) {
          return { track: drag.maxExistingTrack + 1, isNewTrack: true, dropSide: "above" };
        }
        if (clientY > bottomRow.rect.bottom + 4) {
          return { track: drag.minExistingTrack - 1, isNewTrack: true, dropSide: "below" };
        }
        for (const r of rects) {
          if (clientY >= r.rect.top && clientY <= r.rect.bottom) {
            return { track: r.index, isNewTrack: false };
          }
        }
      } else {
        const topRow = rects[0];
        const bottomRow = rects[rects.length - 1];
        if (clientY < topRow.rect.top - 4) {
          return { track: drag.minExistingTrack - 1, isNewTrack: true, dropSide: "above" };
        }
        if (clientY > bottomRow.rect.bottom + 4) {
          return { track: drag.maxExistingTrack + 1, isNewTrack: true, dropSide: "below" };
        }
        for (const r of rects) {
          if (clientY >= r.rect.top && clientY <= r.rect.bottom) {
            return { track: r.index, isNewTrack: false };
          }
        }
      }
      return { track: drag.origTrack, isNewTrack: false };
    };

    const applyPointerFrame = () => {
      rafId = 0;
      const e = latestEvent;
      if (!e) return;

      if (isScrubbingTimelineRef.current) {
        scrubFromClientXRef.current(e.clientX);
        return;
      }

      const drag = timelineDragRef.current;
      if (!drag) return;

      const movedPx = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
      if (!drag.snapshotPushed && movedPx >= 3) {
        pushSnapshotRef.current();
        drag.snapshotPushed = true;
      }
      if (!drag.snapshotPushed) return;

      const dxSec = (e.clientX - drag.startClientX) / Math.max(20, drag.zoom);

      if (drag.mode === "move") {
        const rawStart = Math.max(0, drag.origStart + dxSec);
        const startSnap = snapTime(rawStart, drag.snapPoints, drag.zoom);
        const endSnap = snapTime(rawStart + drag.origDur, drag.snapPoints, drag.zoom);
        let finalStart = Math.round(rawStart * 100) / 100;
        let guide: number | null = null;
        if (startSnap.snapped !== null) {
          finalStart = Math.max(0, startSnap.value);
          guide = startSnap.snapped;
        } else if (endSnap.snapped !== null) {
          finalStart = Math.max(0, Math.round((endSnap.value - drag.origDur) * 100) / 100);
          guide = endSnap.snapped;
        }
        setSnapGuideTime(guide);

        const { track: nextTrack, isNewTrack, dropSide } = resolveTargetTrack(drag.kind, e.clientY, drag);
        setActiveTimelineDrag((prev) =>
          prev &&
          (prev.targetTrack !== nextTrack ||
            prev.isNewTrack !== isNewTrack ||
            prev.dropSide !== dropSide)
            ? { ...prev, targetTrack: nextTrack, isNewTrack, dropSide }
            : prev
        );

        if (drag.kind === "clip") {
          setClips((prev) =>
            prev.map((c) =>
              c.id === drag.id ? { ...c, timelineStart: finalStart, layer: nextTrack } : c
            )
          );
        } else if (drag.kind === "text") {
          setTexts((prev) =>
            prev.map((t) =>
              t.id === drag.id
                ? {
                    ...t,
                    startTime: finalStart,
                    endTime: Math.round((finalStart + drag.origDur) * 100) / 100,
                    track: nextTrack,
                  }
                : t
            )
          );
        } else {
          setAudios((prev) =>
            prev.map((a) =>
              a.id === drag.id ? { ...a, timelineStart: finalStart, track: nextTrack } : a
            )
          );
        }
      } else if (drag.mode === "trim-left") {
        const minDelta = drag.isFixedMedia
          ? -drag.origSrcOffset / Math.max(0.25, drag.origSpeed)
          : -drag.origStart;
        const maxDelta = drag.origDur - 0.4;
        const rawDelta = Math.max(minDelta, Math.min(maxDelta, dxSec));
        const candidateStart = drag.origStart + rawDelta;
        const snapped = snapTime(candidateStart, drag.snapPoints, drag.zoom);
        const snappedDelta = Math.max(minDelta, Math.min(maxDelta, snapped.value - drag.origStart));
        const finalDelta = snapped.snapped !== null ? snappedDelta : rawDelta;
        setSnapGuideTime(snapped.snapped !== null ? snapped.snapped : null);

        const nextStart = Math.max(0, Math.round((drag.origStart + finalDelta) * 100) / 100);
        const nextDur = Math.max(0.4, Math.round((drag.origDur - finalDelta) * 100) / 100);
        const nextOffset = Math.max(
          0,
          Math.round((drag.origSrcOffset + finalDelta * drag.origSpeed) * 100) / 100
        );

        if (drag.kind === "clip") {
          setClips((prev) =>
            prev.map((c) =>
              c.id === drag.id
                ? {
                    ...c,
                    timelineStart: nextStart,
                    duration: nextDur,
                    sourceOffset: c.kind === "video" ? nextOffset : c.sourceOffset,
                  }
                : c
            )
          );
        } else if (drag.kind === "text") {
          setTexts((prev) =>
            prev.map((t) => (t.id === drag.id ? { ...t, startTime: nextStart } : t))
          );
        } else {
          setAudios((prev) =>
            prev.map((a) =>
              a.id === drag.id
                ? { ...a, timelineStart: nextStart, duration: nextDur, sourceOffset: nextOffset }
                : a
            )
          );
        }
      } else if (drag.mode === "trim-right") {
        const maxDur = drag.isFixedMedia
          ? Math.max(
              0.4,
              (drag.origSrcTotal - drag.origSrcOffset) / Math.max(0.25, drag.origSpeed)
            )
          : 600;
        const rawDur = Math.max(0.4, Math.min(maxDur, drag.origDur + dxSec));
        const candidateEnd = drag.origStart + rawDur;
        const snapped = snapTime(candidateEnd, drag.snapPoints, drag.zoom);
        const snappedDur = Math.max(0.4, Math.min(maxDur, snapped.value - drag.origStart));
        const finalDur =
          Math.round((snapped.snapped !== null ? snappedDur : rawDur) * 100) / 100;
        setSnapGuideTime(snapped.snapped !== null ? snapped.snapped : null);

        if (drag.kind === "clip") {
          setClips((prev) =>
            prev.map((c) => (c.id === drag.id ? { ...c, duration: finalDur } : c))
          );
        } else if (drag.kind === "text") {
          setTexts((prev) =>
            prev.map((t) =>
              t.id === drag.id
                ? { ...t, endTime: Math.round((drag.origStart + finalDur) * 100) / 100 }
                : t
            )
          );
        } else {
          setAudios((prev) =>
            prev.map((a) => (a.id === drag.id ? { ...a, duration: finalDur } : a))
          );
        }
      }
    };

    const handleMove = (e: PointerEvent) => {
      if (!isScrubbingTimelineRef.current && !timelineDragRef.current) return;
      latestEvent = e;
      if (!rafId) {
        rafId = requestAnimationFrame(applyPointerFrame);
      }
    };

    const handleUp = () => {
      if (isScrubbingTimelineRef.current) {
        isScrubbingTimelineRef.current = false;
      }
      if (!timelineDragRef.current) return;
      if (rafId) {
        cancelAnimationFrame(rafId);
        applyPointerFrame();
      }
      const drag = timelineDragRef.current;
      timelineDragRef.current = null;
      setActiveTimelineDrag(null);
      setSnapGuideTime(null);
      setLockedTrackWidth(null);
      setDragSessionId(0);

      if (drag && !drag.snapshotPushed && drag.shouldSeekToClipStart) {
        setCurrentTime(Math.round((drag.origStart + 0.05) * 20) / 20);
      }

      if (drag?.snapshotPushed && drag.mode === "move") {
        if (drag.kind === "clip") {
          setClips((prev) =>
            compactTrackNumbers(
              prev,
              (c) => c.layer ?? 0,
              (c, tr) => ({ ...c, layer: tr })
            )
          );
        } else if (drag.kind === "text") {
          setTexts((prev) =>
            compactTrackNumbers(
              prev,
              (t) => t.track ?? 0,
              (t, tr) => ({ ...t, track: tr })
            )
          );
        } else {
          setAudios((prev) =>
            compactTrackNumbers(
              prev,
              (a) => a.track ?? 0,
              (a, tr) => ({ ...a, track: tr })
            )
          );
        }
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, []);

  const timelineTrackWidth = lockedTrackWidth ?? baseTrackWidth;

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
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#e5e7eb] dark:border-[var(--border)]">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-[6px] bg-[#a855f7]/15 text-[#a855f7] border border-[#a855f7]/30 flex items-center justify-center">
            <Film className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
                Video Editor Studio
              </h1>
              <Badge variant="outline" className="text-[10px]">
                {aspectRatio}
              </Badge>
            </div>
            <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
              Split clips, apply Zoom In / Zoom Out &amp; motion effects, style animated text, upload media &amp; music.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setActiveTab("speed");
              setDrawerOpen(true);
            }}
            className="h-8 px-2.5 text-xs font-mono"
            title="Adjust Speed (Slow/Fast) & Export FPS"
          >
            <Gauge className="h-3.5 w-3.5 mr-1 text-[#a855f7]" />
            {masterSpeed === 1 ? "1x" : `${masterSpeed}x`} • {exportFps === "original" || exportFps === "auto" ? "Original FPS" : `${exportFps} FPS`}
          </Button>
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
          } border-[#e5e7eb] dark:border-[var(--border)] bg-[#0b0b0f] p-3 flex flex-col justify-between min-h-[380px]`}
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
                  ? `Drag video on canvas to slide up/down • ${selectedClip.name}`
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
                onPointerCancel={handleCanvasPointerUp}
                className="max-h-[46vh] max-w-full rounded-[4px] border border-[#27272a] shadow-lg touch-none cursor-grab active:cursor-grabbing"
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
          } glass-card flex overflow-hidden min-h-[380px]`}
        >
          {/* Tool Drawer Content */}
          {drawerOpen && (
          <div className="flex-1 p-3.5 overflow-y-auto max-h-[54vh] space-y-3 bg-white dark:bg-[#121216]">
            {activeTab === "media" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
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
                  <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] py-4 text-center">
                    Uploaded videos, images, and music appear here so you can reuse or re-insert clips anytime.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {assets.map((asset) => (
                      <div
                        key={asset.id}
                        className="p-2 rounded-[6px] border glass-subtle flex items-center justify-between gap-2"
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
                            <div className="text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                              {asset.kind.toUpperCase()} • {asset.duration.toFixed(1)}s
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => appendAssetToTimeline(asset, 0)}
                            className="h-6 px-2 text-[10px]"
                          >
                            <Plus className="h-3 w-3 mr-0.5" /> Add
                          </Button>
                          {asset.kind !== "audio" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => appendAssetToTimeline(asset, 1, currentTime)}
                              title="Add overlapping clip onto Overlay layer at playhead"
                              className="h-6 px-1.5 text-[10px] border-[#8b5cf6]/40 text-[#c4b5fd] hover:bg-[#8b5cf6]/15"
                            >
                              Overlay
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleDeleteMediaAsset(asset)}
                            title="Delete media"
                            aria-label={`Delete ${asset.name}`}
                            className="h-6 w-6 p-0 text-[#6b7280] hover:text-[#fb6b6a] hover:border-[#fb6b6a]/50 hover:bg-[#fb6b6a]/10"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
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
              const effectiveSelectedIds = selectedClipIds.filter((id) =>
                clips.some((c) => c.id === id)
              );
              const fallbackTarget = selectedClipId
                ? clips.find((c) => c.id === selectedClipId) ?? null
                : null;
              const targetIds =
                effectiveSelectedIds.length > 0
                  ? effectiveSelectedIds
                  : fallbackTarget
                    ? [fallbackTarget.id]
                    : [];
              const targetClip =
                targetIds.length > 0
                  ? clips.find((c) => c.id === targetIds[0]) ?? null
                  : null;
              const colorValues: ClipColorValues | null = targetClip
                ? {
                    exposure: targetClip.exposure ?? 0,
                    contrast: targetClip.contrast ?? 0,
                    saturation: targetClip.saturation ?? 0,
                    temperature: targetClip.temperature ?? 0,
                    transparency: targetClip.transparency ?? 0,
                    blendMode: targetClip.blendMode || "source-over",
                  }
                : null;

              return (
                <AdjustColorsPanel
                  values={colorValues}
                  selectedClipCount={targetIds.length}
                  onCheckpointUndo={pushSnapshot}
                  onChangeValues={(patch) => {
                    if (targetIds.length === 0) return;
                    setClips((prev) =>
                      prev.map((c) =>
                        targetIds.includes(c.id) ? { ...c, ...patch } : c
                      )
                    );
                  }}
                  onResetColors={() => {
                    if (targetIds.length === 0) return;
                    pushSnapshot();
                    setClips((prev) =>
                      prev.map((c) =>
                        targetIds.includes(c.id)
                          ? {
                              ...c,
                              exposure: 0,
                              contrast: 0,
                              saturation: 0,
                              temperature: 0,
                              transparency: 0,
                              blendMode: "source-over",
                            }
                          : c
                      )
                    );
                  }}
                  onCollapse={() => setDrawerOpen(false)}
                />
              );
            })()}

            {activeTab === "audio" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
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
                  <div className="space-y-2 pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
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
                  <div className="space-y-2 pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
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
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                      Master Video Speed
                    </span>
                    <span className="font-mono text-xs text-[#a855f7]">
                      {masterSpeed === 1 ? "1.00x (Original)" : `${masterSpeed.toFixed(2)}x`}
                    </span>
                  </div>
                  <Slider
                    value={[masterSpeed * 100]}
                    min={25}
                    max={200}
                    step={5}
                    onValueChange={([v]) => setMasterSpeed(Number((v / 100).toFixed(2)))}
                  />
                  <div className="grid grid-cols-4 gap-1">
                    {VIDEO_SPEED_PRESETS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setMasterSpeed(sp)}
                        className={`py-1 rounded border text-[10px] font-mono transition-colors ${
                          Math.abs(masterSpeed - sp) < 0.01
                            ? "border-[#a855f7] bg-[#a855f7]/15 text-[#a855f7] font-semibold"
                            : "border-[#27272a] text-[#6b7280] hover:border-[#3f3f46]"
                        }`}
                      >
                        {sp === 1 ? "1x Orig" : `${sp}x`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                      Export Frame Rate (FPS)
                    </span>
                    <span className="font-mono text-[10px] text-[#a855f7]">
                      {exportFps === "original" || exportFps === "auto" ? "Original FPS" : `${exportFps} FPS`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(["original", 30, 60] as ExportFpsOption[]).map((fpsOpt) => (
                      <button
                        key={String(fpsOpt)}
                        type="button"
                        onClick={() => setExportFps(fpsOpt)}
                        className={`py-1.5 rounded border text-[10px] font-mono transition-colors ${
                          exportFps === fpsOpt
                            ? "border-[#a855f7] bg-[#a855f7]/15 text-[#a855f7] font-semibold"
                            : "border-[#27272a] text-[#6b7280] hover:border-[#3f3f46]"
                        }`}
                      >
                        {fpsOpt === "original" ? "Original" : `${fpsOpt} FPS`}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-[#6b7280]">
                    Keeps original speed &amp; original FPS by default; use 0.25x–0.75x for slow motion.
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                  <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                    Selected Clip Speed &amp; Duration
                  </div>
                  {selectedClip ? (
                    <>
                      <div className="flex justify-between text-[11px] text-[#6b7280]">
                        <span>Clip Speed ({selectedClip.name})</span>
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
                        {VIDEO_SPEED_PRESETS.map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => updateClip(selectedClip.id, { speed: sp })}
                            className={`py-1 rounded border text-[10px] font-mono ${
                              Math.abs(selectedClip.speed - sp) < 0.01
                                ? "border-[#a855f7] bg-[#a855f7]/15 text-[#a855f7] font-semibold"
                                : "border-[#27272a] text-[#6b7280]"
                            }`}
                          >
                            {sp}x
                          </button>
                        ))}
                      </div>
                      {selectedClip.kind === "image" && (
                        <div className="space-y-1 pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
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
                    <p className="text-[11px] text-[#6b7280]">
                      Select any timeline clip to slow down or speed up that clip individually.
                    </p>
                  )}
                </div>
              </div>
            )}

            {activeTab === "aspect" && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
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
                          : "border-[#e5e7eb] dark:border-[var(--border)]"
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

                {selectedClip && (
                  <div className="space-y-2.5 pt-2.5 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                        Clip Position &amp; Framing
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          pushSnapshot();
                          updateClip(selectedClip.id, { panX: 0, panY: 0, scale: 100 });
                        }}
                        className="text-[10px] text-[#a855f7] hover:underline"
                      >
                        Reset
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          pushSnapshot();
                          updateClip(selectedClip.id, { scale: 100, panX: 0, panY: 0 });
                        }}
                        className="py-1 rounded border border-[#e5e7eb] dark:border-[var(--border)] text-[10px] hover:border-[#a855f7]"
                      >
                        Fit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const srcEl = resolveMediaElement(selectedClip.url, selectedClip.kind);
                          const srcW =
                            srcEl instanceof HTMLVideoElement
                              ? srcEl.videoWidth
                              : srcEl instanceof HTMLImageElement
                                ? srcEl.naturalWidth
                                : currentAspectSpec.w;
                          const srcH =
                            srcEl instanceof HTMLVideoElement
                              ? srcEl.videoHeight
                              : srcEl instanceof HTMLImageElement
                                ? srcEl.naturalHeight
                                : currentAspectSpec.h;
                          const fit = Math.min(currentAspectSpec.w / Math.max(1, srcW), currentAspectSpec.h / Math.max(1, srcH));
                          const coverScale = Math.round(
                            Math.max(
                              currentAspectSpec.w / Math.max(1, srcW * fit),
                              currentAspectSpec.h / Math.max(1, srcH * fit)
                            ) * 100
                          );
                          pushSnapshot();
                          updateClip(selectedClip.id, {
                            scale: Math.max(100, Math.min(300, coverScale)),
                            panX: 0,
                            panY: 0,
                          });
                        }}
                        className="py-1 rounded border border-[#e5e7eb] dark:border-[var(--border)] text-[10px] hover:border-[#a855f7]"
                      >
                        Fill
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          pushSnapshot();
                          updateClip(selectedClip.id, { panX: 0, panY: 0 });
                        }}
                        className="py-1 rounded border border-[#e5e7eb] dark:border-[var(--border)] text-[10px] hover:border-[#a855f7]"
                      >
                        Center
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#6b7280]">
                        <span>Slide Up / Down</span>
                        <span className="font-mono text-[#a855f7]">
                          {Math.round((selectedClip.panY ?? 0) * 100)}%
                        </span>
                      </div>
                      <Slider
                        value={[Math.round((selectedClip.panY ?? 0) * 100)]}
                        min={-100}
                        max={100}
                        step={1}
                        onValueChange={([v]) =>
                          updateClip(selectedClip.id, { panY: v / 100 })
                        }
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#6b7280]">
                        <span>Slide Left / Right</span>
                        <span className="font-mono text-[#a855f7]">
                          {Math.round((selectedClip.panX ?? 0) * 100)}%
                        </span>
                      </div>
                      <Slider
                        value={[Math.round((selectedClip.panX ?? 0) * 100)]}
                        min={-100}
                        max={100}
                        step={1}
                        onValueChange={([v]) =>
                          updateClip(selectedClip.id, { panX: v / 100 })
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px] text-[#6b7280]">
                        <span>Zoom / Scale</span>
                        <span className="font-mono text-[#a855f7]">{selectedClip.scale}%</span>
                      </div>
                      <Slider
                        value={[selectedClip.scale]}
                        min={5}
                        max={300}
                        step={1}
                        onValueChange={([v]) => updateClip(selectedClip.id, { scale: v })}
                      />
                      <div className="grid grid-cols-5 gap-1 pt-0.5">
                        {[5, 10, 25, 50, 100].map((sc) => (
                          <button
                            key={sc}
                            type="button"
                            onClick={() => updateClip(selectedClip.id, { scale: sc })}
                            className={`py-1 rounded border text-[10px] font-mono transition-colors ${
                              selectedClip.scale === sc
                                ? "border-[#a855f7] bg-[#a855f7]/15 text-[#a855f7] font-semibold"
                                : "border-[#27272a] text-[#6b7280] hover:border-[#3f3f46]"
                            }`}
                          >
                            {sc}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          {/* Far-Right Clipchamp Icon Rail */}
          <div className="w-14 shrink-0 border-l border-[#e5e7eb] dark:border-[var(--border)] bg-[#fbfbfb] dark:bg-[#0e0e12] py-2 flex flex-col items-center gap-1">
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
                    : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-white"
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
      <Card className="glass-card p-3 space-y-2.5">
        {/* Timeline Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#e5e7eb] dark:border-[var(--border)]">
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
                  onClick={() => moveSelectedTrack(1)}
                  className="h-7 w-7 p-0"
                  title="Move selected item up a track"
                >
                  <ArrowUp className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => moveSelectedTrack(-1)}
                  className="h-7 w-7 p-0"
                  title="Move selected item down a track"
                >
                  <ArrowDown className="h-3 w-3" />
                </Button>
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
        >
          <div className="relative" style={{ width: `${timelineTrackWidth + 96}px` }}>
            {/* Time Ruler + Clipchamp Purple Selection Duration Highlight */}
            <div
              className="h-9 flex items-end border-b border-[#27272a] bg-[#14141b] touch-none cursor-pointer relative"
              onPointerDown={(e) => {
                e.preventDefault();
                isScrubbingTimelineRef.current = true;
                scrubFromClientX(e.clientX);
              }}
            >
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="sticky left-0 z-20 w-24 shrink-0 px-2 pb-1.5 text-[10px] font-mono text-[#71717a] border-r border-[#27272a] bg-[#14141b] cursor-default"
              >
                TIMELINE
              </div>
              <div className="relative flex-1 h-full">
                {activeSelectionRange && (
                  <div
                    style={{
                      left: `${activeSelectionRange.start * timelineZoom}px`,
                      width: `${Math.max(36, activeSelectionRange.duration * timelineZoom)}px`,
                    }}
                    className="absolute top-0.5 h-4 rounded-full bg-[#8b5cf6]/30 border border-[#8b5cf6]/60 flex items-center justify-center pointer-events-none z-10"
                  >
                    <span className="px-1.5 py-[1px] rounded bg-[#7c3aed] text-white text-[9px] font-mono font-semibold leading-none shadow">
                      {activeSelectionRange.duration.toFixed(2)}s
                    </span>
                  </div>
                )}
                {Array.from({ length: Math.ceil(totalDuration + 4) + 1 }).map((_, sec) => {
                  if (sec % 2 !== 0 && timelineZoom < 45) return null;
                  return (
                    <div
                      key={sec}
                      style={{ left: `${sec * timelineZoom}px` }}
                      className="absolute bottom-0.5 text-[9px] font-mono text-[#a1a1aa] pl-1 border-l border-[#27272a] h-3 leading-none"
                    >
                      {formatTime(sec)}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* White Scrubber Playhead Line + Draggable Cursor Handle */}
            <div
              style={{ left: `${96 + currentTime * timelineZoom}px` }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                isScrubbingTimelineRef.current = true;
                scrubFromClientX(e.clientX);
              }}
              className="absolute top-0 bottom-0 w-7 -ml-[14px] sm:w-4 sm:-ml-[8px] flex justify-center z-30 touch-none cursor-ew-resize group"
              title="Drag to slide timeline cursor"
            >
              <div className="w-0.5 h-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.5)] relative">
                <div className="w-3 h-3 -ml-[5px] -mt-0.5 rounded-full bg-white shadow border border-[#a855f7]/60 group-hover:scale-110 transition-transform" />
              </div>
            </div>

            {/* Snap Alignment Guide Line */}
            {snapGuideTime !== null && (
              <div
                style={{ left: `${96 + snapGuideTime * timelineZoom}px` }}
                className="absolute top-0 bottom-0 w-[1.5px] bg-[#a855f7] z-30 pointer-events-none opacity-85"
              />
            )}

            {/* ============================================================== */}
            {/* TEXT TRACKS (Stacked upward; zero-shift drag horizontally & vertically + trim) */}
            {/* ============================================================== */}
            <div className="relative">
              {activeTimelineDrag?.kind === "text" &&
                activeTimelineDrag.mode === "move" &&
                activeTimelineDrag.isNewTrack &&
                activeTimelineDrag.dropSide !== "below" && (
                  <div className="absolute inset-x-0 top-0 h-1 bg-[#a855f7] z-40 pointer-events-none flex justify-center">
                    <span className="mt-1 px-2 py-0.5 rounded bg-[#7c3aed] text-white text-[9px] font-mono shadow">
                      Release for new upper Text track
                    </span>
                  </div>
                )}

            {textTrackIndices.map((trackIdx, visualIdx) => {
              const rank = textTrackIndices.length - 1 - visualIdx;
              const rowTexts = texts.filter((t) => (t.track ?? 0) === trackIdx);
              const isDropTarget =
                activeTimelineDrag?.kind === "text" &&
                activeTimelineDrag.mode === "move" &&
                !activeTimelineDrag.isNewTrack &&
                activeTimelineDrag.targetTrack === trackIdx;
              return (
                <div
                  key={`text-track-${trackIdx}`}
                  data-track-kind="text"
                  data-track-index={trackIdx}
                  className={`flex items-center min-h-[44px] border-b border-[#27272a]/70 transition-colors ${
                    isDropTarget ? "bg-[#a855f7]/15" : "bg-[#101016]"
                  }`}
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
                    className="sticky left-0 z-20 w-24 shrink-0 px-2 h-11 flex items-center gap-1 text-[11px] font-medium text-[#a1a1aa] hover:text-white border-r border-[#27272a] bg-[#101016]"
                  >
                    <Type className="h-3 w-3 text-[#a855f7]" />
                    <span>{rank === 0 ? "+ Text" : `Text ${rank + 1}`}</span>
                  </button>
                  <div
                    className="relative flex-1 h-10 cursor-pointer"
                    onPointerDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      e.preventDefault();
                      isScrubbingTimelineRef.current = true;
                      scrubFromClientX(e.clientX);
                    }}
                  >
                    {rank === 0 && texts.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("text");
                          setDrawerOpen(true);
                          setTextPanelView("presets");
                        }}
                        className="m-1.5 px-3 h-7 rounded-[4px] border border-dashed border-[#27272a] text-[10px] text-[#71717a] hover:border-[#a855f7] hover:text-[#a855f7]"
                      >
                        T + Click or drop a text preset here
                      </button>
                    ) : (
                      rowTexts.map((t) => {
                        const dur = Math.max(0.4, t.endTime - t.startTime);
                        const leftPx = t.startTime * timelineZoom;
                        const widthPx = Math.max(44, dur * timelineZoom);
                        const isSel = selectedTextId === t.id;
                        const showDragTooltip =
                          (activeTimelineDrag?.kind === "text" && activeTimelineDrag.id === t.id) ||
                          (hoveredTimelineItem?.kind === "text" &&
                            hoveredTimelineItem.id === t.id);
                        return (
                          <div
                            key={t.id}
                            onMouseEnter={() => setHoveredTimelineItem({ kind: "text", id: t.id })}
                            onMouseLeave={() => setHoveredTimelineItem(null)}
                            onPointerDown={(ev) => {
                              setSelectedTextId(t.id);
                              setSelectedClipId(null);
                              setSelectedAudioId(null);
                              setActiveTab("text");
                              setDrawerOpen(true);
                              setTextPanelView("inspector");
                              startTimelineDrag(ev, {
                                kind: "text",
                                id: t.id,
                                mode: "move",
                                origStart: t.startTime,
                                origDur: dur,
                                origSrcOffset: 0,
                                origSrcTotal: dur,
                                origSpeed: 1,
                                origTrack: t.track ?? 0,
                                isFixedMedia: false,
                              });
                            }}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            className={`touch-none absolute top-1.5 h-7 rounded-[6px] px-2.5 flex items-center text-[10px] font-medium cursor-grab active:cursor-grabbing border-2 ${
                              isSel
                                ? "bg-[#4c1d95] border-[#a855f7] ring-1 ring-[#a855f7]/60 text-white z-20"
                                : "bg-[#2e1065]/75 border-[#7c3aed]/50 text-[#e9d5ff] hover:border-[#a855f7]/80"
                            }`}
                          >
                            {showDragTooltip && (
                              <div className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-[#18181f] border border-[#3f3f46] text-[9px] font-mono text-white whitespace-nowrap shadow pointer-events-none z-40">
                                {t.content || "Text"} • {formatTime(t.startTime)} ({dur.toFixed(1)}s)
                              </div>
                            )}
                            {isSel && (
                              <>
                                <div
                                  onPointerDown={(ev) =>
                                    startTimelineDrag(ev, {
                                      kind: "text",
                                      id: t.id,
                                      mode: "trim-left",
                                      origStart: t.startTime,
                                      origDur: dur,
                                      origSrcOffset: 0,
                                      origSrcTotal: dur,
                                      origSpeed: 1,
                                      origTrack: t.track ?? 0,
                                      isFixedMedia: false,
                                    })
                                  }
                                  className="absolute left-0 top-0 bottom-0 w-4 sm:w-3 bg-[#8b5cf6] hover:bg-[#a855f7] touch-none cursor-ew-resize flex items-center justify-center z-20 rounded-l-[4px]"
                                  title="Drag to trim start"
                                >
                                  <span className="w-[2px] h-4 rounded-full bg-white" />
                                </div>
                                <div
                                  onPointerDown={(ev) =>
                                    startTimelineDrag(ev, {
                                      kind: "text",
                                      id: t.id,
                                      mode: "trim-right",
                                      origStart: t.startTime,
                                      origDur: dur,
                                      origSrcOffset: 0,
                                      origSrcTotal: dur,
                                      origSpeed: 1,
                                      origTrack: t.track ?? 0,
                                      isFixedMedia: false,
                                    })
                                  }
                                  className="absolute right-0 top-0 bottom-0 w-4 sm:w-3 bg-[#8b5cf6] hover:bg-[#a855f7] touch-none cursor-ew-resize flex items-center justify-center z-20 rounded-r-[4px]"
                                  title="Drag to trim end"
                                >
                                  <span className="w-[2px] h-4 rounded-full bg-white" />
                                </div>
                              </>
                            )}
                            <span className="truncate px-1 pointer-events-none">T {t.content}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
              {activeTimelineDrag?.kind === "text" &&
                activeTimelineDrag.mode === "move" &&
                activeTimelineDrag.isNewTrack &&
                activeTimelineDrag.dropSide === "below" && (
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-[#a855f7] z-40 pointer-events-none flex justify-center">
                    <span className="-mt-5 px-2 py-0.5 rounded bg-[#7c3aed] text-white text-[9px] font-mono shadow">
                      Release for new lower Text track
                    </span>
                  </div>
                )}
            </div>

            {/* ============================================================== */}
            {/* VIDEO & PHOTO MEDIA TRACKS (Zero-shift drag up/down + trim)    */}
            {/* ============================================================== */}
            <div className="relative">
              {activeTimelineDrag?.kind === "clip" &&
                activeTimelineDrag.mode === "move" &&
                activeTimelineDrag.isNewTrack &&
                activeTimelineDrag.dropSide !== "below" && (
                  <div className="absolute inset-x-0 top-0 h-1 bg-[#a855f7] z-40 pointer-events-none flex justify-center">
                    <span className="mt-1 px-2 py-0.5 rounded bg-[#7c3aed] text-white text-[9px] font-mono shadow">
                      Release to move onto upper Layer {clipTrackLayers.length + 1}
                    </span>
                  </div>
                )}

            {clipTrackLayers.map((layerIdx, visualIdx) => {
              const rank = clipTrackLayers.length - 1 - visualIdx;
              const rowClips = clips.filter((c) => (c.layer ?? 0) === layerIdx);
              const isDropTarget =
                activeTimelineDrag?.kind === "clip" &&
                activeTimelineDrag.mode === "move" &&
                !activeTimelineDrag.isNewTrack &&
                activeTimelineDrag.targetTrack === layerIdx;
              return (
                <div
                  key={`media-layer-${layerIdx}`}
                  data-track-kind="clip"
                  data-track-index={layerIdx}
                  className={`flex items-center min-h-[60px] border-b border-[#27272a]/70 transition-colors ${
                    isDropTarget
                      ? "bg-[#a855f7]/15"
                      : rank > 0
                        ? "bg-[#12101a]"
                        : "bg-[#0d0d12]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => mediaInputRef.current?.click()}
                    className={`sticky left-0 z-20 w-24 shrink-0 px-2 h-15 flex items-center gap-1 text-[11px] font-medium text-[#a1a1aa] hover:text-white border-r border-[#27272a] ${
                      rank > 0 ? "bg-[#12101a]" : "bg-[#0d0d12]"
                    }`}
                  >
                    <Film
                      className={`h-3 w-3 ${
                        rank > 0 ? "text-[#a855f7]" : "text-[#fb6b6a]"
                      }`}
                    />
                    <span>{rank === 0 ? "Video / Photo" : `Layer ${rank + 1}`}</span>
                  </button>
                  <div
                    className="relative flex-1 h-14 cursor-pointer"
                    onPointerDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      e.preventDefault();
                      isScrubbingTimelineRef.current = true;
                      scrubFromClientX(e.clientX);
                    }}
                  >
                    {rank === 0 && clips.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => mediaInputRef.current?.click()}
                        className="m-2 px-4 h-10 rounded-[6px] border border-dashed border-[#27272a] text-xs text-[#71717a] hover:border-[#a855f7] hover:text-white"
                      >
                        + Upload or drop video / image clips onto timeline
                      </button>
                    ) : (
                      rowClips.map((c) => {
                        const leftPx = c.timelineStart * timelineZoom;
                        const widthPx = Math.max(48, c.duration * timelineZoom);
                        const isSel = selectedClipId === c.id || selectedClipIds.includes(c.id);
                        const showDragTooltip =
                          (activeTimelineDrag?.kind === "clip" && activeTimelineDrag.id === c.id) ||
                          (hoveredTimelineItem?.kind === "clip" &&
                            hoveredTimelineItem.id === c.id);
                        const frameSlots = Math.max(1, Math.min(24, Math.ceil(widthPx / 52)));
                        const stripFrames = Array.from({ length: frameSlots }, (_, i) => {
                          if (c.thumbnails.length === 0) return "";
                          const idx = Math.min(
                            c.thumbnails.length - 1,
                            Math.floor((i / frameSlots) * c.thumbnails.length)
                          );
                          return c.thumbnails[idx] || c.thumbnails[0] || "";
                        });

                        return (
                          <div
                            key={c.id}
                            onMouseEnter={() => setHoveredTimelineItem({ kind: "clip", id: c.id })}
                            onMouseLeave={() => setHoveredTimelineItem(null)}
                            onPointerDown={(ev) => {
                              let shouldSeek = false;
                              if (ev.shiftKey || ev.ctrlKey || ev.metaKey) {
                                setSelectedClipIds((prev) =>
                                  prev.includes(c.id)
                                    ? prev.filter((id) => id !== c.id)
                                    : [...prev, c.id]
                                );
                              } else {
                                setSelectedClipIds([c.id]);
                                shouldSeek =
                                  currentTime < c.timelineStart ||
                                  currentTime > c.timelineStart + c.duration;
                              }
                              setSelectedClipId(c.id);
                              setSelectedTextId(null);
                              setSelectedAudioId(null);
                              startTimelineDrag(ev, {
                                kind: "clip",
                                id: c.id,
                                mode: "move",
                                origStart: c.timelineStart,
                                origDur: c.duration,
                                origSrcOffset: c.sourceOffset,
                                origSrcTotal: c.sourceTotalDuration,
                                origSpeed: c.speed,
                                origTrack: c.layer ?? 0,
                                isFixedMedia: c.kind === "video",
                                shouldSeekToClipStart: shouldSeek,
                              });
                            }}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            className={`touch-none absolute top-1 h-12 rounded-[6px] cursor-grab active:cursor-grabbing border-2 flex ${
                              isSel
                                ? "border-[#a855f7] ring-2 ring-[#a855f7]/50 z-20"
                                : "border-[#3f3f46] hover:border-[#a855f7]/75"
                            }`}
                          >
                            {showDragTooltip && (
                              <div className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-[#18181f] border border-[#3f3f46] text-[9px] font-mono text-white whitespace-nowrap shadow pointer-events-none z-40">
                                {c.name} • {formatTime(c.timelineStart)} ({c.duration.toFixed(1)}s)
                              </div>
                            )}

                            {/* Filmstrip Frames */}
                            <div className="absolute inset-0 flex overflow-hidden rounded-[4px] opacity-90 pointer-events-none">
                              {stripFrames.map((th, i) =>
                                th ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    key={i}
                                    src={th}
                                    alt=""
                                    draggable={false}
                                    className="h-full flex-1 min-w-0 object-cover select-none"
                                  />
                                ) : (
                                  <div key={i} className="h-full flex-1 bg-[#18181c]" />
                                )
                              )}
                            </div>

                            {/* Clip Controls & Labels */}
                            <div className="relative z-10 w-full px-3 py-0.5 flex flex-col justify-between bg-gradient-to-t from-black/70 via-transparent to-black/45 text-white overflow-hidden rounded-[4px]">
                              <div className="flex items-center justify-between gap-1 text-[9px] font-mono pointer-events-none">
                                <span className="truncate font-semibold">{c.name}</span>
                                <span className="shrink-0">{c.duration.toFixed(1)}s</span>
                              </div>
                              <div className="flex items-center gap-1 text-[8px] font-mono">
                                {c.kind === "video" ? (
                                  <button
                                    type="button"
                                    onPointerDown={(ev) => ev.stopPropagation()}
                                    onClick={(ev) => {
                                      ev.stopPropagation();
                                      updateClip(c.id, { muted: !c.muted });
                                    }}
                                    className="p-0.5 rounded bg-black/60 hover:bg-black/85 text-white"
                                    title={c.muted ? "Unmute clip audio" : "Mute clip audio"}
                                  >
                                    {c.muted || c.volume === 0 ? (
                                      <VolumeX className="h-2.5 w-2.5 text-[#fb6b6a]" />
                                    ) : (
                                      <Volume2 className="h-2.5 w-2.5" />
                                    )}
                                  </button>
                                ) : (
                                  <span className="px-1 rounded bg-sky-500/80 text-white pointer-events-none">
                                    Photo
                                  </span>
                                )}
                                {c.effect !== "none" && (
                                  <span className="px-1 rounded bg-[#a855f7]/85 text-white pointer-events-none">
                                    {c.effect}
                                  </span>
                                )}
                                {c.speed !== 1 && (
                                  <span className="px-1 rounded bg-sky-500/85 text-white pointer-events-none">
                                    {c.speed}x
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Clipchamp White Pill Trim Handles (Left & Right) */}
                            {isSel && (
                              <>
                                <div
                                  onPointerDown={(ev) =>
                                    startTimelineDrag(ev, {
                                      kind: "clip",
                                      id: c.id,
                                      mode: "trim-left",
                                      origStart: c.timelineStart,
                                      origDur: c.duration,
                                      origSrcOffset: c.sourceOffset,
                                      origSrcTotal: c.sourceTotalDuration,
                                      origSpeed: c.speed,
                                      origTrack: c.layer ?? 0,
                                      isFixedMedia: c.kind === "video",
                                    })
                                  }
                                  className="absolute left-0 top-0 bottom-0 w-4 sm:w-3 bg-[#8b5cf6] hover:bg-[#a855f7] touch-none cursor-ew-resize flex items-center justify-center z-20 rounded-l-[4px]"
                                  title="Drag to trim clip start"
                                >
                                  <span className="w-[2.5px] h-6 rounded-full bg-white" />
                                </div>
                                <div
                                  onPointerDown={(ev) =>
                                    startTimelineDrag(ev, {
                                      kind: "clip",
                                      id: c.id,
                                      mode: "trim-right",
                                      origStart: c.timelineStart,
                                      origDur: c.duration,
                                      origSrcOffset: c.sourceOffset,
                                      origSrcTotal: c.sourceTotalDuration,
                                      origSpeed: c.speed,
                                      origTrack: c.layer ?? 0,
                                      isFixedMedia: c.kind === "video",
                                    })
                                  }
                                  className="absolute right-0 top-0 bottom-0 w-4 sm:w-3 bg-[#8b5cf6] hover:bg-[#a855f7] touch-none cursor-ew-resize flex items-center justify-center z-20 rounded-r-[4px]"
                                  title="Drag to trim clip end"
                                >
                                  <span className="w-[2.5px] h-6 rounded-full bg-white" />
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
              {activeTimelineDrag?.kind === "clip" &&
                activeTimelineDrag.mode === "move" &&
                activeTimelineDrag.isNewTrack &&
                activeTimelineDrag.dropSide === "below" && (
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-[#a855f7] z-40 pointer-events-none flex justify-center">
                    <span className="-mt-5 px-2 py-0.5 rounded bg-[#7c3aed] text-white text-[9px] font-mono shadow">
                      Release to move onto lower Layer
                    </span>
                  </div>
                )}
            </div>

            {/* ============================================================== */}
            {/* AUDIO / SOUND TRACKS (Multi-track + waveform + slide + trim)   */}
            {/* ============================================================== */}
            <div className="relative">
              {activeTimelineDrag?.kind === "audio" &&
                activeTimelineDrag.mode === "move" &&
                activeTimelineDrag.isNewTrack &&
                activeTimelineDrag.dropSide === "above" && (
                  <div className="absolute inset-x-0 top-0 h-1 bg-[#10b981] z-40 pointer-events-none flex justify-center">
                    <span className="mt-1 px-2 py-0.5 rounded bg-[#059669] text-white text-[9px] font-mono shadow">
                      Release for new upper Audio track
                    </span>
                  </div>
                )}
            {audioTrackIndices.map((trackIdx, visualIdx) => {
              const rowAudios = audios.filter((a) => (a.track ?? 0) === trackIdx);
              const isDropTarget =
                activeTimelineDrag?.kind === "audio" &&
                activeTimelineDrag.mode === "move" &&
                !activeTimelineDrag.isNewTrack &&
                activeTimelineDrag.targetTrack === trackIdx;
              return (
                <div
                  key={`audio-track-${trackIdx}`}
                  data-track-kind="audio"
                  data-track-index={trackIdx}
                  className={`flex items-center min-h-[46px] border-b border-[#27272a]/70 transition-colors ${
                    isDropTarget ? "bg-[#10b981]/15" : "bg-[#101016]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="sticky left-0 z-20 w-24 shrink-0 px-2 h-11 flex items-center gap-1 text-[11px] font-medium text-[#a1a1aa] hover:text-white border-r border-[#27272a] bg-[#101016]"
                  >
                    <Music className="h-3 w-3 text-[#10b981]" />
                    <span>{visualIdx === 0 ? "+ Audio" : `Audio ${visualIdx + 1}`}</span>
                  </button>
                  <div
                    className="relative flex-1 h-10 cursor-pointer"
                    onPointerDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      e.preventDefault();
                      isScrubbingTimelineRef.current = true;
                      scrubFromClientX(e.clientX);
                    }}
                  >
                    {visualIdx === 0 && audios.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => audioInputRef.current?.click()}
                        className="m-1.5 px-3 h-7 rounded-[4px] border border-dashed border-[#27272a] text-[10px] text-[#71717a] hover:border-[#10b981] hover:text-[#10b981]"
                      >
                        ♪ + Add background music or sound
                      </button>
                    ) : (
                      rowAudios.map((a) => {
                        const leftPx = a.timelineStart * timelineZoom;
                        const widthPx = Math.max(48, a.duration * timelineZoom);
                        const isSel = selectedAudioId === a.id;
                        const showDragTooltip =
                          (activeTimelineDrag?.kind === "audio" && activeTimelineDrag.id === a.id) ||
                          (hoveredTimelineItem?.kind === "audio" &&
                            hoveredTimelineItem.id === a.id);
                        const barCount = Math.max(8, Math.min(48, Math.floor(widthPx / 6)));
                        return (
                          <div
                            key={a.id}
                            onMouseEnter={() => setHoveredTimelineItem({ kind: "audio", id: a.id })}
                            onMouseLeave={() => setHoveredTimelineItem(null)}
                            onPointerDown={(ev) => {
                              setSelectedAudioId(a.id);
                              setSelectedClipId(null);
                              setSelectedTextId(null);
                              setActiveTab("audio");
                              startTimelineDrag(ev, {
                                kind: "audio",
                                id: a.id,
                                mode: "move",
                                origStart: a.timelineStart,
                                origDur: a.duration,
                                origSrcOffset: a.sourceOffset,
                                origSrcTotal: a.sourceTotalDuration,
                                origSpeed: 1,
                                origTrack: a.track ?? 0,
                                isFixedMedia: true,
                              });
                            }}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            className={`touch-none absolute top-1.5 h-7 rounded-[6px] px-2.5 flex items-center gap-1.5 text-[10px] font-medium cursor-grab active:cursor-grabbing border-2 ${
                              isSel
                                ? "bg-[#065f46] border-[#a855f7] ring-1 ring-[#a855f7]/60 text-white z-20"
                                : "bg-[#064e3b]/80 border-[#10b981]/50 text-[#a7f3d0] hover:border-[#10b981]"
                            }`}
                          >
                            {showDragTooltip && (
                              <div className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-[#18181f] border border-[#3f3f46] text-[9px] font-mono text-white whitespace-nowrap shadow pointer-events-none z-40">
                                {a.name} • {formatTime(a.timelineStart)} ({a.duration.toFixed(1)}s)
                              </div>
                            )}

                            {/* Subtle Audio Waveform Bars */}
                            <div className="absolute inset-0 px-2 flex items-center gap-[2px] opacity-30 pointer-events-none overflow-hidden">
                              {Array.from({ length: barCount }).map((_, idx) => {
                                const hPct = 28 + ((idx * 37 + a.name.length * 13) % 62);
                                return (
                                  <span
                                    key={idx}
                                    style={{ height: `${hPct}%` }}
                                    className="flex-1 bg-[#34d399] rounded-full"
                                  />
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              onPointerDown={(ev) => ev.stopPropagation()}
                              onClick={(ev) => {
                                ev.stopPropagation();
                                updateAudio(a.id, { muted: !a.muted });
                              }}
                              className="relative z-10 p-0.5 rounded bg-black/35 hover:bg-black/60"
                              title={a.muted ? "Unmute sound" : "Mute sound"}
                            >
                              {a.muted || a.volume === 0 ? (
                                <VolumeX className="h-2.5 w-2.5 text-[#fb6b6a]" />
                              ) : (
                                <Volume2 className="h-2.5 w-2.5 text-[#6ee7b7]" />
                              )}
                            </button>

                            <span className="relative z-10 truncate pointer-events-none">
                              ♪ {a.name}
                            </span>

                            {isSel && (
                              <>
                                <div
                                  onPointerDown={(ev) =>
                                    startTimelineDrag(ev, {
                                      kind: "audio",
                                      id: a.id,
                                      mode: "trim-left",
                                      origStart: a.timelineStart,
                                      origDur: a.duration,
                                      origSrcOffset: a.sourceOffset,
                                      origSrcTotal: a.sourceTotalDuration,
                                      origSpeed: 1,
                                      origTrack: a.track ?? 0,
                                      isFixedMedia: true,
                                    })
                                  }
                                  className="absolute left-0 top-0 bottom-0 w-4 sm:w-3 bg-[#8b5cf6] hover:bg-[#a855f7] touch-none cursor-ew-resize flex items-center justify-center z-20 rounded-l-[4px]"
                                  title="Drag to trim sound start"
                                >
                                  <span className="w-[2px] h-4 rounded-full bg-white" />
                                </div>
                                <div
                                  onPointerDown={(ev) =>
                                    startTimelineDrag(ev, {
                                      kind: "audio",
                                      id: a.id,
                                      mode: "trim-right",
                                      origStart: a.timelineStart,
                                      origDur: a.duration,
                                      origSrcOffset: a.sourceOffset,
                                      origSrcTotal: a.sourceTotalDuration,
                                      origSpeed: 1,
                                      origTrack: a.track ?? 0,
                                      isFixedMedia: true,
                                    })
                                  }
                                  className="absolute right-0 top-0 bottom-0 w-4 sm:w-3 bg-[#8b5cf6] hover:bg-[#a855f7] touch-none cursor-ew-resize flex items-center justify-center z-20 rounded-r-[4px]"
                                  title="Drag to trim sound end"
                                >
                                  <span className="w-[2px] h-4 rounded-full bg-white" />
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}

              {activeTimelineDrag?.kind === "audio" &&
                activeTimelineDrag.mode === "move" &&
                activeTimelineDrag.isNewTrack &&
                activeTimelineDrag.dropSide !== "above" && (
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-[#10b981] z-40 pointer-events-none flex justify-center">
                    <span className="-mt-5 px-2 py-0.5 rounded bg-[#059669] text-white text-[9px] font-mono shadow">
                      Release for new lower Audio track
                    </span>
                  </div>
                )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
