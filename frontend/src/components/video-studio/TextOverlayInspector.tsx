"use client";

import React from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  Italic,
  PanelRightClose,
  RotateCcw,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Input } from "@/design-system/primitives/input";
import { Slider } from "@/design-system/primitives/slider";
import {
  STUDIO_FONT_OPTIONS,
  TEXT_PRESET_MAP,
  TextAlignMode,
  TextAnimationId,
  TextOverlayItem,
} from "@/lib/video/textPresets";

const SWATCH_COLORS = [
  "#ffffff",
  "#09090b",
  "#ef4444",
  "#f59e0b",
  "#facc15",
  "#22c55e",
  "#3b82f6",
  "#6d4aff",
  "#f472b6",
];

const BG_SWATCHES: Array<{ label: string; value: string | null }> = [
  { label: "None", value: null },
  { label: "Black", value: "#000000" },
  { label: "White", value: "#ffffff" },
  { label: "Purple", value: "#6d4aff" },
  { label: "Blue", value: "#3b82f6" },
  { label: "Teal", value: "#0f766e" },
];

export interface TextOverlayInspectorProps {
  overlay: TextOverlayItem;
  onUpdate: (patch: Partial<TextOverlayItem>) => void;
  onBackToPresets: () => void;
  onCollapse: () => void;
  onDelete: () => void;
}

export function TextOverlayInspector({
  overlay,
  onUpdate,
  onBackToPresets,
  onCollapse,
  onDelete,
}: TextOverlayInspectorProps) {
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);
  const preset = TEXT_PRESET_MAP[overlay.presetId];
  const duration = Math.max(0.5, overlay.endTime - overlay.startTime);

  const handleLogoUpload = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onUpdate({ logoUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="flex flex-col h-full bg-[#121216] text-[#f4f4f5]">
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          handleLogoUpload(e.target.files);
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-[#26262f] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBackToPresets}
            className="h-6 px-1.5 rounded-[4px] border border-[#272730] bg-[#18181d] text-[10px] text-[#d4d4d8] hover:text-white inline-flex items-center gap-1 shrink-0"
          >
            <ArrowLeft className="h-3 w-3" />
            Presets
          </button>
          <span className="text-[11px] font-semibold truncate text-[#c4b5fd]">
            {preset?.label || "Text"}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onDelete}
            title="Delete text overlay"
            className="h-6 w-6 rounded-[4px] border border-[#272730] bg-[#18181d] text-[#fb6b6a] hover:border-[#fb6b6a] flex items-center justify-center"
          >
            <Trash2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onCollapse}
            title="Collapse Text panel"
            className="h-6 w-6 rounded-[4px] border border-[#272730] bg-[#18181d] text-[#a1a1aa] hover:text-white flex items-center justify-center"
          >
            <PanelRightClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Controls */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-3 text-xs">
        {/* Primary Text */}
        <div className="space-y-1">
          <label className="text-[10px] font-medium text-[#a1a1aa] uppercase tracking-wider">
            Text
          </label>
          <textarea
            rows={2}
            value={overlay.content}
            onChange={(e) => onUpdate({ content: e.target.value })}
            placeholder="Primary text..."
            className="w-full rounded-[6px] border border-[#272730] bg-[#18181d] p-2 text-xs text-white focus:outline-none focus:border-[#8b5cf6]"
          />
        </div>

        {/* Subtitle / Line 2 / Credits / Author / Meme Bottom */}
        {(preset?.hasSubtitle || overlay.subtitle !== undefined) && (
          <div className="space-y-1">
            <label className="text-[10px] font-medium text-[#a1a1aa] uppercase tracking-wider">
              {overlay.renderKind === "quote"
                ? "Author"
                : overlay.renderKind === "credits"
                  ? "Credit Lines (one per line)"
                  : overlay.renderKind === "meme"
                    ? "Bottom Text"
                    : "Subtitle / Line 2"}
            </label>
            <textarea
              rows={overlay.renderKind === "credits" ? 3 : 2}
              value={overlay.subtitle ?? ""}
              onChange={(e) => onUpdate({ subtitle: e.target.value })}
              placeholder="Secondary text..."
              className="w-full rounded-[6px] border border-[#272730] bg-[#18181d] p-2 text-xs text-white focus:outline-none focus:border-[#8b5cf6]"
            />
          </div>
        )}

        {/* Rating Stars Control (0-5) */}
        {overlay.renderKind === "rating" && (
          <div className="p-2 rounded-[6px] border border-[#272730] bg-[#18181d] space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#a1a1aa]">Star Rating</span>
              <span className="font-mono text-[#facc15] font-semibold">
                {overlay.rating ?? 4} / 5
              </span>
            </div>
            <div className="flex items-center gap-1">
              {[0, 1, 2, 3, 4, 5].map((starCount) => (
                <button
                  key={starCount}
                  type="button"
                  onClick={() => onUpdate({ rating: starCount })}
                  className={`flex-1 py-1 rounded-[4px] border text-[10px] font-mono inline-flex items-center justify-center gap-0.5 ${
                    (overlay.rating ?? 4) === starCount
                      ? "border-[#facc15] bg-[#facc15]/15 text-[#facc15]"
                      : "border-[#272730] text-[#a1a1aa]"
                  }`}
                >
                  {starCount}
                  {starCount > 0 && <Star className="h-2.5 w-2.5 fill-current" />}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Timer Controls */}
        {overlay.renderKind === "timer" && (
          <div className="p-2 rounded-[6px] border border-[#272730] bg-[#18181d] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#a1a1aa]">Direction</span>
              <div className="flex gap-1">
                {(["down", "up"] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => onUpdate({ timerDirection: dir })}
                    className={`px-2 py-0.5 rounded-[4px] border text-[10px] capitalize ${
                      (overlay.timerDirection ?? "down") === dir
                        ? "border-[#8b5cf6] bg-[#8b5cf6]/20 text-white"
                        : "border-[#272730] text-[#a1a1aa]"
                    }`}
                  >
                    Count {dir}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#a1a1aa]">Start Seconds</span>
              <Input
                type="number"
                min={0}
                max={3600}
                value={overlay.timerSeconds ?? 60}
                onChange={(e) =>
                  onUpdate({ timerSeconds: Math.max(0, Number(e.target.value) || 0) })
                }
                className="h-7 w-20 text-xs font-mono bg-[#121216] border-[#272730]"
              />
            </div>
          </div>
        )}

        {/* Logo Upload for Intro / Outro */}
        {preset?.hasLogo && (
          <div className="p-2 rounded-[6px] border border-[#272730] bg-[#18181d] space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#a1a1aa]">Intro / Outro Logo</span>
              {overlay.logoUrl && (
                <button
                  type="button"
                  onClick={() => onUpdate({ logoUrl: null })}
                  className="text-[10px] text-[#fb6b6a] hover:underline"
                >
                  Remove
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => logoInputRef.current?.click()}
                className="h-7 flex-1 text-[11px] border-[#3f3f4a] bg-[#121216] text-white hover:bg-[#23232c]"
              >
                <Upload className="h-3 w-3 mr-1" />
                {overlay.logoUrl ? "Replace Logo" : "Upload Logo"}
              </Button>
            </div>
          </div>
        )}

        {/* Font Picker */}
        <div className="space-y-1">
          <div className="text-[10px] font-medium text-[#a1a1aa] uppercase tracking-wider">
            Font
          </div>
          <div className="grid grid-cols-2 gap-1">
            {STUDIO_FONT_OPTIONS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onUpdate({ fontFamily: f.css })}
                style={{ fontFamily: f.css }}
                className={`py-1 px-2 rounded-[4px] border text-[11px] text-left truncate ${
                  overlay.fontFamily === f.css
                    ? "border-[#8b5cf6] bg-[#8b5cf6]/20 text-white"
                    : "border-[#272730] bg-[#18181d] text-[#a1a1aa] hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bold / Italic / Alignment */}
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onUpdate({ bold: !overlay.bold })}
              className={`h-7 px-2 text-[10px] ${
                overlay.bold
                  ? "border-[#8b5cf6] bg-[#8b5cf6]/25 text-white"
                  : "border-[#272730] bg-[#18181d] text-[#a1a1aa]"
              }`}
            >
              <Bold className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onUpdate({ italic: !overlay.italic })}
              className={`h-7 px-2 text-[10px] ${
                overlay.italic
                  ? "border-[#8b5cf6] bg-[#8b5cf6]/25 text-white"
                  : "border-[#272730] bg-[#18181d] text-[#a1a1aa]"
              }`}
            >
              <Italic className="h-3 w-3" />
            </Button>
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: "left", Icon: AlignLeft },
                { id: "center", Icon: AlignCenter },
                { id: "right", Icon: AlignRight },
              ] as Array<{ id: TextAlignMode; Icon: typeof AlignLeft }>
            ).map(({ id, Icon }) => (
              <button
                key={id}
                type="button"
                aria-label={`Align ${id}`}
                onClick={() => onUpdate({ align: id })}
                className={`h-7 w-7 rounded-[4px] border flex items-center justify-center ${
                  (overlay.align ?? "center") === id
                    ? "border-[#8b5cf6] bg-[#8b5cf6]/25 text-white"
                    : "border-[#272730] bg-[#18181d] text-[#a1a1aa]"
                }`}
              >
                <Icon className="h-3 w-3" />
              </button>
            ))}
          </div>
        </div>

        {/* Size */}
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-[#a1a1aa]">
            <span>Size</span>
            <span className="font-mono text-[#c4b5fd]">{Math.round(overlay.size)}px</span>
          </div>
          <Slider
            value={[overlay.size]}
            min={14}
            max={150}
            step={1}
            onValueChange={([v]) => onUpdate({ size: v })}
          />
        </div>

        {/* Text Color + Accent Color */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#a1a1aa]">
            <span>Text Color</span>
            <div className="flex items-center gap-1.5">
              {overlay.secondaryColor !== undefined && (
                <label className="inline-flex items-center gap-1 text-[10px] cursor-pointer">
                  <span>Accent</span>
                  <input
                    type="color"
                    value={overlay.secondaryColor || "#f59e0b"}
                    onChange={(e) => onUpdate({ secondaryColor: e.target.value })}
                    className="h-5 w-6 rounded border border-[#3f3f4a] bg-transparent cursor-pointer"
                  />
                </label>
              )}
              <input
                type="color"
                aria-label="Primary text color picker"
                value={overlay.color.startsWith("#") ? overlay.color : "#ffffff"}
                onChange={(e) => onUpdate({ color: e.target.value })}
                className="h-5 w-6 rounded border border-[#3f3f4a] bg-transparent cursor-pointer"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SWATCH_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onUpdate({ color: c })}
                style={{ backgroundColor: c }}
                className={`h-5 w-5 rounded-full border ${
                  overlay.color === c ? "ring-2 ring-[#8b5cf6] scale-110" : "border-[#3f3f4a]"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Background Color */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[#a1a1aa]">
            <span>Background Color</span>
            <input
              type="color"
              aria-label="Background color picker"
              value={
                overlay.bgColor && overlay.bgColor.startsWith("#")
                  ? overlay.bgColor
                  : "#18181b"
              }
              onChange={(e) => onUpdate({ bgColor: e.target.value })}
              className="h-5 w-6 rounded border border-[#3f3f4a] bg-transparent cursor-pointer"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {BG_SWATCHES.map((bg) => (
              <button
                key={bg.label}
                type="button"
                onClick={() => onUpdate({ bgColor: bg.value })}
                className={`px-2 py-0.5 rounded-[4px] border text-[10px] ${
                  overlay.bgColor === bg.value
                    ? "border-[#8b5cf6] bg-[#8b5cf6]/25 text-white"
                    : "border-[#272730] bg-[#18181d] text-[#a1a1aa]"
                }`}
              >
                {bg.label}
              </button>
            ))}
          </div>
        </div>

        {/* Outline & Shadow */}
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#23232c]">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[#a1a1aa]">
              <span>Outline</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({ strokeColor: overlay.strokeColor ? null : "#000000" })
                  }
                  className={`px-1.5 py-0.5 rounded text-[9px] border ${
                    overlay.strokeColor
                      ? "border-[#8b5cf6] text-[#c4b5fd]"
                      : "border-[#272730] text-[#71717a]"
                  }`}
                >
                  {overlay.strokeColor ? "On" : "Off"}
                </button>
                <input
                  type="color"
                  aria-label="Outline color"
                  value={overlay.strokeColor || "#000000"}
                  onChange={(e) => onUpdate({ strokeColor: e.target.value })}
                  className="h-4 w-5 rounded border border-[#3f3f4a] bg-transparent cursor-pointer"
                />
              </div>
            </div>
            <Slider
              value={[overlay.strokeColor ? (overlay.strokeWidth ?? 4) : 0]}
              min={0}
              max={16}
              step={1}
              onValueChange={([v]) =>
                onUpdate({
                  strokeColor: v === 0 ? null : overlay.strokeColor || "#000000",
                  strokeWidth: v,
                })
              }
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] text-[#a1a1aa]">
              <span>Shadow</span>
              <input
                type="color"
                aria-label="Shadow color"
                value={
                  overlay.shadowColor && overlay.shadowColor.startsWith("#")
                    ? overlay.shadowColor
                    : "#000000"
                }
                onChange={(e) =>
                  onUpdate({
                    shadowColor: e.target.value,
                    shadowBlur: Math.max(4, overlay.shadowBlur ?? 8),
                  })
                }
                className="h-4 w-5 rounded border border-[#3f3f4a] bg-transparent cursor-pointer"
              />
            </div>
            <Slider
              value={[overlay.shadowBlur ?? 0]}
              min={0}
              max={36}
              step={1}
              onValueChange={([v]) =>
                onUpdate({
                  shadowBlur: v,
                  shadowColor: v > 0 ? overlay.shadowColor || "rgba(0,0,0,0.85)" : null,
                })
              }
            />
          </div>
        </div>

        {/* Position & Rotation */}
        <div className="space-y-2 pt-1 border-t border-[#23232c]">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-[10px] text-[#a1a1aa] block mb-0.5">Position X (%)</span>
              <Input
                type="number"
                min={0}
                max={100}
                value={Math.round(overlay.x * 100)}
                onChange={(e) =>
                  onUpdate({
                    x: Math.max(0.02, Math.min(0.98, (Number(e.target.value) || 50) / 100)),
                  })
                }
                className="h-7 text-xs font-mono bg-[#18181d] border-[#272730]"
              />
            </div>
            <div>
              <span className="text-[10px] text-[#a1a1aa] block mb-0.5">Position Y (%)</span>
              <Input
                type="number"
                min={0}
                max={100}
                value={Math.round(overlay.y * 100)}
                onChange={(e) =>
                  onUpdate({
                    y: Math.max(0.02, Math.min(0.98, (Number(e.target.value) || 50) / 100)),
                  })
                }
                className="h-7 text-xs font-mono bg-[#18181d] border-[#272730]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#a1a1aa]">
              <span>Rotation</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[#c4b5fd]">{Math.round(overlay.rotation)}°</span>
                {overlay.rotation !== 0 && (
                  <button
                    type="button"
                    onClick={() => onUpdate({ rotation: 0 })}
                    title="Reset rotation"
                    className="text-[#a1a1aa] hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
            <Slider
              value={[overlay.rotation]}
              min={-180}
              max={180}
              step={1}
              onValueChange={([v]) => onUpdate({ rotation: v })}
            />
          </div>
        </div>

        {/* Duration & Animation Speed */}
        <div className="space-y-2 pt-1 border-t border-[#23232c]">
          <div className="grid grid-cols-3 gap-1.5">
            <div>
              <span className="text-[10px] text-[#a1a1aa] block mb-0.5">Start (s)</span>
              <Input
                type="number"
                step={0.1}
                min={0}
                value={overlay.startTime.toFixed(1)}
                onChange={(e) => {
                  const s = Math.max(0, Number(e.target.value) || 0);
                  onUpdate({
                    startTime: s,
                    endTime: Math.max(s + 0.5, overlay.endTime),
                  });
                }}
                className="h-7 text-xs font-mono bg-[#18181d] border-[#272730]"
              />
            </div>
            <div>
              <span className="text-[10px] text-[#a1a1aa] block mb-0.5">Duration (s)</span>
              <Input
                type="number"
                step={0.1}
                min={0.5}
                value={duration.toFixed(1)}
                onChange={(e) => {
                  const d = Math.max(0.5, Number(e.target.value) || 0.5);
                  onUpdate({ endTime: overlay.startTime + d });
                }}
                className="h-7 text-xs font-mono bg-[#18181d] border-[#272730]"
              />
            </div>
            <div>
              <span className="text-[10px] text-[#a1a1aa] block mb-0.5">End (s)</span>
              <Input
                type="number"
                step={0.1}
                min={0.5}
                value={overlay.endTime.toFixed(1)}
                onChange={(e) => {
                  const end = Math.max(overlay.startTime + 0.5, Number(e.target.value) || 1);
                  onUpdate({ endTime: end });
                }}
                className="h-7 text-xs font-mono bg-[#18181d] border-[#272730]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-[#a1a1aa]">
              <span>Animation Speed</span>
              <span className="font-mono text-[#c4b5fd]">
                {(overlay.animSpeed ?? 1).toFixed(2)}x
              </span>
            </div>
            <Slider
              value={[overlay.animSpeed ?? 1]}
              min={0.25}
              max={3}
              step={0.05}
              onValueChange={([v]) => onUpdate({ animSpeed: v })}
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: "preset", label: "Preset" },
                { id: "fade", label: "Fade" },
                { id: "pop", label: "Pop" },
                { id: "slide-up", label: "Slide" },
                { id: "none", label: "None" },
              ] as Array<{ id: TextAnimationId; label: string }>
            ).map((anim) => (
              <button
                key={anim.id}
                type="button"
                onClick={() => onUpdate({ animation: anim.id })}
                className={`px-2 h-6 rounded-[4px] border text-[10px] ${
                  overlay.animation === anim.id
                    ? "border-[#8b5cf6] bg-[#8b5cf6]/25 text-white"
                    : "border-[#272730] bg-[#18181d] text-[#a1a1aa]"
                }`}
              >
                {anim.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
