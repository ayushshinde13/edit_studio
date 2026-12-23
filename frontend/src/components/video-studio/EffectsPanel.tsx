"use client";

import React from "react";
import { PanelRightClose, Play, RotateCcw, Search, X } from "lucide-react";
import { Input } from "@/design-system/primitives/input";
import {
  BASE_EFFECT_SETTINGS,
  ClipEffectSettings,
  EffectModuleDefinition,
  VIDEO_EFFECT_MAP,
  VIDEO_EFFECT_MODULES,
} from "@/lib/video/effects";
import { renderWebGLEffectCanvas } from "@/lib/video/webglEffectEngine";

function buildContainedEffectBase(
  src: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement | null
): HTMLCanvasElement {
  const thumbCanvas = document.createElement("canvas");
  thumbCanvas.width = 160;
  thumbCanvas.height = 140;
  const ctx = thumbCanvas.getContext("2d");
  if (!ctx) return thumbCanvas;

  ctx.clearRect(0, 0, thumbCanvas.width, thumbCanvas.height);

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

  // Crisp fallback frame when no clip is loaded yet
  const cardW = 92;
  const cardX = (thumbCanvas.width - cardW) / 2;
  const grad = ctx.createLinearGradient(cardX, 0, cardX + cardW, thumbCanvas.height);
  grad.addColorStop(0, "#1e293b");
  grad.addColorStop(0.5, "#64748b");
  grad.addColorStop(1, "#0f172a");
  ctx.fillStyle = grad;
  ctx.fillRect(cardX, 0, cardW, thumbCanvas.height);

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

interface EffectThumbnailCardProps {
  mod: EffectModuleDefinition;
  isSelected: boolean;
  staticThumbUrl?: string;
  baseFrameCanvas: HTMLCanvasElement | null;
  onSelect: (effectId: string) => void;
}

function EffectThumbnailCard({
  mod,
  isSelected,
  staticThumbUrl,
  baseFrameCanvas,
  onSelect,
}: EffectThumbnailCardProps) {
  const [hovered, setHovered] = React.useState(false);
  const hoverCanvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    if (!hovered || mod.id === "none" || !baseFrameCanvas) return;
    let rafId = 0;
    const startWall = performance.now();

    const tick = (now: number) => {
      const loopT = ((now - startWall) / 1000) % 2.4;
      const out = renderWebGLEffectCanvas(
        baseFrameCanvas,
        baseFrameCanvas.width,
        baseFrameCanvas.height,
        mod,
        mod.defaultSettings,
        loopT,
        2.4,
        17
      );
      const dst = hoverCanvasRef.current;
      if (out && dst) {
        const ctx = dst.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, dst.width, dst.height);
          ctx.drawImage(out, 0, 0, dst.width, dst.height);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hovered, mod, baseFrameCanvas]);

  return (
    <button
      type="button"
      data-effect-id={mod.id}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => onSelect(mod.id)}
      className={`group rounded-[6px] overflow-hidden text-left border transition-colors ${
        isSelected
          ? "border-[#8b5cf6] ring-2 ring-[#8b5cf6] bg-[#8b5cf6]"
          : "border-[#23232c] bg-[#121216] hover:border-[#52525b] hover:bg-[#1f1f27]"
      }`}
    >
      <div className="relative aspect-[16/13] w-full bg-black flex items-center justify-center overflow-hidden">
        {mod.id === "none" ? (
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
        ) : (
          <>
            {staticThumbUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={staticThumbUrl}
                alt={mod.label}
                className={`h-full w-full object-contain pointer-events-none select-none ${
                  hovered ? "opacity-0" : "opacity-100"
                }`}
              />
            ) : (
              <div className="h-full w-full bg-[#09090b]" />
            )}
            {hovered && (
              <canvas
                ref={hoverCanvasRef}
                width={160}
                height={140}
                className="absolute inset-0 h-full w-full object-contain pointer-events-none"
              />
            )}
          </>
        )}
      </div>
      <div
        className={`px-1.5 py-1 text-[11px] font-medium leading-tight truncate transition-colors ${
          isSelected
            ? "bg-[#8b5cf6] text-white"
            : "bg-[#121216] text-[#e4e4e7] group-hover:bg-[#1f1f27] group-hover:text-white"
        }`}
      >
        {mod.label}
      </div>
    </button>
  );
}

export interface EffectsPanelProps {
  activeEffectId: string;
  effectSettings: ClipEffectSettings;
  selectedClipCount: number;
  clipUrl: string | null;
  clipKind: "video" | "image" | null;
  resolveMediaElement: (
    url: string,
    kind: "video" | "image"
  ) => HTMLVideoElement | HTMLImageElement | null;
  sourceKey: string;
  onSelectEffect: (effectId: string) => void;
  onUpdateSettings: (patch: Partial<ClipEffectSettings>) => void;
  onResetSettings: () => void;
  onCollapse: () => void;
}

export function EffectsPanel({
  activeEffectId,
  effectSettings,
  selectedClipCount,
  clipUrl,
  clipKind,
  resolveMediaElement,
  sourceKey,
  onSelectEffect,
  onUpdateSettings,
  onResetSettings,
  onCollapse,
}: EffectsPanelProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [thumbMap, setThumbMap] = React.useState<Record<string, string>>({});
  const [baseCanvas, setBaseCanvas] = React.useState<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const renderThumbs = () => {
      if (cancelled) return;
      const srcEl = clipUrl && clipKind ? resolveMediaElement(clipUrl, clipKind) : null;
      const base = buildContainedEffectBase(srcEl);
      const nextMap: Record<string, string> = {};

      for (const mod of VIDEO_EFFECT_MODULES) {
        if (mod.id === "none") continue;
        const out = renderWebGLEffectCanvas(
          base,
          base.width,
          base.height,
          mod,
          mod.defaultSettings,
          0.75,
          2.4,
          17
        );
        if (out) {
          try {
            nextMap[mod.id] = out.toDataURL("image/jpeg", 0.82);
          } catch {
            // Ignore canvas taint edge cases
          }
        }
      }
      if (!cancelled) {
        setBaseCanvas(base);
        setThumbMap(nextMap);
      }
    };

    const rafId = requestAnimationFrame(renderThumbs);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [clipUrl, clipKind, resolveMediaElement, sourceKey]);

  const q = searchQuery.trim().toLowerCase();
  const filteredModules = VIDEO_EFFECT_MODULES.filter(
    (m) => !q || m.label.toLowerCase().includes(q)
  );
  const activeMod = VIDEO_EFFECT_MAP[activeEffectId];
  const mergedSettings: ClipEffectSettings = {
    ...BASE_EFFECT_SETTINGS,
    ...(activeMod?.defaultSettings || {}),
    ...effectSettings,
  };

  const rangeClass =
    "w-full h-1 rounded-full appearance-none cursor-pointer bg-[#272730] disabled:opacity-45 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#8b5cf6] [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#18181d]";

  return (
    <div className="flex flex-col h-full bg-[#121216] text-[#f4f4f5]">
      {/* Dark Panel Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-[#26262f] shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold tracking-tight text-white">Effects</h2>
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
          title="Collapse Effects panel"
          aria-label="Collapse Effects panel"
          className="h-6 w-6 rounded-[4px] border border-[#272730] bg-[#18181d] text-[#a1a1aa] hover:text-white hover:border-[#3f3f4a] flex items-center justify-center transition-colors"
        >
          <PanelRightClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Search Effects */}
      <div className="relative mb-2.5 shrink-0">
        <Search className="h-3.5 w-3.5 text-[#71717a] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <Input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search effects"
          aria-label="Search effects"
          className="h-8 pl-8 pr-7 text-xs bg-[#18181d] border-[#2c2c38] text-white placeholder:text-[#71717a]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label="Clear effects search"
            className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71717a] hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Continuous 2-Column Effect Grid */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-3">
        {filteredModules.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <p className="text-[11px] text-[#a1a1aa]">
              No effects match &quot;{searchQuery}&quot;
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-[10px] text-[#a855f7] hover:underline"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {filteredModules.map((mod) => (
              <EffectThumbnailCard
                key={mod.id}
                mod={mod}
                isSelected={activeEffectId === mod.id}
                staticThumbUrl={thumbMap[mod.id]}
                baseFrameCanvas={baseCanvas}
                onSelect={onSelectEffect}
              />
            ))}
          </div>
        )}

        {/* Active Effect Settings + Reset */}
        {activeMod && activeMod.id !== "none" && activeMod.controls.length > 0 && (
          <div className="p-2.5 rounded-[6px] border border-[#272730] bg-[#16161c] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#c4b5fd] truncate">
                {activeMod.label} Settings
              </span>
              <button
                type="button"
                onClick={onResetSettings}
                aria-label="Reset effect settings"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] border border-[#2c2c38] bg-[#1c1c24] text-[10px] text-[#d4d4d8] hover:text-white"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                Reset
              </button>
            </div>

            {activeMod.controls.includes("intensity") && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-[#a1a1aa]">
                  <span>Intensity</span>
                  <span className="font-mono text-[#c4b5fd]">
                    {Math.round(mergedSettings.intensity)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Effect intensity"
                  min={0}
                  max={100}
                  value={mergedSettings.intensity}
                  onChange={(e) => onUpdateSettings({ intensity: Number(e.target.value) })}
                  className={rangeClass}
                />
              </div>
            )}

            {activeMod.controls.includes("speed") && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-[#a1a1aa]">
                  <span>Speed</span>
                  <span className="font-mono text-[#c4b5fd]">
                    {mergedSettings.speed.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Effect speed"
                  min={0.25}
                  max={3}
                  step={0.05}
                  value={mergedSettings.speed}
                  onChange={(e) => onUpdateSettings({ speed: Number(e.target.value) })}
                  className={rangeClass}
                />
              </div>
            )}

            {activeMod.controls.includes("angle") && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-[#a1a1aa]">
                  <span>Angle</span>
                  <span className="font-mono text-[#c4b5fd]">
                    {Math.round(mergedSettings.angle)}°
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Effect angle"
                  min={-180}
                  max={180}
                  step={1}
                  value={mergedSettings.angle}
                  onChange={(e) => onUpdateSettings({ angle: Number(e.target.value) })}
                  className={rangeClass}
                />
              </div>
            )}

            {activeMod.controls.includes("keyMode") && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#a1a1aa]">Remove</span>
                <div className="flex gap-1">
                  {(["black", "white"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateSettings({ keyMode: mode })}
                      className={`px-2 py-0.5 rounded-[4px] border text-[10px] capitalize ${
                        mergedSettings.keyMode === mode
                          ? "border-[#8b5cf6] bg-[#8b5cf6]/25 text-white"
                          : "border-[#2c2c38] text-[#a1a1aa]"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeMod.controls.includes("keyColor") && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#a1a1aa]">Key Color</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-[#d4d4d8]">
                    {mergedSettings.keyColor}
                  </span>
                  <input
                    type="color"
                    aria-label="Key color"
                    value={mergedSettings.keyColor}
                    onChange={(e) => onUpdateSettings({ keyColor: e.target.value })}
                    className="h-5 w-7 rounded border border-[#3f3f4a] bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            )}

            {activeMod.controls.includes("tolerance") && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-[#a1a1aa]">
                  <span>{activeMod.id === "bw-removal" ? "Threshold" : "Tolerance"}</span>
                  <span className="font-mono text-[#c4b5fd]">
                    {Math.round(mergedSettings.tolerance)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Key tolerance"
                  min={0}
                  max={100}
                  value={mergedSettings.tolerance}
                  onChange={(e) => onUpdateSettings({ tolerance: Number(e.target.value) })}
                  className={rangeClass}
                />
              </div>
            )}

            {activeMod.controls.includes("softness") && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-[#a1a1aa]">
                  <span>Softness</span>
                  <span className="font-mono text-[#c4b5fd]">
                    {Math.round(mergedSettings.softness)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Key softness"
                  min={0}
                  max={100}
                  value={mergedSettings.softness}
                  onChange={(e) => onUpdateSettings({ softness: Number(e.target.value) })}
                  className={rangeClass}
                />
              </div>
            )}

            {activeMod.controls.includes("spill") && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-[#a1a1aa]">
                  <span>Spill Removal</span>
                  <span className="font-mono text-[#c4b5fd]">
                    {Math.round(mergedSettings.spill)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Spill removal"
                  min={0}
                  max={100}
                  value={mergedSettings.spill}
                  onChange={(e) => onUpdateSettings({ spill: Number(e.target.value) })}
                  className={rangeClass}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
