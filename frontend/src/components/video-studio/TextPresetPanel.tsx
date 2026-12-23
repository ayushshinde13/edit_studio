"use client";

import React from "react";
import { ChevronRight, PanelRightClose, Plus, SlidersHorizontal } from "lucide-react";
import {
  TEXT_CATEGORY_SECTIONS,
  TEXT_PRESETS,
  TextPresetDefinition,
  createOverlayFromPreset,
  renderTextOverlayFrame,
} from "@/lib/video/textPresets";

const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundColor: "#141418",
  backgroundImage:
    "linear-gradient(45deg, #22222a 25%, transparent 25%), linear-gradient(-45deg, #22222a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #22222a 75%), linear-gradient(-45deg, transparent 75%, #22222a 75%)",
  backgroundSize: "14px 14px",
  backgroundPosition: "0 0, 0 7px, 7px -7px, -7px 0px",
};

interface PresetThumbnailCardProps {
  preset: TextPresetDefinition;
  onAdd: (presetId: string) => void;
}

function PresetThumbnailCard({ preset, onAdd }: PresetThumbnailCardProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [hovered, setHovered] = React.useState(false);

  const drawFrameAt = React.useCallback(
    (localT: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (!preset.hasTransparencyGrid) {
        ctx.fillStyle = preset.thumbnailCardBg || "#050507";
        ctx.fillRect(0, 0, w, h);
      }

      const overlay = createOverlayFromPreset(preset.id, 0, `thumb-${preset.id}`);
      renderTextOverlayFrame(ctx, overlay, localT, w, h, { isThumbnail: true });
    },
    [preset]
  );

  // Render static thumbnail initially + once fonts finish loading
  React.useEffect(() => {
    const restT =
      preset.renderKind === "typewriter"
        ? 0.85
        : preset.renderKind === "rating"
          ? 1.5
          : preset.renderKind === "timer"
            ? 0
            : 1.1;
    drawFrameAt(restT);

    let cancelled = false;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) drawFrameAt(restT);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [drawFrameAt, preset.renderKind]);

  // Animate thumbnail smoothly on hover using exact timeline renderer
  React.useEffect(() => {
    if (!hovered) return;
    let rafId = 0;
    const startWall = performance.now();
    const cycleSec = preset.renderKind === "timer" ? 5 : 2.6;

    const tick = (now: number) => {
      const loopT = ((now - startWall) / 1000) % cycleSec;
      drawFrameAt(loopT);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hovered, drawFrameAt, preset.renderKind]);

  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      title={preset.label}
      aria-label={`Add ${preset.label} text preset`}
      data-preset-id={preset.id}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-edito-text-preset", preset.id);
        e.dataTransfer.setData("text/plain", preset.id);
        e.dataTransfer.effectAllowed = "copy";
      }}
      onClick={() => onAdd(preset.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onAdd(preset.id);
        }
      }}
      style={preset.hasTransparencyGrid ? CHECKERBOARD_STYLE : undefined}
      className="group relative aspect-square w-full rounded-[6px] overflow-hidden border border-[#26262f] hover:border-[#8b5cf6] bg-[#050507] cursor-grab active:cursor-grabbing transition-colors select-none focus:outline-none focus:ring-2 focus:ring-[#8b5cf6]"
    >
      <canvas ref={canvasRef} width={240} height={240} className="w-full h-full block" />

      {/* Subtle hover label */}
      <div className="pointer-events-none absolute inset-x-0 top-0 px-1.5 py-1 bg-gradient-to-b from-black/75 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
        <span className="block truncate text-[10px] font-medium text-white">
          {preset.label}
        </span>
      </div>

      {/* Purple '+' add button on hover */}
      <button
        type="button"
        aria-label={`Insert ${preset.label} at playhead`}
        onClick={(e) => {
          e.stopPropagation();
          onAdd(preset.id);
        }}
        className="absolute bottom-1.5 right-1.5 h-6 w-6 rounded-[6px] bg-[#8b5cf6] hover:bg-[#7c3aed] text-white shadow-md flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-all scale-95 group-hover:scale-100"
      >
        <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
      </button>
    </div>
  );
}

export interface TextPresetPanelProps {
  onAddPreset: (presetId: string) => void;
  onCollapse: () => void;
  hasSelectedOverlay: boolean;
  onOpenInspector: () => void;
}

export function TextPresetPanel({
  onAddPreset,
  onCollapse,
  hasSelectedOverlay,
  onOpenInspector,
}: TextPresetPanelProps) {
  const [showAllStylesOnly, setShowAllStylesOnly] = React.useState(false);

  const visibleSections = showAllStylesOnly
    ? TEXT_CATEGORY_SECTIONS.filter((s) => s.id === "styles")
    : TEXT_CATEGORY_SECTIONS;

  return (
    <div className="flex flex-col h-full bg-[#121216] text-[#f4f4f5]">
      {/* Dark Panel Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-[#26262f] shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold tracking-tight text-white">Text</h2>
          {hasSelectedOverlay && (
            <button
              type="button"
              onClick={onOpenInspector}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#8b5cf6]/20 border border-[#8b5cf6]/40 text-[10px] font-medium text-[#c4b5fd] hover:bg-[#8b5cf6]/30 transition-colors"
            >
              <SlidersHorizontal className="h-2.5 w-2.5" />
              Edit Selected
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onCollapse}
          title="Collapse Text panel"
          aria-label="Collapse Text panel"
          className="h-6 w-6 rounded-[4px] border border-[#272730] bg-[#18181d] text-[#a1a1aa] hover:text-white hover:border-[#3f3f4a] flex items-center justify-center transition-colors"
        >
          <PanelRightClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Categories */}
      <div className="@container flex-1 overflow-y-auto pr-1 space-y-4">
        {visibleSections.map((section, idx) => {
          const items = TEXT_PRESETS.filter((p) => p.category === section.id);
          const isStyles = section.id === "styles";
          const gridClass = isStyles
            ? "grid grid-cols-2 @[300px]:grid-cols-3 gap-2"
            : "grid grid-cols-2 gap-2";

          return (
            <div
              key={section.id}
              className={idx > 0 ? "pt-3 border-t border-[#23232c] space-y-2" : "space-y-2"}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold text-[#f4f4f5]">{section.title}</h3>
                {section.hasSeeAll && (
                  <button
                    type="button"
                    onClick={() => setShowAllStylesOnly((v) => !v)}
                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#a1a1aa] hover:text-white transition-colors"
                  >
                    <span>{showAllStylesOnly ? "Show all" : "See all"}</span>
                    <ChevronRight className="h-3 w-3" />
                  </button>
                )}
              </div>

              <div className={gridClass}>
                {items.map((preset) => (
                  <PresetThumbnailCard
                    key={preset.id}
                    preset={preset}
                    onAdd={onAddPreset}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
