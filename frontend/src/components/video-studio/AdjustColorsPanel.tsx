"use client";

import React from "react";
import { Check, ChevronDown, PanelRightClose, Play, Undo2 } from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { BlendModeId } from "@/lib/video/webglColorBlendEngine";

export interface ClipColorValues {
  exposure: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  temperature: number; // -100..100
  transparency: number; // 0..100
  blendMode: BlendModeId;
}

interface ColorSliderSpec {
  key: Exclude<keyof ClipColorValues, "blendMode">;
  label: string;
  min: number;
  max: number;
  defaultVal: number;
  trackBg: string;
  formatValue: (v: number) => string;
}

const SLIDER_SPECS: ColorSliderSpec[] = [
  {
    key: "exposure",
    label: "Exposure",
    min: -100,
    max: 100,
    defaultVal: 0,
    trackBg: "linear-gradient(90deg, #27272a 0%, #71717a 45%, #ffffff 100%)",
    formatValue: (v) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`),
  },
  {
    key: "contrast",
    label: "Contrast",
    min: -100,
    max: 100,
    defaultVal: 0,
    trackBg: "linear-gradient(90deg, #27272a 0%, #71717a 45%, #ffffff 100%)",
    formatValue: (v) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`),
  },
  {
    key: "saturation",
    label: "Saturation",
    min: -100,
    max: 100,
    defaultVal: 0,
    trackBg: "linear-gradient(90deg, #3f3f46 0%, #71717a 48%, #4ade80 100%)",
    formatValue: (v) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`),
  },
  {
    key: "temperature",
    label: "Temperature",
    min: -100,
    max: 100,
    defaultVal: 0,
    trackBg:
      "linear-gradient(90deg, #3b82f6 0%, #93c5fd 38%, #d4d4d8 50%, #fdba74 62%, #f97316 100%)",
    formatValue: (v) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`),
  },
  {
    key: "transparency",
    label: "Transparency",
    min: 0,
    max: 100,
    defaultVal: 0,
    trackBg: "#3f3f46",
    formatValue: (v) => `${Math.round(v)}%`,
  },
];

const BLEND_MODE_OPTIONS: Array<{ value: BlendModeId; label: string }> = [
  { value: "source-over", label: "Normal" },
  { value: "darken", label: "Darken" },
  { value: "multiply", label: "Multiply" },
  { value: "lighten", label: "Lighten" },
  { value: "screen", label: "Screen" },
  { value: "overlay", label: "Overlay" },
];

export interface AdjustColorsPanelProps {
  values: ClipColorValues | null;
  selectedClipCount: number;
  onCheckpointUndo: () => void;
  onChangeValues: (patch: Partial<ClipColorValues>) => void;
  onResetColors: () => void;
  onCollapse: () => void;
}

export function AdjustColorsPanel({
  values,
  selectedClipCount,
  onCheckpointUndo,
  onChangeValues,
  onResetColors,
  onCollapse,
}: AdjustColorsPanelProps) {
  const [draggingKey, setDraggingKey] = React.useState<string | null>(null);
  const [blendOpen, setBlendOpen] = React.useState(false);
  const [openUpward, setOpenUpward] = React.useState(true);

  const dragCheckpointDoneRef = React.useRef(false);
  const blendContainerRef = React.useRef<HTMLDivElement | null>(null);
  const blendTriggerRef = React.useRef<HTMLButtonElement | null>(null);

  const hasSelection = Boolean(values) && selectedClipCount > 0;
  const activeValues: ClipColorValues = values ?? {
    exposure: 0,
    contrast: 0,
    saturation: 0,
    temperature: 0,
    transparency: 0,
    blendMode: "source-over",
  };
  const activeBlendLabel =
    BLEND_MODE_OPTIONS.find((b) => b.value === activeValues.blendMode)?.label ?? "Normal";

  React.useEffect(() => {
    if (!blendOpen) return;
    const onOutside = (ev: MouseEvent) => {
      if (
        blendContainerRef.current &&
        !blendContainerRef.current.contains(ev.target as Node)
      ) {
        setBlendOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setBlendOpen(false);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [blendOpen]);

  const toggleBlendDropdown = () => {
    if (!hasSelection) return;
    if (!blendOpen && blendTriggerRef.current) {
      const rect = blendTriggerRef.current.getBoundingClientRect();
      const scrollHost = blendTriggerRef.current.closest(".overflow-y-auto");
      const limitBottom = scrollHost
        ? Math.min(window.innerHeight, scrollHost.getBoundingClientRect().bottom)
        : window.innerHeight;
      const spaceBelow = limitBottom - rect.bottom;
      setOpenUpward(spaceBelow < 230);
    }
    setBlendOpen((v) => !v);
  };

  const beginSliderInteraction = (key: string) => {
    setDraggingKey(key);
    if (!dragCheckpointDoneRef.current) {
      onCheckpointUndo();
      dragCheckpointDoneRef.current = true;
    }
  };

  const endSliderInteraction = () => {
    setDraggingKey(null);
    dragCheckpointDoneRef.current = false;
  };

  const rangeThumbClass =
    "w-full h-1 rounded-full appearance-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[#8b5cf6] [&::-webkit-slider-thumb]:ring-4 [&::-webkit-slider-thumb]:ring-[#8b5cf6]/30 [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-[#18181b] [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[#8b5cf6] [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-[#18181b]";

  return (
    <div className="flex flex-col h-full bg-[#121216] text-[#f4f4f5]">
      {/* Dark Panel Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#26262f] shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold tracking-tight text-white">
            Adjust colors
          </h2>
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
          onClick={() => {
            setBlendOpen(false);
            onCollapse();
          }}
          title="Collapse Adjust colors panel"
          aria-label="Collapse Adjust colors panel"
          className="h-6 w-6 rounded-[4px] border border-[#272730] bg-[#18181d] text-[#a1a1aa] hover:text-white hover:border-[#3f3f4a] flex items-center justify-center transition-colors"
        >
          <PanelRightClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Sliders + Blend Mode + Reset */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-4">
        {SLIDER_SPECS.map((spec) => {
          const val = activeValues[spec.key];
          const isActive = draggingKey === spec.key;

          return (
            <div key={spec.key} className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-[#f4f4f5]">
                <span>{spec.label}</span>
                {isActive && (
                  <span
                    data-active-value={spec.key}
                    className="px-1.5 py-0.5 rounded-[4px] bg-[#272732] border border-[#8b5cf6]/60 font-mono text-[10px] text-[#c4b5fd]"
                  >
                    {spec.formatValue(val)}
                  </span>
                )}
              </div>

              <input
                type="range"
                aria-label={spec.label}
                disabled={!hasSelection}
                min={spec.min}
                max={spec.max}
                step={1}
                value={val}
                onPointerDown={() => {
                  if (hasSelection) beginSliderInteraction(spec.key);
                }}
                onPointerUp={endSliderInteraction}
                onPointerCancel={endSliderInteraction}
                onTouchStart={() => {
                  if (hasSelection) beginSliderInteraction(spec.key);
                }}
                onTouchEnd={endSliderInteraction}
                onKeyDown={(e) => {
                  if (!hasSelection) return;
                  if (
                    e.key === "ArrowLeft" ||
                    e.key === "ArrowRight" ||
                    e.key === "ArrowUp" ||
                    e.key === "ArrowDown" ||
                    e.key === "Home" ||
                    e.key === "End"
                  ) {
                    beginSliderInteraction(spec.key);
                  }
                }}
                onKeyUp={endSliderInteraction}
                onBlur={endSliderInteraction}
                onDoubleClick={() => {
                  if (!hasSelection) return;
                  onCheckpointUndo();
                  onChangeValues({ [spec.key]: spec.defaultVal });
                }}
                onChange={(e) => {
                  if (!hasSelection) return;
                  if (!dragCheckpointDoneRef.current) {
                    onCheckpointUndo();
                    dragCheckpointDoneRef.current = true;
                  }
                  onChangeValues({ [spec.key]: Number(e.target.value) });
                }}
                className={rangeThumbClass}
                style={{ background: spec.trackBg }}
              />
            </div>
          );
        })}

        {/* Blend mode custom popover */}
        <div ref={blendContainerRef} className="relative space-y-1.5 pt-1">
          <span className="block text-xs font-medium text-[#f4f4f5]">Blend mode</span>

          {blendOpen && hasSelection && (
            <div
              role="listbox"
              aria-label="Blend mode options"
              data-open-upward={openUpward ? "true" : "false"}
              className={`absolute left-0 right-0 z-30 rounded-[8px] border border-[#2c2c38] bg-[#1a1a22] p-1.5 shadow-2xl space-y-0.5 ${
                openUpward ? "bottom-10" : "top-full mt-1"
              }`}
            >
              {BLEND_MODE_OPTIONS.map((bm) => {
                const isSelected = activeValues.blendMode === bm.value;
                return (
                  <button
                    key={bm.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onCheckpointUndo();
                      onChangeValues({ blendMode: bm.value });
                      setBlendOpen(false);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-xs text-left transition-colors ${
                      isSelected
                        ? "border border-white/75 bg-[#272732] text-white font-medium"
                        : "border border-transparent text-[#e4e4e7] hover:bg-[#272730]"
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
            ref={blendTriggerRef}
            type="button"
            disabled={!hasSelection}
            aria-haspopup="listbox"
            aria-expanded={blendOpen}
            onClick={toggleBlendDropdown}
            className="w-full h-9 rounded-[6px] border border-[#2c2c38] bg-[#18181d] px-3 text-xs text-[#f4f4f5] flex items-center justify-between hover:border-[#8b5cf6] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            <span>{activeBlendLabel}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#a1a1aa] transition-transform ${
                blendOpen ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>

        {/* Full-width Reset button with Undo icon */}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!hasSelection}
          onClick={() => {
            setBlendOpen(false);
            onResetColors();
          }}
          className="w-full h-9 text-xs font-medium border-[#2c2c38] bg-[#16161c] text-[#f4f4f5] hover:bg-[#20202a] disabled:opacity-45"
        >
          <Undo2 className="h-3.5 w-3.5 mr-1.5" />
          Reset
        </Button>

        {!hasSelection && (
          <p className="text-[11px] text-[#71717a] text-center pt-1">
            Select or upload a clip on the timeline to adjust colors.
          </p>
        )}
      </div>
    </div>
  );
}
