"use client";

import * as React from "react";
import {
  Grid,
  LayoutTemplate,
  Upload,
  Download,
  Trash2,
  RotateCw,
  FlipHorizontal2,
  ArrowLeftRight,
  Shuffle,
  ImagePlus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { Input } from "@/design-system/primitives/input";
import { analytics } from "@/lib/analytics/tracker";
import { downloadCanvasAsBlob } from "@/lib/image/downloadCanvas";
import {
  scheduleToolWorkspaceSave,
  flushToolWorkspaceSave,
  loadToolWorkspace,
  clearToolWorkspace,
} from "@/lib/storage/indexeddb";
import {
  COLLAGE_ASPECT_RATIOS,
  COLLAGE_BG_PALETTE,
  COLLAGE_GRIDS,
  COLLAGE_TEMPLATES,
  type AspectRatioId,
  type CollageTemplatePreset,
  type GridLayoutPreset,
} from "@/lib/image/collagePresets";
import {
  drawSlotBox,
  drawTemplateBackdrop,
  drawTemplateCaption,
  drawTemplateOverlayMotif,
  drawTemplateUnderlayMotif,
  type CollageSlotState,
  type ComputedSlotDraw,
} from "@/lib/image/collageRenderer";

const MAX_SLOTS = 9;

function createEmptySlot(): CollageSlotState {
  return { url: null, zoom: 1, panX: 0, panY: 0, rotateDeg: 0, flipX: false };
}

function GridThumbnailSvg({
  grid,
  active,
}: {
  grid: GridLayoutPreset;
  active: boolean;
}) {
  return (
    <svg viewBox="0 0 60 60" className="w-full h-12">
      <rect
        x="2"
        y="2"
        width="56"
        height="56"
        rx="4"
        fill="none"
        stroke={active ? "#fb6b6a" : "currentColor"}
        strokeOpacity={active ? 1 : 0.25}
        strokeWidth="1.5"
      />
      {grid.slots.map((s, idx) => (
        <rect
          key={idx}
          x={5 + s.x * 50 + 1}
          y={5 + s.y * 50 + 1}
          width={Math.max(2, s.w * 50 - 2)}
          height={Math.max(2, s.h * 50 - 2)}
          rx="1.5"
          fill={active ? "#fb6b6a" : "currentColor"}
          fillOpacity={active ? 0.78 : 0.28}
        />
      ))}
    </svg>
  );
}

function TemplateThumbnailSvg({
  template,
  active,
}: {
  template: CollageTemplatePreset;
  active: boolean;
}) {
  return (
    <svg viewBox="0 0 60 60" className="w-12 h-12 shrink-0 rounded-[5px]">
      <rect
        x="1"
        y="1"
        width="58"
        height="58"
        rx="4"
        fill={template.defaultBg}
        stroke={active ? "#fb6b6a" : "#71717a"}
        strokeOpacity={active ? 1 : 0.35}
        strokeWidth="1.5"
      />
      {(template.motif === "gold-filigree" || template.motif === "museum-border") && (
        <rect
          x="4"
          y="4"
          width="52"
          height="52"
          rx="2"
          fill="none"
          stroke={template.motif === "gold-filigree" ? "#c8a464" : "#94a3b8"}
          strokeWidth="0.9"
          strokeOpacity="0.7"
        />
      )}
      {template.motif === "style-sidebar" && (
        <rect x="30" y="1" width="29" height="58" rx="3" fill="#09090b" />
      )}
      {template.slots.map((s, idx) => (
        <g
          key={idx}
          transform={`translate(${s.cx * 60}, ${s.cy * 60}) rotate(${s.rotateDeg})`}
        >
          {s.frameStyle === "torn-heart" ? (
            <path
              d="M0 7 C-9 1 -8 -8 0 -3 C8 -8 9 1 0 7 Z"
              fill="#fb7185"
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          ) : s.frameStyle === "torn-star" ? (
            <polygon
              points="0,-9 2.5,-3 9,-3 4,1 6,8 0,4 -6,8 -4,1 -9,-3 -2.5,-3"
              fill="#eab308"
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          ) : (
            <rect
              x={(-s.w * 54) / 2}
              y={(-s.h * 54) / 2}
              width={s.w * 54}
              height={s.h * 54}
              rx={s.frameStyle === "arched" ? 8 : s.frameStyle === "bleed" ? 0 : 2}
              fill={
                s.frameStyle === "polaroid-dark"
                  ? "#18181c"
                  : s.frameStyle === "ornate-lilac"
                    ? "#c084ac"
                    : s.frameStyle === "ornate-crimson"
                      ? "#88293b"
                      : s.frameStyle === "gallery-mat"
                        ? "#cbd5e1"
                        : "#94a3b8"
              }
              fillOpacity={s.frameStyle === "polaroid-dark" ? 0.95 : 0.72}
              stroke={
                s.frameStyle === "gold-hairline" ||
                s.frameStyle === "arched" ||
                s.frameStyle.startsWith("ornate")
                  ? "#d4af37"
                  : "#ffffff"
              }
              strokeWidth={
                s.frameStyle.startsWith("polaroid") ||
                s.frameStyle === "gallery-mat" ||
                s.frameStyle.startsWith("ornate")
                  ? 1.8
                  : s.frameStyle === "bleed"
                    ? 0.5
                    : 0.9
              }
            />
          )}
          {s.attachment?.startsWith("pin") && (
            <circle
              cx="0"
              cy={(-s.h * 54) / 2 + 2.5}
              r="1.8"
              fill={s.attachment === "pin-coral" ? "#fb6b6a" : "#eab308"}
            />
          )}
        </g>
      ))}
      {template.motif === "ticket-scrapbook" && (
        <>
          <rect x="6" y="12" width="14" height="8" rx="1" transform="rotate(-10 13 16)" fill="#9cc2ff" />
          <rect x="33" y="15" width="18" height="12" rx="1" transform="rotate(-10 42 21)" fill="#fbcfe8" />
          <rect x="20" y="46" width="18" height="7" rx="1" transform="rotate(-9 29 49)" fill="#a7f3d0" />
        </>
      )}
      {template.motif === "gingham-picnic" && (
        <>
          <rect x="1" y="1" width="58" height="5" fill="#fb7185" fillOpacity="0.65" />
          <rect x="1" y="54" width="58" height="5" fill="#fb7185" fillOpacity="0.65" />
        </>
      )}
    </svg>
  );
}

export default function MakeCollagePage() {
  const [mode, setMode] = React.useState<"grid" | "template">("grid");
  const [aspectRatioId, setAspectRatioId] = React.useState<AspectRatioId>("1:1");
  const [selectedGridId, setSelectedGridId] = React.useState<string>("bento-2-3");
  const [selectedTemplateId, setSelectedTemplateId] = React.useState<string>("our-memories");
  const [templateCaption, setTemplateCaption] = React.useState<string>("Our memories");
  const [templateSubCaption, setTemplateSubCaption] = React.useState<string>("COLLAGE • STUDIO EDITION");

  const [slots, setSlots] = React.useState<CollageSlotState[]>(() =>
    Array.from({ length: MAX_SLOTS }, () => createEmptySlot())
  );
  const [selectedSlotIndex, setSelectedSlotIndex] = React.useState<number | null>(null);
  const [swapSourceIndex, setSwapSourceIndex] = React.useState<number | null>(null);

  const [spacing, setSpacing] = React.useState(14);
  const [outerMargin, setOuterMargin] = React.useState(18);
  const [borderRadius, setBorderRadius] = React.useState(8);
  const [bgColor, setBgColor] = React.useState("#7ea1d5");
  const [exportFormat, setExportFormat] = React.useState<"png" | "jpeg">("png");
  const [isDraggingOverStage, setIsDraggingOverStage] = React.useState(false);
  const [imageLoadVersion, setImageLoadVersion] = React.useState(0);

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const batchFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const singleSlotInputRef = React.useRef<HTMLInputElement | null>(null);
  const pendingSlotTargetRef = React.useRef<number>(0);
  const imageCacheRef = React.useRef<Map<string, HTMLImageElement>>(new Map());
  const fileByUrlRef = React.useRef<Map<string, File>>(new Map());
  const objectUrlsRef = React.useRef<Set<string>>(new Set());
  const hasRestoredRef = React.useRef(false);
  const slotRectsRef = React.useRef<ComputedSlotDraw[]>([]);
  const draggingPanRef = React.useRef<{
    slotIndex: number;
    startCanvasX: number;
    startCanvasY: number;
    startPanX: number;
    startPanY: number;
    boxW: number;
    boxH: number;
    moved: boolean;
  } | null>(null);

  const activeAspect = React.useMemo(
    () => COLLAGE_ASPECT_RATIOS.find((a) => a.id === aspectRatioId) || COLLAGE_ASPECT_RATIOS[0],
    [aspectRatioId]
  );

  const activeGrid = React.useMemo(
    () => COLLAGE_GRIDS.find((g) => g.id === selectedGridId) || COLLAGE_GRIDS[0],
    [selectedGridId]
  );

  const activeTemplate = React.useMemo(
    () => COLLAGE_TEMPLATES.find((t) => t.id === selectedTemplateId) || COLLAGE_TEMPLATES[0],
    [selectedTemplateId]
  );

  const activeSlotCount = mode === "grid" ? activeGrid.slots.length : activeTemplate.slots.length;
  const filledCount = React.useMemo(
    () => slots.slice(0, activeSlotCount).filter((s) => Boolean(s.url)).length,
    [slots, activeSlotCount]
  );

  React.useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const registerImageUrl = React.useCallback((file: File): string | null => {
    if (!file.type.startsWith("image/") && !/\.(jpe?g|png|webp|avif|gif)$/i.test(file.name)) {
      return null;
    }
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.add(url);
    fileByUrlRef.current.set(url, file);
    const img = new Image();
    img.onload = () => setImageLoadVersion((v) => v + 1);
    img.src = url;
    imageCacheRef.current.set(url, img);
    return url;
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("make-collage", projectId).then((ws) => {
      if (cancelled) return;
      if (ws && ws.files.length > 0) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        if (st.mode === "grid" || st.mode === "template") setMode(st.mode);
        if (typeof st.aspectRatioId === "string") setAspectRatioId(st.aspectRatioId as AspectRatioId);
        if (typeof st.selectedGridId === "string") setSelectedGridId(st.selectedGridId);
        if (typeof st.selectedTemplateId === "string") setSelectedTemplateId(st.selectedTemplateId);
        if (typeof st.templateCaption === "string") setTemplateCaption(st.templateCaption);
        if (typeof st.templateSubCaption === "string") setTemplateSubCaption(st.templateSubCaption);
        if (typeof st.spacing === "number") setSpacing(st.spacing);
        if (typeof st.outerMargin === "number") setOuterMargin(st.outerMargin);
        if (typeof st.borderRadius === "number") setBorderRadius(st.borderRadius);
        if (typeof st.bgColor === "string") setBgColor(st.bgColor);

        const nextSlots = Array.from({ length: MAX_SLOTS }, () => createEmptySlot());
        ws.files.forEach((entry, i) => {
          const slotIdx =
            typeof entry.meta?.slotIndex === "number" ? entry.meta.slotIndex : i;
          if (slotIdx >= 0 && slotIdx < MAX_SLOTS) {
            const url = registerImageUrl(entry.file);
            if (url) {
              nextSlots[slotIdx] = {
                url,
                zoom: typeof entry.meta?.zoom === "number" ? entry.meta.zoom : 1,
                panX: typeof entry.meta?.panX === "number" ? entry.meta.panX : 0,
                panY: typeof entry.meta?.panY === "number" ? entry.meta.panY : 0,
                rotateDeg: typeof entry.meta?.rotateDeg === "number" ? entry.meta.rotateDeg : 0,
                flipX: Boolean(entry.meta?.flipX),
              };
            }
          }
        });
        setSlots(nextSlots);
      }
      hasRestoredRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [registerImageUrl]);

  const slotsSignature = slots.map((s) => `${s.url || ""}:${s.zoom}:${s.rotateDeg}:${s.flipX}`).join("|");
  React.useEffect(() => {
    if (!hasRestoredRef.current) return;
    const filesToSave = slots
      .map((s, slotIndex) => {
        if (!s.url) return null;
        const file = fileByUrlRef.current.get(s.url);
        if (!file) return null;
        return {
          id: `slot_${slotIndex}`,
          file,
          meta: {
            slotIndex,
            zoom: s.zoom,
            panX: s.panX,
            panY: s.panY,
            rotateDeg: s.rotateDeg,
            flipX: s.flipX,
          },
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (filesToSave.length === 0) return;

    scheduleToolWorkspaceSave(
      {
        toolId: "make-collage",
        toolName: "Collage Maker",
        category: "image",
        type: "collage",
        route: "/creative/make-collage",
        files: filesToSave,
        state: {
          mode,
          aspectRatioId,
          selectedGridId,
          selectedTemplateId,
          templateCaption,
          templateSubCaption,
          spacing,
          outerMargin,
          borderRadius,
          bgColor,
        },
      },
      240
    );
    return () => {
      flushToolWorkspaceSave("make-collage");
    };
  }, [
    slotsSignature,
    slots,
    mode,
    aspectRatioId,
    selectedGridId,
    selectedTemplateId,
    templateCaption,
    templateSubCaption,
    spacing,
    outerMargin,
    borderRadius,
    bgColor,
  ]);

  const handleBatchFiles = (files: FileList | File[]) => {
    const validUrls = Array.from(files)
      .map(registerImageUrl)
      .filter((u): u is string => Boolean(u));
    if (validUrls.length === 0) return;

    analytics.track({ action: "tool_open", tool: "make_collage", category: "image" });
    setSlots((prev) => {
      const next = [...prev];
      let urlCursor = 0;
      for (let i = 0; i < next.length && urlCursor < validUrls.length; i++) {
        if (!next[i].url) {
          next[i] = { ...createEmptySlot(), url: validUrls[urlCursor++] };
        }
      }
      // If all visible slots were already full, overwrite from slot 0
      for (let i = 0; i < next.length && urlCursor < validUrls.length; i++) {
        const oldUrl = next[i].url;
        if (oldUrl) {
          URL.revokeObjectURL(oldUrl);
          objectUrlsRef.current.delete(oldUrl);
          imageCacheRef.current.delete(oldUrl);
        }
        next[i] = { ...createEmptySlot(), url: validUrls[urlCursor++] };
      }
      return next;
    });
  };

  const handleSingleSlotFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const url = registerImageUrl(file);
    if (!url) return;

    const targetIdx = pendingSlotTargetRef.current;
    analytics.track({ action: "tool_open", tool: "make_collage", category: "image" });
    setSlots((prev) => {
      const next = [...prev];
      const oldUrl = next[targetIdx]?.url;
      if (oldUrl) {
        URL.revokeObjectURL(oldUrl);
        objectUrlsRef.current.delete(oldUrl);
        imageCacheRef.current.delete(oldUrl);
      }
      next[targetIdx] = { ...createEmptySlot(), url };
      return next;
    });
    setSelectedSlotIndex(targetIdx);
  };

  const handleSelectTemplate = (template: CollageTemplatePreset) => {
    setMode("template");
    setSelectedTemplateId(template.id);
    setBgColor(template.defaultBg);
    setTemplateCaption(template.defaultCaption);
    setTemplateSubCaption(template.defaultSubCaption ?? "");
    setSwapSourceIndex(null);
  };

  const computeSlots = React.useCallback(
    (canvasW: number, canvasH: number): ComputedSlotDraw[] => {
      if (mode === "grid") {
        const innerW = Math.max(40, canvasW - outerMargin * 2);
        const innerH = Math.max(40, canvasH - outerMargin * 2);
        const halfGap = spacing / 2;
        return activeGrid.slots.map((rect, index) => {
          const leftInset = rect.x > 0.001 ? halfGap : 0;
          const rightInset = rect.x + rect.w < 0.999 ? halfGap : 0;
          const topInset = rect.y > 0.001 ? halfGap : 0;
          const bottomInset = rect.y + rect.h < 0.999 ? halfGap : 0;

          const x = outerMargin + rect.x * innerW + leftInset;
          const y = outerMargin + rect.y * innerH + topInset;
          const w = Math.max(16, rect.w * innerW - leftInset - rightInset);
          const h = Math.max(16, rect.h * innerH - topInset - bottomInset);
          return {
            index,
            cx: x + w / 2,
            cy: y + h / 2,
            w,
            h,
            rotateDeg: 0,
            frameStyle: "clean",
          };
        });
      }

      const scaleFactor = Math.max(0.84, 1 - outerMargin * 0.003);
      return activeTemplate.slots.map((spec, index) => {
        const isBleed = spec.frameStyle === "bleed";
        const w = Math.max(24, isBleed ? spec.w * canvasW : spec.w * canvasW * scaleFactor - spacing * 0.35);
        const h = Math.max(24, isBleed ? spec.h * canvasH : spec.h * canvasH * scaleFactor - spacing * 0.35);
        return {
          index,
          cx: spec.cx * canvasW,
          cy: spec.cy * canvasH,
          w,
          h,
          rotateDeg: spec.rotateDeg,
          frameStyle: spec.frameStyle,
          attachment: spec.attachment,
          label: spec.label,
        };
      });
    },
    [mode, activeGrid, activeTemplate, outerMargin, spacing]
  );

  const renderCollage = React.useCallback(
    (targetCanvas: HTMLCanvasElement, forExport: boolean) => {
      const ctx = targetCanvas.getContext("2d");
      if (!ctx) return;

      const scale = forExport ? 1 : 0.72;
      const w = Math.round(activeAspect.width * scale);
      const h = Math.round(activeAspect.height * scale);

      targetCanvas.width = w;
      targetCanvas.height = h;

      drawTemplateBackdrop(ctx, mode === "template" ? activeTemplate : null, bgColor, w, h);

      if (mode === "template") {
        drawTemplateUnderlayMotif(ctx, activeTemplate, templateCaption, templateSubCaption, w, h);
      }

      const computed = computeSlots(w, h);
      if (!forExport) {
        slotRectsRef.current = computed;
      }

      const scaledRadius = borderRadius * scale;
      for (const spec of computed) {
        const slot = slots[spec.index] || createEmptySlot();
        const img = slot.url ? imageCacheRef.current.get(slot.url) ?? null : null;
        drawSlotBox(
          ctx,
          spec,
          slot,
          img,
          scaledRadius,
          selectedSlotIndex === spec.index,
          swapSourceIndex === spec.index,
          forExport,
          w,
          { before: templateCaption, after: templateSubCaption }
        );
      }

      if (mode === "template") {
        drawTemplateOverlayMotif(ctx, activeTemplate, templateCaption, templateSubCaption, w, h);
        drawTemplateCaption(ctx, activeTemplate, templateCaption, templateSubCaption, w, h);
      }
    },
    [
      activeAspect,
      bgColor,
      mode,
      activeTemplate,
      templateCaption,
      templateSubCaption,
      computeSlots,
      borderRadius,
      slots,
      selectedSlotIndex,
      swapSourceIndex,
    ]
  );

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderCollage(canvas, false);
  }, [renderCollage, imageLoadVersion]);

  const toCanvasPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const hitTestSlot = (canvasX: number, canvasY: number): ComputedSlotDraw | null => {
    for (let i = slotRectsRef.current.length - 1; i >= 0; i--) {
      const s = slotRectsRef.current[i];
      const dx = canvasX - s.cx;
      const dy = canvasY - s.cy;
      const rad = (-s.rotateDeg * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      if (Math.abs(lx) <= s.w / 2 && Math.abs(ly) <= s.h / 2) {
        return s;
      }
    }
    return null;
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasPoint(e.clientX, e.clientY);
    if (!pt) return;
    const hit = hitTestSlot(pt.x, pt.y);
    if (!hit) {
      setSelectedSlotIndex(null);
      setSwapSourceIndex(null);
      return;
    }

    if (swapSourceIndex !== null) {
      if (swapSourceIndex !== hit.index) {
        setSlots((prev) => {
          const next = [...prev];
          const tmp = next[swapSourceIndex];
          next[swapSourceIndex] = next[hit.index];
          next[hit.index] = tmp;
          return next;
        });
        setSelectedSlotIndex(hit.index);
      }
      setSwapSourceIndex(null);
      return;
    }

    const slot = slots[hit.index];
    setSelectedSlotIndex(hit.index);

    if (!slot?.url) {
      pendingSlotTargetRef.current = hit.index;
      singleSlotInputRef.current?.click();
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    draggingPanRef.current = {
      slotIndex: hit.index,
      startCanvasX: pt.x,
      startCanvasY: pt.y,
      startPanX: slot.panX,
      startPanY: slot.panY,
      boxW: hit.w,
      boxH: hit.h,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const activeDrag = draggingPanRef.current;
    if (!activeDrag) return;
    const pt = toCanvasPoint(e.clientX, e.clientY);
    if (!pt) return;

    const dx = pt.x - activeDrag.startCanvasX;
    const dy = pt.y - activeDrag.startCanvasY;
    if (Math.hypot(dx, dy) > 3) {
      activeDrag.moved = true;
    }

    const sensX = (dx / Math.max(40, activeDrag.boxW)) * 2.2;
    const sensY = (dy / Math.max(40, activeDrag.boxH)) * 2.2;

    setSlots((prev) =>
      prev.map((item, idx) =>
        idx === activeDrag.slotIndex
          ? {
              ...item,
              panX: Math.max(-1, Math.min(1, activeDrag.startPanX + sensX)),
              panY: Math.max(-1, Math.min(1, activeDrag.startPanY + sensY)),
            }
          : item
      )
    );
  };

  const handleCanvasPointerUp = () => {
    draggingPanRef.current = null;
  };

  const updateSelectedSlot = (patch: Partial<CollageSlotState>) => {
    if (selectedSlotIndex === null) return;
    setSlots((prev) =>
      prev.map((item, idx) => (idx === selectedSlotIndex ? { ...item, ...patch } : item))
    );
  };

  const clearSlot = (idx: number) => {
    setSlots((prev) => {
      const next = [...prev];
      const oldUrl = next[idx]?.url;
      if (oldUrl) {
        URL.revokeObjectURL(oldUrl);
        objectUrlsRef.current.delete(oldUrl);
        imageCacheRef.current.delete(oldUrl);
      }
      next[idx] = createEmptySlot();
      return next;
    });
    if (swapSourceIndex === idx) setSwapSourceIndex(null);
  };

  const handleShuffleFilled = () => {
    setSlots((prev) => {
      const next = [...prev];
      const filledIndices = next
        .slice(0, activeSlotCount)
        .map((s, idx) => (s.url ? idx : -1))
        .filter((idx) => idx !== -1);
      if (filledIndices.length < 2) return prev;
      for (let i = filledIndices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const a = filledIndices[i];
        const b = filledIndices[j];
        const tmp = next[a];
        next[a] = next[b];
        next[b] = tmp;
      }
      return next;
    });
  };

  const handleClearAll = () => {
    objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    objectUrlsRef.current.clear();
    fileByUrlRef.current.clear();
    imageCacheRef.current.clear();
    setSlots(Array.from({ length: MAX_SLOTS }, () => createEmptySlot()));
    setSelectedSlotIndex(null);
    setSwapSourceIndex(null);
    void clearToolWorkspace("make-collage");
  };

  const handleExport = () => {
    const exportCanvas = document.createElement("canvas");
    renderCollage(exportCanvas, true);
    const mime = exportFormat === "png" ? "image/png" : "image/jpeg";
    downloadCanvasAsBlob(
      exportCanvas,
      mime,
      `editshub_collage_${activeAspect.id.replace(":", "x")}_${Date.now()}.${
        exportFormat === "png" ? "png" : "jpg"
      }`,
      exportFormat === "png" ? undefined : 0.95
    );
    analytics.track({ action: "tool_export", tool: "make_collage", category: "image" });
  };

  const selectedSlot =
    selectedSlotIndex !== null && selectedSlotIndex < activeSlotCount
      ? slots[selectedSlotIndex]
      : null;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 space-y-4">
      <input
        ref={batchFileInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          if (e.target.files) handleBatchFiles(e.target.files);
          e.target.value = "";
        }}
        className="hidden"
      />
      <input
        ref={singleSlotInputRef}
        type="file"
        accept="image/*"
        onChange={handleSingleSlotFile}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5e7eb] dark:border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <Grid className="h-5 w-5 text-[#fb6b6a]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
              Photo Collage Maker
            </h1>
          </div>
          <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
            Choose Grid or Scrapbook Templates, pick aspect ratios, drop photos into slots, pan/zoom crops, and export in HD.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => batchFileInputRef.current?.click()}
            className="h-8 text-xs px-3"
          >
            <Upload className="h-3 w-3 mr-1.5" />
            Add Photos ({filledCount}/{activeSlotCount})
          </Button>
          {filledCount >= 2 && (
            <Button
              type="button"
              variant="outline"
              onClick={handleShuffleFilled}
              className="h-8 text-xs px-3"
            >
              <Shuffle className="h-3 w-3 mr-1.5" />
              Shuffle
            </Button>
          )}
          <div className="flex items-center border border-[#e5e7eb] dark:border-[var(--border)] rounded-[6px] overflow-hidden h-8">
            {(["png", "jpeg"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setExportFormat(fmt)}
                className={`px-2 h-full text-[10px] font-mono uppercase transition-colors ${
                  exportFormat === fmt
                    ? "bg-[#fb6b6a]/15 text-[#fb6b6a] font-semibold"
                    : "text-[#6b7280] dark:text-[var(--text-muted)] hover:bg-[#fbfbfb] dark:hover:bg-[var(--bg-elevated)]"
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
          <Button
            type="button"
            onClick={handleExport}
            disabled={filledCount === 0}
            className="h-8 text-xs px-3"
          >
            <Download className="h-3 w-3 mr-1.5" />
            Export Collage
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Interactive Canvas Stage (8 cols) */}
        <div className="lg:col-span-8 space-y-3">
          <Card
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOverStage(true);
            }}
            onDragLeave={() => setIsDraggingOverStage(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingOverStage(false);
              if (e.dataTransfer.files?.length) {
                handleBatchFiles(e.dataTransfer.files);
              }
            }}
            className={`p-4 border bg-white dark:bg-[var(--bg-card)] flex flex-col items-center justify-center min-h-[480px] transition-colors ${
              isDraggingOverStage
                ? "border-[#fb6b6a] bg-[#fb6b6a]/5"
                : "border-[#e5e7eb] dark:border-[var(--border)]"
            }`}
          >
            <div className="canvas-checkerboard p-2 rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)]">
              <canvas
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                className="max-w-full max-h-[580px] w-auto h-auto rounded-[4px] cursor-pointer touch-none"
              />
            </div>

            {/* Selected Slot Quick Crop & Transform Bar */}
            <div className="mt-3 w-full space-y-2">
              {selectedSlotIndex !== null && selectedSlotIndex < activeSlotCount && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-[6px] border glass-subtle">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                      Slot {selectedSlotIndex + 1}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[10px]"
                      onClick={() => {
                        pendingSlotTargetRef.current = selectedSlotIndex;
                        singleSlotInputRef.current?.click();
                      }}
                    >
                      <ImagePlus className="h-3 w-3 mr-1" />
                      {selectedSlot?.url ? "Replace" : "Add Photo"}
                    </Button>
                    {selectedSlot?.url && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant={swapSourceIndex === selectedSlotIndex ? "default" : "outline"}
                          className="h-6 px-2 text-[10px]"
                          onClick={() =>
                            setSwapSourceIndex((prev) =>
                              prev === selectedSlotIndex ? null : selectedSlotIndex
                            )
                          }
                        >
                          <ArrowLeftRight className="h-3 w-3 mr-1" />
                          {swapSourceIndex === selectedSlotIndex ? "Pick 2nd Slot..." : "Swap"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 w-6 p-0"
                          title="Rotate 90°"
                          onClick={() =>
                            updateSelectedSlot({
                              rotateDeg: ((selectedSlot.rotateDeg || 0) + 90) % 360,
                            })
                          }
                        >
                          <RotateCw className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={selectedSlot.flipX ? "default" : "outline"}
                          className="h-6 w-6 p-0"
                          title="Flip horizontally"
                          onClick={() => updateSelectedSlot({ flipX: !selectedSlot.flipX })}
                        >
                          <FlipHorizontal2 className="h-3 w-3" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 w-6 p-0"
                          title="Reset pan & zoom"
                          onClick={() =>
                            updateSelectedSlot({ zoom: 1, panX: 0, panY: 0, rotateDeg: 0, flipX: false })
                          }
                        >
                          <RotateCcw className="h-3 w-3" />
                        </Button>
                      </>
                    )}
                  </div>

                  {selectedSlot?.url && (
                    <div className="flex items-center gap-2 flex-1 min-w-[170px] max-w-xs">
                      <span className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] shrink-0">
                        Zoom
                      </span>
                      <Slider
                        value={[Math.round(selectedSlot.zoom * 100)]}
                        min={100}
                        max={250}
                        step={5}
                        onValueChange={(v) => updateSelectedSlot({ zoom: v[0] / 100 })}
                      />
                      <span className="font-mono text-[10px] text-[#fb6b6a] w-9 text-right shrink-0">
                        {Math.round(selectedSlot.zoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => clearSlot(selectedSlotIndex)}
                        className="text-[11px] text-[#fb6b6a] hover:underline font-medium shrink-0 inline-flex items-center gap-1"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
                <span>
                  {swapSourceIndex !== null
                    ? `Swap active for Slot ${swapSourceIndex + 1} — click any destination slot.`
                    : "Click any '+ Photo' cell to upload directly, drag multiple files onto canvas, or drag a photo inside its cell to pan."}
                </span>
                <span className="font-mono text-[10px]">
                  {activeAspect.width} × {activeAspect.height}px
                </span>
              </div>
            </div>
          </Card>
        </div>

        {/* Right Controls Panel (4 cols) — Grid | Template + Aspect Ratios + Styling */}
        <div className="lg:col-span-4 space-y-4">
          {/* 1. Grid / Template Tabs + Aspect Ratios + Layout Thumbnails */}
          <Card className="p-4 glass-card space-y-4">
            {/* Top Mode Switcher: Grid | Template */}
            <div className="grid grid-cols-2 border-b border-[#e5e7eb] dark:border-[var(--border)]">
              <button
                type="button"
                onClick={() => {
                  setMode("grid");
                  setSwapSourceIndex(null);
                }}
                className={`pb-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                  mode === "grid"
                    ? "border-[#fb6b6a] text-[#111827] dark:text-[var(--text-primary)]"
                    : "border-transparent text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("template");
                  setSwapSourceIndex(null);
                }}
                className={`pb-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                  mode === "template"
                    ? "border-[#fb6b6a] text-[#111827] dark:text-[var(--text-primary)]"
                    : "border-transparent text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                }`}
              >
                <LayoutTemplate className="h-3.5 w-3.5" />
                <span>Template</span>
              </button>
            </div>

            {/* Aspect Ratio Selector Strip (1:1, 4:5, 9:16, 16:9, 2:3, 3:4) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                <span>Aspect Ratio</span>
                {filledCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-[10px] text-[#fb6b6a] hover:underline"
                  >
                    Clear All Photos
                  </button>
                )}
              </div>
              <div className="grid grid-cols-6 gap-1">
                {COLLAGE_ASPECT_RATIOS.map((ratio) => {
                  const active = aspectRatioId === ratio.id;
                  return (
                    <button
                      key={ratio.id}
                      type="button"
                      onClick={() => setAspectRatioId(ratio.id)}
                      className={`py-1.5 px-1 rounded-[6px] border flex flex-col items-center justify-center gap-1 transition-colors ${
                        active
                          ? "border-[#fb6b6a] bg-[#fb6b6a]/12 text-[#fb6b6a]"
                          : "glass-subtle text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a]/50"
                      }`}
                    >
                      <span
                        className={`block rounded-[2px] border ${
                          active
                            ? "border-[#fb6b6a] bg-[#fb6b6a]/25"
                            : "border-current/40 bg-current/10"
                        }`}
                        style={{ width: `${ratio.iconW}px`, height: `${ratio.iconH}px` }}
                      />
                      <span className="text-[9px] font-mono leading-none">{ratio.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layout Selector: Visual Grids OR Aesthetic Scrapbook Templates */}
            {mode === "grid" ? (
              <div className="space-y-1.5">
                <span className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] block">
                  Grid Layouts ({COLLAGE_GRIDS.length})
                </span>
                <div className="grid grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-0.5">
                  {COLLAGE_GRIDS.map((grid) => {
                    const active = selectedGridId === grid.id;
                    return (
                      <button
                        key={grid.id}
                        type="button"
                        title={grid.name}
                        onClick={() => {
                          setSelectedGridId(grid.id);
                          setSwapSourceIndex(null);
                        }}
                        className={`p-1.5 rounded-[6px] border transition-all flex flex-col items-center gap-1 ${
                          active
                            ? "border-[#fb6b6a] bg-[#fb6b6a]/10 text-[#111827] dark:text-[var(--text-primary)]"
                            : "glass-subtle text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a]/50"
                        }`}
                      >
                        <GridThumbnailSvg grid={grid} active={active} />
                        <span className="text-[9px] truncate w-full text-center font-medium">
                          {grid.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <span className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-[#fb6b6a]" />
                    Scrapbook &amp; Studio Templates ({COLLAGE_TEMPLATES.length})
                  </span>
                  <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                    {COLLAGE_TEMPLATES.map((tpl) => {
                      const active = selectedTemplateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleSelectTemplate(tpl)}
                          className={`p-2 rounded-[6px] border text-left flex items-center gap-2.5 transition-all ${
                            active
                              ? "border-[#fb6b6a] bg-[#fb6b6a]/10"
                              : "glass-subtle hover:border-[#fb6b6a]/50"
                          }`}
                        >
                          <TemplateThumbnailSvg template={tpl} active={active} />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] truncate">
                              {tpl.name}
                            </div>
                            <div className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                              {tpl.subtitle} • {tpl.slots.length} photos
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                  <div className="space-y-1">
                    <span className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] block">
                      Primary Headline Text
                    </span>
                    <Input
                      type="text"
                      value={templateCaption}
                      onChange={(e) => setTemplateCaption(e.target.value)}
                      placeholder="Primary headline (leave empty to hide)..."
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] block">
                      Secondary Subtitle Text
                    </span>
                    <Input
                      type="text"
                      value={templateSubCaption}
                      onChange={(e) => setTemplateSubCaption(e.target.value)}
                      placeholder="Secondary subtitle / plaque (leave empty to hide)..."
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* 2. Border, Spacing, Corner Radius & Frame Color */}
          <Card className="p-4 glass-card space-y-3">
            <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] pb-2 border-b border-[#e5e7eb] dark:border-[var(--border)]">
              Spacing &amp; Frame Style
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                <span>Tile Gap</span>
                <span className="font-mono text-[#fb6b6a]">{spacing}px</span>
              </div>
              <Slider
                value={[spacing]}
                min={0}
                max={40}
                step={2}
                onValueChange={(v) => setSpacing(v[0])}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                <span>Outer Border</span>
                <span className="font-mono text-[#fb6b6a]">{outerMargin}px</span>
              </div>
              <Slider
                value={[outerMargin]}
                min={0}
                max={48}
                step={2}
                onValueChange={(v) => setOuterMargin(v[0])}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                <span>Corner Radius</span>
                <span className="font-mono text-[#fb6b6a]">{borderRadius}px</span>
              </div>
              <Slider
                value={[borderRadius]}
                min={0}
                max={36}
                step={2}
                onValueChange={(v) => setBorderRadius(v[0])}
              />
            </div>

            <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                <span>Frame &amp; Backdrop Color</span>
                <span className="font-mono text-[10px] uppercase">{bgColor}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {COLLAGE_BG_PALETTE.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.label}
                    aria-label={swatch.label}
                    onClick={() => setBgColor(swatch.hex)}
                    className={`h-6 w-6 rounded-[4px] border transition-transform ${
                      bgColor.toLowerCase() === swatch.hex.toLowerCase()
                        ? "border-[#111827] dark:border-white ring-1 ring-[#fb6b6a] scale-110"
                        : "border-[#d1d5db] dark:border-[var(--border)]"
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
                <label
                  title="Pick custom frame color"
                  className="h-6 px-2 rounded-[4px] border glass-subtle text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] inline-flex items-center cursor-pointer hover:border-[#fb6b6a]"
                >
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    className="sr-only"
                  />
                  Custom
                </label>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
