"use client";

import * as React from "react";
import NextImage from "next/image";
import {
  Wand2,
  RotateCw,
  Sliders,
  Type,
  Pencil,
  Download,
  Upload,
  RotateCcw,
  Smile,
  Frame as FrameIcon,
  Undo2,
  Trash2,
  Plus,
  X,
  Layers,
  FlipHorizontal2,
  Minus,
  ArrowUp,
  ArrowDown,
  Copy,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { Input } from "@/design-system/primitives/input";
import { analytics } from "@/lib/analytics/tracker";
import {
  scheduleToolWorkspaceSave,
  flushToolWorkspaceSave,
  loadToolWorkspace,
} from "@/lib/storage/indexeddb";
import {
  CLASSIC_EMOJIS,
  REALISTIC_STICKERS,
  STICKER_CATEGORIES,
  getOrLoadStickerImage,
  getStickerDataUrl,
  type RealisticSticker,
  type StickerCategoryId,
} from "@/lib/image/realisticStickers";
import {
  FRAME_STYLES,
  clipPhotoViewport,
  drawFrameBackdrop,
  drawFrameDecoration,
  getFrameInsets,
  type FrameStyleId,
} from "@/lib/image/photoFrames";

interface PenStroke {
  id: string;
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>;
}

interface CanvasOverlay {
  id: string;
  kind: "text" | "sticker" | "emoji";
  content: string;
  stickerId?: string;
  x: number; // normalized 0..1 of photo area
  y: number; // normalized 0..1 of photo area
  color: string;
  size: number;
  rotation: number; // degrees (-180..180)
  flipX?: boolean;
  opacity?: number; // 10..100 percent (default 100)
}

function normalizeDeg(deg: number): number {
  let d = Math.round(deg) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

function toLocalBoxCoords(
  canvasX: number,
  canvasY: number,
  box: { px: number; py: number; rotation: number }
) {
  const dx = canvasX - box.px;
  const dy = canvasY - box.py;
  const rad = (-box.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    lx: dx * cos - dy * sin,
    ly: dx * sin + dy * cos,
  };
}

const PEN_COLOR_PRESETS = [
  "#fb6b6a",
  "#38bdf8",
  "#10b981",
  "#f59e0b",
  "#a855f7",
  "#ffffff",
  "#111827",
];

const TEXT_COLOR_PRESETS = [
  "#ffffff",
  "#111827",
  "#fb6b6a",
  "#facc15",
  "#38bdf8",
  "#10b981",
  "#f472b6",
];

function ColorSwatchPicker({
  label,
  presets,
  value,
  onChange,
  smallLabel = false,
}: {
  label: string;
  presets: string[];
  value: string;
  onChange: (color: string) => void;
  smallLabel?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <div
        className={`flex items-center justify-between text-[#6b7280] dark:text-[#a1a1aa] ${
          smallLabel ? "text-[11px]" : "text-xs"
        }`}
      >
        <span>{label}</span>
        <span className="font-mono text-[10px] uppercase">{value}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {presets.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            aria-label={`Select ${label.toLowerCase()} ${c}`}
            className={`h-5 w-5 rounded-[3px] border transition-transform ${
              value.toLowerCase() === c.toLowerCase()
                ? "border-[#111827] dark:border-white ring-1 ring-[#fb6b6a] scale-110"
                : "border-[#d1d5db] dark:border-[#3f3f46]"
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
        <label
          title={`Pick custom ${label.toLowerCase()}`}
          className="h-5 px-1.5 rounded-[3px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[10px] font-mono text-[#6b7280] dark:text-[#a1a1aa] inline-flex items-center gap-1 cursor-pointer hover:border-[#fb6b6a]"
        >
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="sr-only"
          />
          <span>Custom</span>
        </label>
      </div>
    </div>
  );
}

export default function PhotoEditorPage() {
  const [imageSrc, setImageSrc] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState<string>("");
  const [imageVersion, setImageVersion] = React.useState(0);
  const [isDraggingFile, setIsDraggingFile] = React.useState(false);

  // Color & transform edits
  const [brightness, setBrightness] = React.useState(100);
  const [contrast, setContrast] = React.useState(100);
  const [saturation, setSaturation] = React.useState(100);
  const [rotation, setRotation] = React.useState(0);
  const [flipH, setFlipH] = React.useState(false);

  // Pen state
  const [drawingMode, setDrawingMode] = React.useState(false);
  const [brushColor, setBrushColor] = React.useState("#fb6b6a");
  const [brushSize, setBrushSize] = React.useState(6);
  const [strokes, setStrokes] = React.useState<PenStroke[]>([]);

  // Text & Realistic Sticker overlays
  const [textInput, setTextInput] = React.useState("");
  const [textColor, setTextColor] = React.useState("#ffffff");
  const [textSize, setTextSize] = React.useState(36);
  const [emojiInput, setEmojiInput] = React.useState("");
  const [stickerSize, setStickerSize] = React.useState(78);
  const [stickerCategory, setStickerCategory] = React.useState<StickerCategoryId>("trending");
  const [stickerLoadVersion, setStickerLoadVersion] = React.useState(0);
  const [overlays, setOverlays] = React.useState<CanvasOverlay[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = React.useState<string | null>(null);
  const [canvasCursor, setCanvasCursor] = React.useState<string>("default");

  // Frame state
  const [frameStyle, setFrameStyle] = React.useState<FrameStyleId>("none");

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = React.useRef<HTMLImageElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const objectUrlRef = React.useRef<string | null>(null);
  const uploadedFileRef = React.useRef<File | null>(null);
  const hasRestoredRef = React.useRef(false);
  const activeStrokeRef = React.useRef<PenStroke | null>(null);
  const draggingOverlayIdRef = React.useRef<string | null>(null);
  const resizingOverlayRef = React.useRef<{
    id: string;
    startDist: number;
    startSize: number;
    kind: CanvasOverlay["kind"];
  } | null>(null);
  const rotatingOverlayRef = React.useRef<{
    id: string;
  } | null>(null);
  const overlayBoxesRef = React.useRef<
    Map<string, { px: number; py: number; boxW: number; boxH: number; rotation: number }>
  >(new Map());
  const overlayIdCounterRef = React.useRef<number>(0);
  const layoutMetricsRef = React.useRef<{
    insets: { top: number; right: number; bottom: number; left: number };
    photoW: number;
    photoH: number;
  }>({
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
    photoW: 1,
    photoH: 1,
  });

  React.useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const loadFile = React.useCallback((file: File, isRestore = false) => {
    if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|avif|gif)$/i.test(file.name)) {
      return;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    uploadedFileRef.current = file;
    setFileName(file.name);

    const img = new Image();
    img.onload = () => {
      loadedImageRef.current = img;
      setImageSrc(url);
      setImageVersion((v) => v + 1);
      if (!isRestore) {
        analytics.track({ action: "tool_open", tool: "photo_editor", category: "image" });
      }
    };
    img.src = url;
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("photo-editor", projectId).then((ws) => {
      if (cancelled) return;
      if (ws && ws.files[0]) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        if (typeof st.brightness === "number") setBrightness(st.brightness);
        if (typeof st.contrast === "number") setContrast(st.contrast);
        if (typeof st.saturation === "number") setSaturation(st.saturation);
        if (typeof st.rotation === "number") setRotation(st.rotation);
        if (typeof st.flipH === "boolean") setFlipH(st.flipH);
        if (typeof st.frameStyle === "string") setFrameStyle(st.frameStyle as FrameStyleId);
        if (Array.isArray(st.strokes)) setStrokes(st.strokes as PenStroke[]);
        if (Array.isArray(st.overlays)) setOverlays(st.overlays as CanvasOverlay[]);
        loadFile(ws.files[0].file, true);
      }
      hasRestoredRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [loadFile]);

  React.useEffect(() => {
    if (!hasRestoredRef.current || !uploadedFileRef.current || !imageSrc) return;
    const f = uploadedFileRef.current;
    scheduleToolWorkspaceSave(
      {
        toolId: "photo-editor",
        toolName: "Photo Editor",
        category: "image",
        type: "photo",
        route: "/creative/photo-editor",
        files: [{ file: f }],
        state: {
          brightness,
          contrast,
          saturation,
          rotation,
          flipH,
          frameStyle,
          strokes,
          overlays,
        },
      },
      220
    );
    return () => {
      flushToolWorkspaceSave("photo-editor");
    };
  }, [imageSrc, imageVersion, brightness, contrast, saturation, rotation, flipH, frameStyle, strokes, overlays]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) loadFile(f);
    e.target.value = "";
  };

  const renderCanvasScene = React.useCallback(
    (
      targetCanvas: HTMLCanvasElement,
      img: HTMLImageElement,
      maxDimension: number | null,
      forExport: boolean
    ) => {
      const ctx = targetCanvas.getContext("2d");
      if (!ctx) return;

      const swapped = rotation % 180 !== 0;
      const rawW = swapped ? img.height : img.width;
      const rawH = swapped ? img.width : img.height;

      let photoW = rawW;
      let photoH = rawH;
      if (maxDimension && Math.max(rawW, rawH) > maxDimension) {
        const scale = maxDimension / Math.max(rawW, rawH);
        photoW = Math.round(rawW * scale);
        photoH = Math.round(rawH * scale);
      }

      const insets = getFrameInsets(frameStyle, photoW, photoH);
      const totalW = photoW + insets.left + insets.right;
      const totalH = photoH + insets.top + insets.bottom;

      targetCanvas.width = totalW;
      targetCanvas.height = totalH;

      ctx.clearRect(0, 0, totalW, totalH);

      // Frame backdrop fill
      drawFrameBackdrop(ctx, frameStyle, totalW, totalH, insets);

      // Draw transformed photo inside the frame viewport (supports oval / arch / rect frames)
      ctx.save();
      clipPhotoViewport(ctx, frameStyle, insets, photoW, photoH);

      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
      ctx.translate(insets.left + photoW / 2, insets.top + photoH / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, 1);

      const drawW = swapped ? photoH : photoW;
      const drawH = swapped ? photoW : photoH;
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      // Clip strokes inside photo area
      ctx.save();
      clipPhotoViewport(ctx, frameStyle, insets, photoW, photoH);

      const allStrokes = activeStrokeRef.current
        ? [...strokes, activeStrokeRef.current]
        : strokes;
      const strokeScale = photoW / 700;

      for (const stroke of allStrokes) {
        if (stroke.points.length === 0) continue;
        ctx.save();
        ctx.strokeStyle = stroke.color;
        ctx.fillStyle = stroke.color;
        ctx.lineWidth = Math.max(1.5, stroke.size * strokeScale);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        if (stroke.points.length === 1) {
          const p0 = stroke.points[0];
          ctx.beginPath();
          ctx.arc(
            insets.left + p0.x * photoW,
            insets.top + p0.y * photoH,
            ctx.lineWidth / 2,
            0,
            Math.PI * 2
          );
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(
            insets.left + stroke.points[0].x * photoW,
            insets.top + stroke.points[0].y * photoH
          );
          for (let i = 1; i < stroke.points.length; i++) {
            ctx.lineTo(
              insets.left + stroke.points[i].x * photoW,
              insets.top + stroke.points[i].y * photoH
            );
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();

      // Frame border/accents
      drawFrameDecoration(ctx, frameStyle, totalW, totalH, insets, photoW, photoH);

      // Draw text & realistic sticker overlays above frame so Polaroid captions & stickers work across borders too
      if (!forExport) {
        overlayBoxesRef.current.clear();
      }
      const overlayScale = photoW / 700;
      for (const item of overlays) {
        const px = insets.left + item.x * photoW;
        const py = insets.top + item.y * photoH;
        const drawSize = Math.max(14, Math.round(item.size * overlayScale));
        const itemRot = item.rotation || 0;
        const itemOpacity = Math.max(0.05, Math.min(1, (item.opacity ?? 100) / 100));

        ctx.save();
        ctx.translate(px, py);
        if (itemRot !== 0) {
          ctx.rotate((itemRot * Math.PI) / 180);
        }
        ctx.save();
        if (item.flipX) {
          ctx.scale(-1, 1);
        }
        ctx.globalAlpha = itemOpacity;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        let boxW = drawSize + 14;
        let boxH = drawSize + 14;

        if (item.kind === "text") {
          ctx.font = `700 ${drawSize}px Inter, system-ui, -apple-system, sans-serif`;
          ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
          ctx.shadowBlur = Math.max(2, Math.round(drawSize * 0.14));
          ctx.fillStyle = item.color;
          ctx.fillText(item.content, 0, 0);
          const measured = ctx.measureText(item.content);
          boxW = Math.max(drawSize, measured.width) + 16;
          boxH = drawSize + 12;
        } else if (item.kind === "sticker" && item.stickerId) {
          const stickerImg = getOrLoadStickerImage(item.stickerId, () =>
            setStickerLoadVersion((v) => v + 1)
          );
          if (stickerImg) {
            ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
            ctx.shadowBlur = Math.max(3, Math.round(drawSize * 0.08));
            ctx.drawImage(
              stickerImg,
              -drawSize / 2,
              -drawSize / 2,
              drawSize,
              drawSize
            );
          }
        } else {
          ctx.font = `${drawSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
          ctx.fillText(item.content, 0, 0);
          const measured = ctx.measureText(item.content);
          boxW = Math.max(drawSize, measured.width) + 14;
          boxH = drawSize + 12;
        }
        ctx.restore();

        if (!forExport) {
          overlayBoxesRef.current.set(item.id, { px, py, boxW, boxH, rotation: itemRot });
        }

        if (!forExport && item.id === selectedOverlayId) {
          const left = -boxW / 2;
          const top = -boxH / 2;
          ctx.shadowColor = "transparent";
          ctx.strokeStyle = "#fb6b6a";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(left, top, boxW, boxH);

          // Top rotation stem + circular handle
          const rotHandleY = top - Math.max(20, Math.min(28, photoW * 0.032));
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(0, top);
          ctx.lineTo(0, rotHandleY);
          ctx.stroke();

          const handleR = Math.max(5, Math.min(7, photoW * 0.008));
          ctx.fillStyle = "#fb6b6a";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, rotHandleY, handleR + 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Corner resize handles
          const corners = [
            [left, top],
            [left + boxW, top],
            [left, top + boxH],
            [left + boxW, top + boxH],
          ];
          for (const [cx, cy] of corners) {
            ctx.fillStyle = "#ffffff";
            ctx.strokeStyle = "#fb6b6a";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, handleR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      if (!forExport) {
        layoutMetricsRef.current = { insets, photoW, photoH };
      }
    },
    [brightness, contrast, saturation, rotation, flipH, strokes, overlays, selectedOverlayId, frameStyle]
  );

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const img = loadedImageRef.current;
    if (!canvas || !img || !imageSrc) return;
    renderCanvasScene(canvas, img, 1000, false);
  }, [imageSrc, imageVersion, stickerLoadVersion, renderCanvasScene]);

  const toNormalizedPhotoPoint = (clientX: number, clientY: number, clampToPhoto = true) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const canvasX = ((clientX - rect.left) / rect.width) * canvas.width;
    const canvasY = ((clientY - rect.top) / rect.height) * canvas.height;
    const { insets, photoW, photoH } = layoutMetricsRef.current;
    const rawNx = (canvasX - insets.left) / Math.max(1, photoW);
    const rawNy = (canvasY - insets.top) / Math.max(1, photoH);
    if (clampToPhoto) {
      return { x: Math.max(0, Math.min(1, rawNx)), y: Math.max(0, Math.min(1, rawNy)) };
    }
    const minNx = -insets.left / Math.max(1, photoW);
    const maxNx = 1 + insets.right / Math.max(1, photoW);
    const minNy = -insets.top / Math.max(1, photoH);
    const maxNy = 1 + insets.bottom / Math.max(1, photoH);
    return {
      x: Math.max(minNx, Math.min(maxNx, rawNx)),
      y: Math.max(minNy, Math.min(maxNy, rawNy)),
    };
  };

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      canvasX: ((clientX - rect.left) / rect.width) * canvas.width,
      canvasY: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const hitRotateHandle = (canvasX: number, canvasY: number, overlayId: string) => {
    const box = overlayBoxesRef.current.get(overlayId);
    if (!box) return null;
    const { lx, ly } = toLocalBoxCoords(canvasX, canvasY, box);
    const stemOffset = Math.max(20, Math.min(28, layoutMetricsRef.current.photoW * 0.032));
    const handleY = -box.boxH / 2 - stemOffset;
    if (Math.hypot(lx, ly - handleY) <= 16) {
      return box;
    }
    return null;
  };

  const hitCornerHandle = (canvasX: number, canvasY: number, overlayId: string) => {
    const box = overlayBoxesRef.current.get(overlayId);
    if (!box) return null;
    const { lx, ly } = toLocalBoxCoords(canvasX, canvasY, box);
    const halfW = box.boxW / 2;
    const halfH = box.boxH / 2;
    const corners = [
      { cx: -halfW, cy: -halfH, cursor: "nwse-resize" },
      { cx: halfW, cy: -halfH, cursor: "nesw-resize" },
      { cx: -halfW, cy: halfH, cursor: "nesw-resize" },
      { cx: halfW, cy: halfH, cursor: "nwse-resize" },
    ];
    for (const c of corners) {
      if (Math.hypot(lx - c.cx, ly - c.cy) <= 16) {
        return { box, cursor: c.cursor };
      }
    }
    return null;
  };

  const isInsideOverlayBox = (
    canvasX: number,
    canvasY: number,
    box: { px: number; py: number; boxW: number; boxH: number; rotation: number }
  ) => {
    const { lx, ly } = toLocalBoxCoords(canvasX, canvasY, box);
    return Math.abs(lx) <= box.boxW / 2 + 6 && Math.abs(ly) <= box.boxH / 2 + 6;
  };

  const updateOverlaySize = (id: string, nextSize: number) => {
    const target = overlays.find((o) => o.id === id);
    if (!target) return;
    const maxS = target.kind === "text" ? 200 : 320;
    const clamped = Math.max(14, Math.min(maxS, Math.round(nextSize)));
    setOverlays((prev) =>
      prev.map((item) => (item.id === id ? { ...item, size: clamped } : item))
    );
    if (target.kind === "text") {
      setTextSize(clamped);
    } else {
      setStickerSize(clamped);
    }
  };

  const updateOverlayProps = (id: string, patch: Partial<CanvasOverlay>) => {
    setOverlays((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const moveOverlayLayer = (id: string, direction: "up" | "down") => {
    setOverlays((prev) => {
      const idx = prev.findIndex((o) => o.id === id);
      if (idx === -1) return prev;
      const targetIdx = direction === "up" ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const duplicateOverlay = (id: string) => {
    const src = overlays.find((o) => o.id === id);
    if (!src) return;
    overlayIdCounterRef.current += 1;
    const copy: CanvasOverlay = {
      ...src,
      id: `${src.kind}-${overlayIdCounterRef.current}`,
      x: Math.min(0.92, src.x + 0.04),
      y: Math.min(0.92, src.y + 0.04),
    };
    setOverlays((prev) => [...prev, copy]);
    setSelectedOverlayId(copy.id);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toNormalizedPhotoPoint(e.clientX, e.clientY, drawingMode);
    const coords = toCanvasCoords(e.clientX, e.clientY);
    if (!pt || !coords) return;

    if (drawingMode) {
      e.currentTarget.setPointerCapture(e.pointerId);
      overlayIdCounterRef.current += 1;
      activeStrokeRef.current = {
        id: `stroke-${overlayIdCounterRef.current}`,
        color: brushColor,
        size: brushSize,
        points: [pt],
      };
      const canvas = canvasRef.current;
      const img = loadedImageRef.current;
      if (canvas && img) renderCanvasScene(canvas, img, 1000, false);
      return;
    }

    // 1. Check rotation & corner resize handles of currently selected overlay first
    if (selectedOverlayId) {
      const hitRotate = hitRotateHandle(coords.canvasX, coords.canvasY, selectedOverlayId);
      if (hitRotate) {
        e.currentTarget.setPointerCapture(e.pointerId);
        rotatingOverlayRef.current = { id: selectedOverlayId };
        setCanvasCursor("grabbing");
        return;
      }

      const hitCorner = hitCornerHandle(coords.canvasX, coords.canvasY, selectedOverlayId);
      const selectedItem = overlays.find((o) => o.id === selectedOverlayId);
      if (hitCorner && selectedItem) {
        e.currentTarget.setPointerCapture(e.pointerId);
        const startDist = Math.max(12, Math.hypot(coords.canvasX - hitCorner.box.px, coords.canvasY - hitCorner.box.py));
        resizingOverlayRef.current = {
          id: selectedItem.id,
          startDist,
          startSize: selectedItem.size,
          kind: selectedItem.kind,
        };
        return;
      }
    }

    // 2. Otherwise check if pointer hit an existing overlay box (top-most first)
    for (let i = overlays.length - 1; i >= 0; i--) {
      const ov = overlays[i];
      const box = overlayBoxesRef.current.get(ov.id);
      if (box && isInsideOverlayBox(coords.canvasX, coords.canvasY, box)) {
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingOverlayIdRef.current = ov.id;
        setSelectedOverlayId(ov.id);
        if (ov.kind === "text") {
          setTextSize(ov.size);
        } else {
          setStickerSize(ov.size);
        }
        return;
      }
    }
    setSelectedOverlayId(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toNormalizedPhotoPoint(e.clientX, e.clientY, drawingMode);
    const coords = toCanvasCoords(e.clientX, e.clientY);
    if (!pt || !coords) return;

    if (drawingMode && activeStrokeRef.current) {
      activeStrokeRef.current.points.push(pt);
      const canvas = canvasRef.current;
      const img = loadedImageRef.current;
      if (canvas && img) renderCanvasScene(canvas, img, 1000, false);
      return;
    }

    if (rotatingOverlayRef.current) {
      const rotId = rotatingOverlayRef.current.id;
      const box = overlayBoxesRef.current.get(rotId);
      if (box) {
        const rawDeg =
          (Math.atan2(coords.canvasY - box.py, coords.canvasX - box.px) * 180) / Math.PI + 90;
        let nextDeg = normalizeDeg(rawDeg);
        if (e.shiftKey) {
          nextDeg = normalizeDeg(Math.round(nextDeg / 15) * 15);
        } else if (Math.abs(nextDeg) <= 3) {
          nextDeg = 0;
        }
        updateOverlayProps(rotId, { rotation: nextDeg });
      }
      return;
    }

    if (resizingOverlayRef.current) {
      const activeResize = resizingOverlayRef.current;
      const box = overlayBoxesRef.current.get(activeResize.id);
      if (box) {
        const curDist = Math.max(8, Math.hypot(coords.canvasX - box.px, coords.canvasY - box.py));
        const maxS = activeResize.kind === "text" ? 200 : 320;
        const nextSize = Math.max(
          14,
          Math.min(maxS, Math.round(activeResize.startSize * (curDist / activeResize.startDist)))
        );
        setOverlays((prev) =>
          prev.map((item) => (item.id === activeResize.id ? { ...item, size: nextSize } : item))
        );
        if (activeResize.kind === "text") {
          setTextSize(nextSize);
        } else {
          setStickerSize(nextSize);
        }
      }
      return;
    }

    if (draggingOverlayIdRef.current) {
      const dragId = draggingOverlayIdRef.current;
      setOverlays((prev) =>
        prev.map((item) => (item.id === dragId ? { ...item, x: pt.x, y: pt.y } : item))
      );
      return;
    }

    // Hover cursor feedback
    if (drawingMode) {
      if (canvasCursor !== "crosshair") setCanvasCursor("crosshair");
      return;
    }
    if (selectedOverlayId) {
      if (hitRotateHandle(coords.canvasX, coords.canvasY, selectedOverlayId)) {
        if (canvasCursor !== "grab") setCanvasCursor("grab");
        return;
      }
      const hitCorner = hitCornerHandle(coords.canvasX, coords.canvasY, selectedOverlayId);
      if (hitCorner) {
        if (canvasCursor !== hitCorner.cursor) setCanvasCursor(hitCorner.cursor);
        return;
      }
    }
    const overAny = overlays.some((ov) => {
      const box = overlayBoxesRef.current.get(ov.id);
      return box ? isInsideOverlayBox(coords.canvasX, coords.canvasY, box) : false;
    });
    const nextCur = overAny ? "move" : "default";
    if (canvasCursor !== nextCur) setCanvasCursor(nextCur);
  };

  const handlePointerUp = () => {
    if (activeStrokeRef.current) {
      const completed = activeStrokeRef.current;
      activeStrokeRef.current = null;
      setStrokes((prev) => [...prev, completed]);
    }
    draggingOverlayIdRef.current = null;
    resizingOverlayRef.current = null;
    rotatingOverlayRef.current = null;
  };

  const handleAddText = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const content = textInput.trim();
    if (!content) return;
    overlayIdCounterRef.current += 1;
    const newItem: CanvasOverlay = {
      id: `text-${overlayIdCounterRef.current}`,
      kind: "text",
      content,
      x: 0.5,
      y: 0.5,
      color: textColor,
      size: textSize,
      rotation: 0,
      opacity: 100,
    };
    setOverlays((prev) => [...prev, newItem]);
    setSelectedOverlayId(newItem.id);
    setTextInput("");
    setDrawingMode(false);
  };

  const handleAddSticker = (sticker: RealisticSticker) => {
    overlayIdCounterRef.current += 1;
    const offset = (overlays.length % 5) * 0.04;
    getOrLoadStickerImage(sticker.id, () => setStickerLoadVersion((v) => v + 1));
    const newItem: CanvasOverlay = {
      id: `sticker-${overlayIdCounterRef.current}`,
      kind: "sticker",
      content: sticker.name,
      stickerId: sticker.id,
      x: Math.min(0.85, 0.44 + offset),
      y: Math.min(0.85, 0.44 + offset),
      color: "#ffffff",
      size: stickerSize,
      rotation: 0,
      flipX: false,
      opacity: 100,
    };
    setOverlays((prev) => [...prev, newItem]);
    setSelectedOverlayId(newItem.id);
    setDrawingMode(false);
  };

  const handleAddCustomBadge = (textValue: string) => {
    const cleaned = textValue.trim();
    if (!cleaned) return;
    overlayIdCounterRef.current += 1;
    const offset = (overlays.length % 5) * 0.04;
    const newItem: CanvasOverlay = {
      id: `badge-${overlayIdCounterRef.current}`,
      kind: "emoji",
      content: cleaned,
      x: Math.min(0.85, 0.44 + offset),
      y: Math.min(0.85, 0.44 + offset),
      color: "#ffffff",
      size: Math.min(120, stickerSize),
      rotation: 0,
      flipX: false,
      opacity: 100,
    };
    setOverlays((prev) => [...prev, newItem]);
    setSelectedOverlayId(newItem.id);
    setEmojiInput("");
    setDrawingMode(false);
  };

  const handleResetAll = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setRotation(0);
    setFlipH(false);
    setStrokes([]);
    setOverlays([]);
    setSelectedOverlayId(null);
    setFrameStyle("none");
  };

  const handleExport = () => {
    const img = loadedImageRef.current;
    if (!img) return;
    const exportCanvas = document.createElement("canvas");
    renderCanvasScene(exportCanvas, img, null, true);
    const a = document.createElement("a");
    a.href = exportCanvas.toDataURL("image/png");
    const base = fileName.replace(/\.[^/.]+$/, "") || "photo";
    a.download = `editshub_${base}_${Date.now()}.png`;
    a.click();
    analytics.track({ action: "tool_export", tool: "photo_editor", category: "image" });
  };

  // Build live list of all applied edit types
  const appliedEdits: Array<{ id: string; label: string; onClear?: () => void }> = [];
  if (brightness !== 100) appliedEdits.push({ id: "brightness", label: `Brightness ${brightness}%`, onClear: () => setBrightness(100) });
  if (contrast !== 100) appliedEdits.push({ id: "contrast", label: `Contrast ${contrast}%`, onClear: () => setContrast(100) });
  if (saturation !== 100) appliedEdits.push({ id: "saturation", label: `Saturation ${saturation}%`, onClear: () => setSaturation(100) });
  if (rotation !== 0) appliedEdits.push({ id: "rotation", label: `Rotated ${rotation}°`, onClear: () => setRotation(0) });
  if (flipH) appliedEdits.push({ id: "flip", label: "Flipped Horiz.", onClear: () => setFlipH(false) });
  if (frameStyle !== "none") {
    const frameName = FRAME_STYLES.find((f) => f.id === frameStyle)?.name || frameStyle;
    appliedEdits.push({ id: "frame", label: `Frame: ${frameName}`, onClear: () => setFrameStyle("none") });
  }
  if (strokes.length > 0) {
    appliedEdits.push({
      id: "strokes",
      label: `Pen (${strokes.length} ${strokes.length === 1 ? "stroke" : "strokes"})`,
      onClear: () => setStrokes([]),
    });
  }
  for (const ov of overlays) {
    const rotSuffix = ov.rotation ? ` (${ov.rotation}°)` : "";
    appliedEdits.push({
      id: ov.id,
      label:
        ov.kind === "text"
          ? `Text: "${ov.content}"${rotSuffix}`
          : ov.kind === "sticker"
            ? `Sticker: ${ov.content}${rotSuffix}`
            : `Badge: ${ov.content}${rotSuffix}`,
      onClear: () => {
        setOverlays((prev) => prev.filter((item) => item.id !== ov.id));
        if (selectedOverlayId === ov.id) setSelectedOverlayId(null);
      },
    });
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5e7eb] dark:border-[#27272a]">
        <div>
          <div className="flex items-center gap-2">
            <Wand2 className="h-5 w-5 text-[#fb6b6a]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[#f4f4f5]">
              Photo Canvas Editor
            </h1>
          </div>
          <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa] mt-0.5">
            Pen sketch, custom text &amp; emojis, photo frames, transforms, and color levels inside canvas memory.
          </p>
        </div>

        {imageSrc && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 text-xs px-3"
            >
              <Upload className="h-3 w-3 mr-1" />
              Change Photo
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleResetAll}
              disabled={appliedEdits.length === 0}
              className="h-8 text-xs px-3"
            >
              <RotateCcw className="h-3 w-3 mr-1" />
              Reset All
            </Button>
            <Button onClick={handleExport} className="h-8 text-xs px-3">
              <Download className="h-3 w-3 mr-1" />
              Export PNG
            </Button>
          </div>
        )}
      </div>

      {!imageSrc ? (
        <Card className="max-w-xl mx-auto p-8 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215]">
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const f = e.dataTransfer.files?.[0];
              if (f) loadFile(f);
            }}
            className={`flex flex-col items-center justify-center p-8 rounded-[6px] border border-dashed cursor-pointer transition-colors text-center ${
              isDraggingFile
                ? "border-[#fb6b6a] bg-[#fb6b6a]/5"
                : "border-[#d1d5db] dark:border-[#3f3f46] hover:border-[#fb6b6a] dark:hover:border-[#fb6b6a] bg-[#fbfbfb] dark:bg-[#18181c]"
            }`}
          >
            <Upload className="h-8 w-8 text-[#fb6b6a] mb-2" />
            <span className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
              Select or drop an image file to edit
            </span>
            <span className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] mt-1">
              Supports JPG, PNG, WebP, AVIF (Zero server transfer)
            </span>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Main Stage (8 cols) */}
          <div className="lg:col-span-8 space-y-3">
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] flex flex-col items-center justify-center min-h-[440px] overflow-hidden">
              <div className="canvas-checkerboard p-2 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a]">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ cursor: drawingMode ? "crosshair" : canvasCursor }}
                  className="max-w-full max-h-[600px] w-auto h-auto rounded-[4px] touch-none"
                />
              </div>
              {(() => {
                const selectedOverlay = selectedOverlayId
                  ? overlays.find((o) => o.id === selectedOverlayId)
                  : undefined;
                return (
                  <div className="mt-2.5 space-y-2 w-full">
                    {selectedOverlay && (
                      <div className="space-y-2.5 p-2.5 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#111827] dark:text-[#f4f4f5] truncate max-w-[190px]">
                            {selectedOverlay.kind === "text"
                              ? `Text: "${selectedOverlay.content}"`
                              : selectedOverlay.content}
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant={selectedOverlay.flipX ? "default" : "outline"}
                              className="h-6 px-1.5 text-[10px]"
                              title="Flip horizontally"
                              onClick={() =>
                                updateOverlayProps(selectedOverlay.id, {
                                  flipX: !selectedOverlay.flipX,
                                })
                              }
                            >
                              <FlipHorizontal2 className="h-3 w-3 mr-1" />
                              Flip
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-6 w-6 p-0"
                              title="Rotate -15°"
                              onClick={() =>
                                updateOverlayProps(selectedOverlay.id, {
                                  rotation: normalizeDeg((selectedOverlay.rotation || 0) - 15),
                                })
                              }
                            >
                              <RotateCcw className="h-3 w-3" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-6 w-6 p-0"
                              title="Rotate +15°"
                              onClick={() =>
                                updateOverlayProps(selectedOverlay.id, {
                                  rotation: normalizeDeg((selectedOverlay.rotation || 0) + 15),
                                })
                              }
                            >
                              <RotateCw className="h-3 w-3" />
                            </Button>
                            {overlays.length > 1 && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-6 w-6 p-0"
                                  title="Send backward"
                                  onClick={() => moveOverlayLayer(selectedOverlay.id, "down")}
                                >
                                  <ArrowDown className="h-3 w-3" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-6 w-6 p-0"
                                  title="Bring forward"
                                  onClick={() => moveOverlayLayer(selectedOverlay.id, "up")}
                                >
                                  <ArrowUp className="h-3 w-3" />
                                </Button>
                              </>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-6 w-6 p-0"
                              title="Duplicate"
                              onClick={() => duplicateOverlay(selectedOverlay.id)}
                            >
                              <Copy className="h-3 w-3" />
                            </Button>
                            <button
                              type="button"
                              onClick={() => {
                                setOverlays((prev) =>
                                  prev.filter((item) => item.id !== selectedOverlay.id)
                                );
                                setSelectedOverlayId(null);
                              }}
                              className="inline-flex items-center gap-1 px-1.5 h-6 text-[11px] text-[#fb6b6a] hover:underline font-medium shrink-0"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {/* Size slider */}
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa] w-10 shrink-0">
                              Size
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-5 w-5 p-0 shrink-0"
                              aria-label="Decrease size"
                              onClick={() =>
                                updateOverlaySize(selectedOverlay.id, selectedOverlay.size - 10)
                              }
                            >
                              <Minus className="h-2.5 w-2.5" />
                            </Button>
                            <Slider
                              value={[selectedOverlay.size]}
                              min={14}
                              max={selectedOverlay.kind === "text" ? 200 : 320}
                              step={1}
                              onValueChange={(v) => updateOverlaySize(selectedOverlay.id, v[0])}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-5 w-5 p-0 shrink-0"
                              aria-label="Increase size"
                              onClick={() =>
                                updateOverlaySize(selectedOverlay.id, selectedOverlay.size + 10)
                              }
                            >
                              <Plus className="h-2.5 w-2.5" />
                            </Button>
                            <span className="font-mono text-[10px] text-[#fb6b6a] w-10 text-right shrink-0">
                              {selectedOverlay.size}px
                            </span>
                          </div>

                          {/* Rotation slider */}
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa] w-10 shrink-0">
                              Angle
                            </span>
                            <Slider
                              value={[selectedOverlay.rotation || 0]}
                              min={-180}
                              max={180}
                              step={1}
                              onValueChange={(v) =>
                                updateOverlayProps(selectedOverlay.id, { rotation: v[0] })
                              }
                            />
                            <button
                              type="button"
                              title="Click to reset rotation to 0°"
                              onClick={() =>
                                updateOverlayProps(selectedOverlay.id, { rotation: 0 })
                              }
                              className="font-mono text-[10px] text-[#fb6b6a] w-10 text-right shrink-0 hover:underline"
                            >
                              {selectedOverlay.rotation || 0}°
                            </button>
                          </div>

                          {/* Opacity slider */}
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa] w-11 shrink-0">
                              Opacity
                            </span>
                            <Slider
                              value={[selectedOverlay.opacity ?? 100]}
                              min={10}
                              max={100}
                              step={1}
                              onValueChange={(v) =>
                                updateOverlayProps(selectedOverlay.id, { opacity: v[0] })
                              }
                            />
                            <span className="font-mono text-[10px] text-[#fb6b6a] w-9 text-right shrink-0">
                              {selectedOverlay.opacity ?? 100}%
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                      {drawingMode
                        ? "Pen active — draw directly on the photo."
                        : overlays.length > 0
                          ? "Tip: Drag any sticker/text to move, drag corners to resize, or drag the top coral handle / use the Angle bar to rotate."
                          : "Use the tools on the right to sketch, add text/stickers, frames, or color levels."}
                    </div>
                  </div>
                );
              })()}
            </Card>

            {/* All Applied Edit Types Overview */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-[#fb6b6a]" />
                  All Active Edits ({appliedEdits.length})
                </span>
                {appliedEdits.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#fb6b6a] transition-colors"
                  >
                    Clear All
                  </button>
                )}
              </div>
              {appliedEdits.length === 0 ? (
                <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                  No edits applied yet. Adjustments, pen strokes, text, emojis, and frames you add will appear here.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {appliedEdits.map((edit) => (
                    <span
                      key={edit.id}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[11px] text-[#111827] dark:text-[#f4f4f5]"
                    >
                      <span>{edit.label}</span>
                      {edit.onClear && (
                        <button
                          type="button"
                          onClick={edit.onClear}
                          aria-label={`Remove ${edit.label}`}
                          className="text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#fb6b6a] transition-colors"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Right Parameters Pane (4 cols) — All Edit Types Shown */}
          <div className="lg:col-span-4 space-y-4">
            {/* 1. Canvas Pen */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#e5e7eb] dark:border-[#27272a]">
                <span className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] flex items-center gap-1.5">
                  <Pencil className="h-3.5 w-3.5 text-[#fb6b6a]" />
                  Canvas Pen
                </span>
                <div className="flex items-center gap-1.5">
                  {strokes.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 text-[10px] px-2"
                      onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                    >
                      <Undo2 className="h-2.5 w-2.5 mr-1" />
                      Undo
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant={drawingMode ? "default" : "outline"}
                    className="h-6 text-[10px] px-2"
                    onClick={() => setDrawingMode((d) => !d)}
                  >
                    {drawingMode ? "Drawing On" : "Enable Pen"}
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#6b7280] dark:text-[#a1a1aa]">
                  <span>Brush Size</span>
                  <span className="font-mono text-[#fb6b6a]">{brushSize}px</span>
                </div>
                <Slider
                  value={[brushSize]}
                  min={1}
                  max={36}
                  step={1}
                  onValueChange={(v) => setBrushSize(v[0])}
                />
              </div>

              <ColorSwatchPicker
                label="Pen Color"
                presets={PEN_COLOR_PRESETS}
                value={brushColor}
                onChange={setBrushColor}
              />
            </Card>

            {/* 2. Text & Emojis */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-3">
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] pb-2 border-b border-[#e5e7eb] dark:border-[#27272a] flex items-center gap-1.5">
                <Type className="h-3.5 w-3.5 text-[#fb6b6a]" />
                <span>Add Text &amp; Emojis</span>
              </div>

              {/* Add Text form */}
              <form onSubmit={handleAddText} className="space-y-2.5">
                <div className="flex gap-1.5">
                  <Input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder="Type text to add on photo..."
                    className="h-8 text-xs"
                  />
                  <Button type="submit" size="sm" className="h-8 px-2.5 text-xs shrink-0" disabled={!textInput.trim()}>
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add
                  </Button>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                    <span>Text Size</span>
                    <span className="font-mono text-[#fb6b6a]">{textSize}px</span>
                  </div>
                  <Slider
                    value={[textSize]}
                    min={14}
                    max={200}
                    step={1}
                    onValueChange={(v) => {
                      const nextSize = v[0];
                      setTextSize(nextSize);
                      if (selectedOverlayId) {
                        setOverlays((prev) =>
                          prev.map((o) =>
                            o.id === selectedOverlayId && o.kind === "text"
                              ? { ...o, size: nextSize }
                              : o
                          )
                        );
                      }
                    }}
                  />
                </div>

                <ColorSwatchPicker
                  label="Text Color"
                  presets={TEXT_COLOR_PRESETS}
                  value={textColor}
                  smallLabel
                  onChange={(c) => {
                    setTextColor(c);
                    if (selectedOverlayId) {
                      setOverlays((prev) =>
                        prev.map((o) =>
                          o.id === selectedOverlayId && o.kind === "text"
                            ? { ...o, color: c }
                            : o
                        )
                      );
                    }
                  }}
                />
              </form>

              {/* Realistic Studio Stickers */}
              <div className="pt-2.5 border-t border-[#e5e7eb] dark:border-[#27272a] space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                  <span className="flex items-center gap-1 font-medium text-[#111827] dark:text-[#f4f4f5]">
                    <Smile className="h-3 w-3 text-[#fb6b6a]" />
                    Realistic Stickers
                  </span>
                  <span className="font-mono text-[#fb6b6a]">{stickerSize}px</span>
                </div>
                <Slider
                  value={[stickerSize]}
                  min={20}
                  max={320}
                  step={1}
                  onValueChange={(v) => {
                    const nextSize = v[0];
                    setStickerSize(nextSize);
                    if (selectedOverlayId) {
                      setOverlays((prev) =>
                        prev.map((o) =>
                          o.id === selectedOverlayId && (o.kind === "sticker" || o.kind === "emoji")
                            ? { ...o, size: nextSize }
                            : o
                        )
                      );
                    }
                  }}
                />
                {/* Sticker Category Filter Pills */}
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setStickerCategory("all")}
                    className={`px-2 py-0.5 rounded-[4px] border text-[10px] font-medium transition-colors ${
                      stickerCategory === "all"
                        ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a]"
                        : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[#6b7280] dark:text-[#a1a1aa] hover:border-[#fb6b6a]/50"
                    }`}
                  >
                    All Stickers ({REALISTIC_STICKERS.length})
                  </button>
                  {STICKER_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setStickerCategory(cat.id)}
                      className={`px-2 py-0.5 rounded-[4px] border text-[10px] font-medium transition-colors ${
                        stickerCategory === cat.id
                          ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a]"
                          : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[#6b7280] dark:text-[#a1a1aa] hover:border-[#fb6b6a]/50"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setStickerCategory("emojis")}
                    className={`px-2 py-0.5 rounded-[4px] border text-[10px] font-medium transition-colors ${
                      stickerCategory === "emojis"
                        ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a]"
                        : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[#6b7280] dark:text-[#a1a1aa] hover:border-[#fb6b6a]/50"
                    }`}
                  >
                    Classic Emojis ({CLASSIC_EMOJIS.length})
                  </button>
                </div>

                {stickerCategory === "emojis" ? (
                  <div className="grid grid-cols-8 gap-1 max-h-56 overflow-y-auto pr-0.5">
                    {CLASSIC_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => handleAddCustomBadge(em)}
                        className="h-7 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] hover:border-[#fb6b6a] hover:scale-105 transition-all text-sm flex items-center justify-center"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                    {(stickerCategory === "all"
                      ? REALISTIC_STICKERS
                      : REALISTIC_STICKERS.filter((s) => s.category === stickerCategory)
                    ).map((sticker) => (
                      <button
                        key={sticker.id}
                        type="button"
                        title={sticker.name}
                        onClick={() => handleAddSticker(sticker)}
                        className="p-1.5 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] hover:border-[#fb6b6a] hover:scale-[1.03] transition-all flex flex-col items-center gap-1"
                      >
                        <NextImage
                          src={getStickerDataUrl(sticker)}
                          alt={sticker.name}
                          width={48}
                          height={48}
                          unoptimized
                          className="w-11 h-11 object-contain pointer-events-none"
                        />
                        <span className="text-[9px] leading-tight text-[#6b7280] dark:text-[#a1a1aa] truncate w-full text-center">
                          {sticker.name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex gap-1.5">
                  <Input
                    type="text"
                    value={emojiInput}
                    onChange={(e) => setEmojiInput(e.target.value)}
                    placeholder="Or paste custom symbol..."
                    className="h-7 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px] shrink-0"
                    disabled={!emojiInput.trim()}
                    onClick={() => handleAddCustomBadge(emojiInput)}
                  >
                    Add
                  </Button>
                </div>
              </div>
            </Card>

            {/* 3. Photo Frames */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-2.5">
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] pb-2 border-b border-[#e5e7eb] dark:border-[#27272a] flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <FrameIcon className="h-3.5 w-3.5 text-[#fb6b6a]" />
                  <span>Photo Frames</span>
                </span>
                <span className="text-[10px] font-mono text-[#6b7280] dark:text-[#a1a1aa]">
                  {FRAME_STYLES.length} styles
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-0.5">
                {FRAME_STYLES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFrameStyle(f.id)}
                    className={`p-2 rounded-[6px] border text-left transition-colors flex items-center gap-2 ${
                      frameStyle === f.id
                        ? "border-[#fb6b6a] bg-[#fb6b6a]/10"
                        : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] hover:border-[#fb6b6a]/50"
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-[3px] border border-[#d1d5db] dark:border-[#3f3f46] shrink-0"
                      style={{ background: f.swatch }}
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#111827] dark:text-[#f4f4f5] truncate">
                        {f.name}
                      </div>
                      <div className="text-[9px] text-[#6b7280] dark:text-[#a1a1aa] truncate">
                        {f.desc}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </Card>

            {/* 4. Color Levels & Orientation */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-4">
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] pb-2 border-b border-[#e5e7eb] dark:border-[#27272a] flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-[#fb6b6a]" />
                <span>Color Levels &amp; Orientation</span>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#6b7280] dark:text-[#a1a1aa]">
                  <span>Brightness</span>
                  <span className="font-mono text-[#fb6b6a]">{brightness}%</span>
                </div>
                <Slider
                  value={[brightness]}
                  min={20}
                  max={200}
                  step={1}
                  onValueChange={(v) => setBrightness(v[0])}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#6b7280] dark:text-[#a1a1aa]">
                  <span>Contrast</span>
                  <span className="font-mono text-[#fb6b6a]">{contrast}%</span>
                </div>
                <Slider
                  value={[contrast]}
                  min={20}
                  max={200}
                  step={1}
                  onValueChange={(v) => setContrast(v[0])}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#6b7280] dark:text-[#a1a1aa]">
                  <span>Saturation</span>
                  <span className="font-mono text-[#fb6b6a]">{saturation}%</span>
                </div>
                <Slider
                  value={[saturation]}
                  min={0}
                  max={200}
                  step={1}
                  onValueChange={(v) => setSaturation(v[0])}
                />
              </div>

              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[#27272a]">
                <span className="text-xs font-medium text-[#6b7280] dark:text-[#a1a1aa] block mb-2">
                  Orientation
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-xs h-7"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                  >
                    <RotateCw className="h-3 w-3 mr-1" />
                    Rotate 90°
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={flipH ? "default" : "outline"}
                    className="text-xs h-7"
                    onClick={() => setFlipH((f) => !f)}
                  >
                    <FlipHorizontal2 className="h-3 w-3 mr-1" />
                    Flip Horiz.
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
