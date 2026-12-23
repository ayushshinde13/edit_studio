"use client";

import React from "react";
import { Check, Layers, PanelRightClose, Play } from "lucide-react";
import { VIDEO_FILTER_PRESETS, VideoFilterPreset } from "@/lib/video/filterPresets";
import { renderWebGLFilteredCanvas } from "@/lib/video/webglFilterEngine";

export interface FiltersPanelProps {
  activeFilterId: string;
  filterIntensity: number; // 0..100
  selectedClipCount: number;
  totalClipCount: number;
  /** Resolves raw source element (video or image) cleanly by url and kind inside useEffect */
  clipUrl: string | null;
  clipKind: "video" | "image" | null;
  resolveMediaElement: (
    url: string,
    kind: "video" | "image"
  ) => HTMLVideoElement | HTMLImageElement | null;
  sourceKey: string;
  onSelectFilter: (filterId: string) => void;
  onChangeIntensity: (value: number) => void;
  onApplyToAll: () => void;
  onCollapse: () => void;
}

function drawContainedThumbnailBase(
  src: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | null
): HTMLCanvasElement {
  const thumbCanvas = document.createElement("canvas");
  thumbCanvas.width = 160;
  thumbCanvas.height = 140;
  const ctx = thumbCanvas.getContext("2d");
  if (!ctx) return thumbCanvas;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);

  if (src) {
    const sw =
      src instanceof HTMLVideoElement
        ? src.videoWidth
        : src instanceof HTMLImageElement
          ? src.naturalWidth
          : src.width;
    const sh =
      src instanceof HTMLVideoElement
        ? src.videoHeight
        : src instanceof HTMLImageElement
          ? src.naturalHeight
          : src.height;
    if (sw > 0 && sh > 0) {
      const ratio = Math.min(thumbCanvas.width / sw, thumbCanvas.height / sh);
      const dw = sw * ratio;
      const dh = sh * ratio;
      ctx.drawImage(
        src,
        (thumbCanvas.width - dw) / 2,
        (thumbCanvas.height - dh) / 2,
        dw,
        dh
      );
      return thumbCanvas;
    }
  }

  // Fallback portrait frame preview when no clip is loaded yet
  const cardW = 92;
  const cardX = (thumbCanvas.width - cardW) / 2;
  const grad = ctx.createLinearGradient(cardX, 0, cardX + cardW, thumbCanvas.height);
  grad.addColorStop(0, "#1e293b");
  grad.addColorStop(0.5, "#64748b");
  grad.addColorStop(1, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(cardX, 0, cardW, thumbCanvas.height);

  // Subtle warm foreground subject silhouette so color grades & duotones are unmistakable
  const skinGrad = ctx.createRadialGradient(cardX + 58, 56, 6, cardX + 58, 56, 36);
  skinGrad.addColorStop(0, "#f59e0b");
  skinGrad.addColorStop(0.6, "#b45309");
  skinGrad.addColorStop(1, "#1e293b");
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.arc(cardX + 62, 62, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.roundRect(cardX + 16, 48, 26, 46, 5);
  ctx.fill();
  ctx.fillStyle = "#ef4444";
  ctx.beginPath();
  ctx.arc(cardX + 29, 71, 6, 0, Math.PI * 2);
  ctx.fill();

  return thumbCanvas;
}

export function FiltersPanel({
  activeFilterId,
  filterIntensity,
  selectedClipCount,
  totalClipCount,
  clipUrl,
  clipKind,
  resolveMediaElement,
  sourceKey,
  onSelectFilter,
  onChangeIntensity,
  onApplyToAll,
  onCollapse,
}: FiltersPanelProps) {
  const [thumbMap, setThumbMap] = React.useState<Record<string, string>>({});
  const [appliedAllFlash, setAppliedAllFlash] = React.useState(false);

  // Render every filter card's thumbnail through the single shared WebGL shader pipeline
  React.useEffect(() => {
    let cancelled = false;

    const renderThumbs = () => {
      if (cancelled) return;
      const srcEl = clipUrl && clipKind ? resolveMediaElement(clipUrl, clipKind) : null;
      const baseCanvas = drawContainedThumbnailBase(srcEl);
      const nextMap: Record<string, string> = {};

      for (const preset of VIDEO_FILTER_PRESETS) {
        if (preset.id === "none") continue;
        const graded = renderWebGLFilteredCanvas(
          baseCanvas,
          baseCanvas.width,
          baseCanvas.height,
          preset.id,
          preset.params,
          1,
          0.5
        );
        if (graded) {
          try {
            nextMap[preset.id] = graded.toDataURL("image/jpeg", 0.82);
          } catch {
            // Ignore canvas taint edge cases cleanly
          }
        }
      }
      if (!cancelled) {
        setThumbMap(nextMap);
      }
    };

    const rafId = requestAnimationFrame(renderThumbs);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [clipUrl, clipKind, resolveMediaElement, sourceKey]);

  const handleApplyAll = () => {
    onApplyToAll();
    setAppliedAllFlash(true);
    setTimeout(() => setAppliedAllFlash(false), 1400);
  };

  return (
    <div className="flex flex-col h-full bg-[#121216] text-[#f4f4f5]">
      {/* Dark Panel Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-[#26262f] shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold tracking-tight text-white">Filters</h2>
          <span
            title={`${selectedClipCount} clip(s) selected`}
            className="inline-flex items-center gap-1 rounded-[4px] border border-[#2c2c36] bg-[#1a1a22] px-1.5 py-0.5 text-[10px] font-mono text-[#d4d4d8]"
          >
            <Play className="h-2.5 w-2.5" />
            <span>{selectedClipCount}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={onCollapse}
          title="Collapse Filters panel"
          aria-label="Collapse Filters panel"
          className="h-6 w-6 rounded-[4px] border border-[#272730] bg-[#18181d] text-[#a1a1aa] hover:text-white hover:border-[#3f3f4a] flex items-center justify-center transition-colors"
        >
          <PanelRightClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Intensity Slider + Apply To All Controls */}
      <div className="space-y-2 pb-2.5 mb-2 border-b border-[#23232c] shrink-0">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#d4d4d8] font-medium">Intensity</span>
            <span className="font-mono text-[#c4b5fd]">
              {activeFilterId === "none" ? 0 : Math.round(filterIntensity)}%
            </span>
          </div>
          <input
            type="range"
            aria-label="Filter intensity"
            min={0}
            max={100}
            step={1}
            disabled={selectedClipCount === 0 || activeFilterId === "none"}
            value={activeFilterId === "none" ? 0 : filterIntensity}
            onChange={(e) => onChangeIntensity(Number(e.target.value))}
            className="w-full h-1 rounded-full appearance-none cursor-pointer bg-[#272730] disabled:opacity-45 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#8b5cf6] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#18181d]"
          />
        </div>

        <button
          type="button"
          disabled={totalClipCount === 0}
          onClick={handleApplyAll}
          className="w-full h-7 rounded-[5px] border border-[#2c2c38] bg-[#181820] hover:bg-[#22222d] hover:border-[#3f3f4e] disabled:opacity-45 text-[11px] font-medium text-[#e4e4e7] inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          {appliedAllFlash ? (
            <>
              <Check className="h-3 w-3 text-[#22c55e]" />
              <span>Applied to all clips</span>
            </>
          ) : (
            <>
              <Layers className="h-3 w-3 text-[#a855f7]" />
              <span>Apply to all clips</span>
            </>
          )}
        </button>
      </div>

      {/* Scrollable 2-Column Continuous Filter Grid */}
      <div className="flex-1 overflow-y-auto pr-1">
        <div className="grid grid-cols-2 gap-2 pb-2">
          {VIDEO_FILTER_PRESETS.map((preset: VideoFilterPreset) => {
            const isSelected = activeFilterId === preset.id;
            const thumbUrl = thumbMap[preset.id];

            return (
              <button
                key={preset.id}
                type="button"
                data-filter-id={preset.id}
                onClick={() => onSelectFilter(preset.id)}
                className={`group rounded-[6px] overflow-hidden text-left border transition-colors ${
                  isSelected
                    ? "border-[#8b5cf6] ring-2 ring-[#8b5cf6] bg-[#8b5cf6]"
                    : "border-[#23232c] bg-[#121216] hover:border-[#52525b] hover:bg-[#1f1f27]"
                }`}
              >
                <div className="relative aspect-[16/13] w-full bg-black flex items-center justify-center overflow-hidden">
                  {preset.id === "none" ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      className="h-5 w-5 text-white/90"
                    >
                      <circle cx="12" cy="12" r="8.5" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  ) : thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbUrl}
                      alt={preset.label}
                      className="h-full w-full object-contain pointer-events-none select-none"
                    />
                  ) : (
                    <div className="h-full w-full bg-[#09090b]" />
                  )}

                  {/* Orange Diamond Premium Badge (visual only, no payment logic) */}
                  {preset.isPremium && (
                    <span
                      title="Premium filter"
                      data-premium-badge="true"
                      className="absolute top-1.5 left-1.5 h-5 w-5 rounded-[4px] bg-[#7c4308]/95 border border-[#b45309]/80 text-[#f59e0b] flex items-center justify-center shadow-sm"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="h-3 w-3"
                        aria-hidden="true"
                      >
                        <path d="M6 3h12l4 6-10 12L2 9l4-6zm1.5 2L4.8 9h14.4L16.5 5h-9z" />
                      </svg>
                    </span>
                  )}
                </div>

                <div
                  className={`px-1.5 py-1 text-[11px] font-medium leading-tight truncate transition-colors ${
                    isSelected
                      ? "bg-[#8b5cf6] text-white"
                      : "bg-[#121216] text-[#e4e4e7] group-hover:bg-[#1f1f27] group-hover:text-white"
                  }`}
                >
                  {preset.label}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
