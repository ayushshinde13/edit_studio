"use client";

import * as React from "react";
import {
  Type,
  Upload,
  Download,
  RotateCw,
  RotateCcw,
  Trash2,
  Plus,
  X,
  Layers,
  FlipHorizontal2,
  Minus,
  ArrowUp,
  ArrowDown,
  Copy,
  ImagePlus,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Pipette,
  ScanText,
  MousePointer2,
  Sliders,
  Sparkles,
  PaintBucket,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { Input } from "@/design-system/primitives/input";
import { analytics } from "@/lib/analytics/tracker";
import { inpaintCanvasRegion } from "@/lib/image/imageProcessing";
import {
  scheduleToolWorkspaceSave,
  flushToolWorkspaceSave,
  loadToolWorkspace,
} from "@/lib/storage/indexeddb";

type InteractionTool = "select" | "replaceText" | "recolorArea" | "eyedropper";

interface ColorRegionEdit {
  id: string;
  label: string;
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
  sourceColor: string;
  targetColor: string;
  tolerance: number;
  preserveShading: boolean;
}

interface TextCoverPatch {
  x: number; // normalized 0..1 of photo area
  y: number;
  w: number;
  h: number;
  fillMode: "solid" | "inpaint";
  fillColor: string;
}

interface ImageOverlay {
  id: string;
  kind: "text" | "logo";
  content: string;
  coverPatch?: TextCoverPatch;
  logoDataUrl?: string;
  logoAspectRatio?: number;
  borderRadius?: number; // 0..50% for logo clipping
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
  fontFamily?: string;
  bgColor?: string | null;
  strokeColor?: string | null;
  x: number; // normalized 0..1 of photo area
  y: number; // normalized 0..1 of photo area
  color: string;
  size: number;
  rotation: number; // degrees (-180..180)
  flipX?: boolean;
  opacity?: number; // 10..100 percent
}

interface RichTextRun {
  text: string;
  bold: boolean;
  color: string;
}

const FONT_PRESETS = [
  { id: "sans", label: "Sans", css: "Inter, system-ui, -apple-system, sans-serif" },
  { id: "arial", label: "Clean", css: "Arial, Helvetica, sans-serif" },
  { id: "serif", label: "Serif", css: 'Georgia, "Times New Roman", serif' },
  { id: "mono", label: "Mono", css: '"Courier New", monospace' },
  { id: "impact", label: "Poster", css: 'Impact, "Arial Black", sans-serif' },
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

const TEXT_BG_PRESETS: Array<{ label: string; value: string | null }> = [
  { label: "None", value: null },
  { label: "Dark", value: "rgba(17, 24, 39, 0.8)" },
  { label: "Light", value: "rgba(255, 255, 255, 0.9)" },
  { label: "Red", value: "rgba(220, 38, 38, 0.92)" },
  { label: "Gold", value: "rgba(250, 204, 21, 0.92)" },
];

const TEXT_STROKE_PRESETS: Array<{ label: string; value: string | null }> = [
  { label: "None", value: null },
  { label: "Black", value: "#000000" },
  { label: "White", value: "#ffffff" },
];

const REGION_COLOR_PRESETS = [
  "#1e3a8a", // Navy Blue
  "#2563eb", // Royal Blue
  "#0f766e", // Deep Teal
  "#15803d", // Forest Green
  "#7c3aed", // Royal Purple
  "#18181b", // Charcoal Black
  "#b45309", // Warm Gold/Amber
  "#dc2626", // Crimson Red
  "#eff6ff", // Soft Ice Blue (for middle/paper)
  "#fefce8", // Warm Cream (for middle/paper)
  "#f3f4f6", // Cool Light Gray
  "#ffffff", // Pure White
];

function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace("#", "").trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((c) => c + c)
          .join("")
      : cleaned.padEnd(6, "0");
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function detectDominantColorInRect(
  baseCanvas: HTMLCanvasElement,
  normRect: { x: number; y: number; w: number; h: number }
): string {
  const ctx = baseCanvas.getContext("2d");
  if (!ctx) return "#ffffff";
  const W = baseCanvas.width;
  const H = baseCanvas.height;
  const rx = Math.max(0, Math.floor(normRect.x * W));
  const ry = Math.max(0, Math.floor(normRect.y * H));
  const rw = Math.max(2, Math.min(W - rx, Math.round(normRect.w * W)));
  const rh = Math.max(2, Math.min(H - ry, Math.round(normRect.h * H)));

  const imgData = ctx.getImageData(rx, ry, rw, rh).data;
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  const stepX = Math.max(1, Math.floor(rw / 60));
  const stepY = Math.max(1, Math.floor(rh / 60));

  for (let py = 0; py < rh; py += stepY) {
    for (let px = 0; px < rw; px += stepX) {
      const idx = (py * rw + px) * 4;
      if (imgData[idx + 3] < 20) continue;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.count += 1;
        existing.r += r;
        existing.g += g;
        existing.b += b;
      } else {
        buckets.set(key, { count: 1, r, g, b });
      }
    }
  }

  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const entry of buckets.values()) {
    if (!best || entry.count > best.count) best = entry;
  }
  if (!best) return "#ffffff";
  return rgbToHex(best.r / best.count, best.g / best.count, best.b / best.count);
}

function detectDocumentBands(baseCanvas: HTMLCanvasElement): {
  headerEndY: number;
  footerStartY: number;
} {
  const ctx = baseCanvas.getContext("2d");
  if (!ctx) return { headerEndY: 0.14, footerStartY: 0.9 };
  const W = baseCanvas.width;
  const H = baseCanvas.height;
  if (H < 20 || W < 10) return { headerEndY: 0.14, footerStartY: 0.9 };

  const data = ctx.getImageData(0, 0, W, H).data;
  const rowColor = (y: number): [number, number, number] => {
    const step = Math.max(1, Math.floor(W / 32));
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let x = Math.floor(W * 0.08); x < Math.floor(W * 0.92); x += step) {
      const idx = (y * W + x) * 4;
      r += data[idx];
      g += data[idx + 1];
      b += data[idx + 2];
      n += 1;
    }
    return n > 0 ? [r / n, g / n, b / n] : [255, 255, 255];
  };

  const mid = rowColor(Math.floor(H * 0.5));
  const rowDist = (c: [number, number, number]) =>
    Math.hypot(c[0] - mid[0], c[1] - mid[1], c[2] - mid[2]);

  let headerEndY = 0.14;
  const topDist = rowDist(rowColor(Math.min(H - 1, Math.floor(H * 0.03))));
  if (topDist > 26) {
    let run = 0;
    for (let y = Math.floor(H * 0.02); y < Math.floor(H * 0.42); y++) {
      if (rowDist(rowColor(y)) < 24) {
        run += 1;
        if (run >= 3) {
          headerEndY = Math.max(0.05, (y - 2) / H);
          break;
        }
      } else {
        run = 0;
      }
    }
  }

  let footerStartY = 0.9;
  const botDist = rowDist(rowColor(Math.max(0, Math.floor(H * 0.97))));
  if (botDist > 26) {
    let run = 0;
    for (let y = Math.floor(H * 0.98); y > Math.floor(H * 0.58); y--) {
      if (rowDist(rowColor(y)) < 24) {
        run += 1;
        if (run >= 3) {
          footerStartY = Math.min(0.95, (y + 3) / H);
          break;
        }
      } else {
        run = 0;
      }
    }
  }

  if (footerStartY <= headerEndY + 0.1) {
    return { headerEndY: 0.14, footerStartY: 0.9 };
  }
  return { headerEndY, footerStartY };
}

function applyColorRegionToCanvas(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  region: ColorRegionEdit
) {
  const rx = Math.max(0, Math.floor(region.x * canvasW));
  const ry = Math.max(0, Math.floor(region.y * canvasH));
  const rw = Math.max(1, Math.min(canvasW - rx, Math.ceil(region.w * canvasW)));
  const rh = Math.max(1, Math.min(canvasH - ry, Math.ceil(region.h * canvasH)));

  const imgData = ctx.getImageData(rx, ry, rw, rh);
  const data = imgData.data;
  const [sr, sg, sb] = hexToRgb(region.sourceColor);
  const [tr, tg, tb] = hexToRgb(region.targetColor);
  const tol = Math.max(10, region.tolerance);
  const srcLum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
  const safeSrcLum = Math.max(24, srcLum);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 10) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const dist = Math.hypot(r - sr, g - sg, b - sb);
    if (dist > tol) continue;

    const blend = dist <= tol * 0.52 ? 1 : 1 - (dist - tol * 0.52) / (tol * 0.48);
    let nr = tr;
    let ng = tg;
    let nb = tb;

    if (region.preserveShading) {
      const pixLum = 0.299 * r + 0.587 * g + 0.114 * b;
      const ratio =
        srcLum >= 215
          ? Math.max(0.86, Math.min(1.04, pixLum / safeSrcLum))
          : Math.max(0.72, Math.min(1.28, pixLum / safeSrcLum));
      nr = Math.min(255, Math.max(0, tr * ratio));
      ng = Math.min(255, Math.max(0, tg * ratio));
      nb = Math.min(255, Math.max(0, tb * ratio));
    }

    data[i] = Math.round(r + (nr - r) * blend);
    data[i + 1] = Math.round(g + (ng - g) * blend);
    data[i + 2] = Math.round(b + (nb - b) * blend);
  }

  ctx.putImageData(imgData, rx, ry);
}

function normalizeDeg(deg: number): number {
  let d = Math.round(deg) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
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

function stripRichTextMarkup(raw: string): string {
  return raw
    .replace(/\{(#[0-9a-fA-F]{3,8}):([\s\S]*?)\}/g, "$2")
    .replace(/\*\*([\s\S]*?)\*\*/g, "$1");
}

function parseRichTextSegment(
  segment: string,
  bold: boolean,
  color: string,
  out: RichTextRun[]
) {
  let i = 0;
  let buffer = "";
  const flush = () => {
    if (buffer.length > 0) {
      out.push({ text: buffer, bold, color });
      buffer = "";
    }
  };

  while (i < segment.length) {
    if (segment[i] === "{") {
      const rest = segment.slice(i);
      const match = rest.match(/^\{(#[0-9a-fA-F]{3,8}):([\s\S]*?)\}/);
      if (match) {
        flush();
        parseRichTextSegment(match[2], bold, match[1], out);
        i += match[0].length;
        continue;
      }
    }
    if (segment[i] === "*" && segment[i + 1] === "*") {
      const closeIdx = segment.indexOf("**", i + 2);
      if (closeIdx > i + 2) {
        flush();
        const inner = segment.slice(i + 2, closeIdx);
        parseRichTextSegment(inner, true, color, out);
        i = closeIdx + 2;
        continue;
      }
    }
    buffer += segment[i];
    i += 1;
  }
  flush();
}

function parseRichTextLines(
  raw: string,
  baseBold: boolean,
  baseColor: string
): RichTextRun[][] {
  const lines = raw.split(/\r?\n/);
  return lines.map((line) => {
    if (!line) return [{ text: " ", bold: baseBold, color: baseColor }];
    const runs: RichTextRun[] = [];
    parseRichTextSegment(line, baseBold, baseColor, runs);
    return runs.length > 0 ? runs : [{ text: line, bold: baseBold, color: baseColor }];
  });
}

/** Sample background color, foreground ink color, and text height inside a selected region of the base image */
function analyzeSelectedRegion(
  baseCanvas: HTMLCanvasElement,
  normRect: { x: number; y: number; w: number; h: number }
): {
  bgHex: string;
  fgHex: string;
  suggestedMode: "solid" | "inpaint";
  estimatedFontRatio: number;
} {
  const ctx = baseCanvas.getContext("2d");
  if (!ctx) {
    return { bgHex: "#ffffff", fgHex: "#111827", suggestedMode: "solid", estimatedFontRatio: 0.55 };
  }

  const W = baseCanvas.width;
  const H = baseCanvas.height;
  const rx = Math.max(0, Math.floor(normRect.x * W));
  const ry = Math.max(0, Math.floor(normRect.y * H));
  const rw = Math.max(4, Math.min(W - rx, Math.round(normRect.w * W)));
  const rh = Math.max(4, Math.min(H - ry, Math.round(normRect.h * H)));

  const imgData = ctx.getImageData(rx, ry, rw, rh).data;

  // 1. Sample perimeter border pixels for background color & flatness
  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];

  for (let py = 0; py < rh; py++) {
    for (let px = 0; px < rw; px++) {
      if (py <= 1 || py >= rh - 2 || px <= 1 || px >= rw - 2) {
        const idx = (py * rw + px) * 4;
        borderR.push(imgData[idx]);
        borderG.push(imgData[idx + 1]);
        borderB.push(imgData[idx + 2]);
      }
    }
  }

  const median = (arr: number[]) => {
    if (arr.length === 0) return 128;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const bgR = median(borderR);
  const bgG = median(borderG);
  const bgB = median(borderB);

  let borderDiffSum = 0;
  for (let i = 0; i < borderR.length; i++) {
    borderDiffSum +=
      Math.abs(borderR[i] - bgR) + Math.abs(borderG[i] - bgG) + Math.abs(borderB[i] - bgB);
  }
  const avgBorderVariance = borderR.length > 0 ? borderDiffSum / (borderR.length * 3) : 0;
  // Flat banners have tiny border color variance (< 14); textured photos use Smart Inpaint
  const suggestedMode: "solid" | "inpaint" = avgBorderVariance < 14 ? "solid" : "inpaint";

  // 2. Find foreground text pixels contrasting against background
  let fgRSum = 0;
  let fgGSum = 0;
  let fgBSum = 0;
  let fgWeightSum = 0;
  let minFgY = rh;
  let maxFgY = 0;

  for (let py = 1; py < rh - 1; py++) {
    for (let px = 1; px < rw - 1; px++) {
      const idx = (py * rw + px) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      if (dist > 42) {
        fgRSum += r * dist;
        fgGSum += g * dist;
        fgBSum += b * dist;
        fgWeightSum += dist;
        if (py < minFgY) minFgY = py;
        if (py > maxFgY) maxFgY = py;
      }
    }
  }

  let fgHex = bgR * 0.299 + bgG * 0.587 + bgB * 0.114 > 140 ? "#111827" : "#ffffff";
  if (fgWeightSum > 0) {
    fgHex = rgbToHex(fgRSum / fgWeightSum, fgGSum / fgWeightSum, fgBSum / fgWeightSum);
  }

  const detectedSpan = maxFgY > minFgY ? maxFgY - minFgY : rh * 0.55;
  const estimatedFontRatio = Math.max(0.25, Math.min(0.85, detectedSpan / rh));

  return {
    bgHex: rgbToHex(bgR, bgG, bgB),
    fgHex,
    suggestedMode,
    estimatedFontRatio,
  };
}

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
        className={`flex items-center justify-between ${
          smallLabel ? "text-[11px]" : "text-xs"
        } text-[#6b7280] dark:text-[#a1a1aa]`}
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

export default function ImageEditorPage() {
  const [imageSrc, setImageSrc] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState<string>("");
  const [imageVersion, setImageVersion] = React.useState(0);
  const [isDraggingFile, setIsDraggingFile] = React.useState(false);

  // Canvas Interaction Tool
  const [activeTool, setActiveTool] = React.useState<InteractionTool>("select");
  const [eyedropperTarget, setEyedropperTarget] = React.useState<
    "text" | "patch" | "regionSource"
  >("text");
  const [dragSelectionRect, setDragSelectionRect] = React.useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);

  // Section / Region Color Replacements (Header, Middle, Footer, or Custom Area)
  const [colorRegions, setColorRegions] = React.useState<ColorRegionEdit[]>([]);
  const [selectedColorRegionId, setSelectedColorRegionId] = React.useState<string | null>(null);

  // Color & transform edits
  const [brightness, setBrightness] = React.useState(100);
  const [contrast, setContrast] = React.useState(100);
  const [saturation, setSaturation] = React.useState(100);
  const [rotation, setRotation] = React.useState(0);
  const [flipH, setFlipH] = React.useState(false);

  // Overlays (Text, Replaced Text Patches & Logos)
  const [textInput, setTextInput] = React.useState("");
  const [textColor, setTextColor] = React.useState("#ffffff");
  const [textSize, setTextSize] = React.useState(28);
  const [textBold, setTextBold] = React.useState(false);
  const [textItalic, setTextItalic] = React.useState(false);
  const [textAlign, setTextAlign] = React.useState<"left" | "center" | "right">("left");
  const [textFontFamily, setTextFontFamily] = React.useState(FONT_PRESETS[0].css);
  const [textBgColor, setTextBgColor] = React.useState<string | null>(null);
  const [textStrokeColor, setTextStrokeColor] = React.useState<string | null>(null);
  const [logoSize, setLogoSize] = React.useState(120);
  const [overlays, setOverlays] = React.useState<ImageOverlay[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = React.useState<string | null>(null);
  const [assetLoadVersion, setAssetLoadVersion] = React.useState(0);
  const [canvasCursor, setCanvasCursor] = React.useState<string>("default");

  // Export options
  const [exportFormat, setExportFormat] = React.useState<
    "image/png" | "image/jpeg" | "image/webp"
  >("image/png");
  const [exportQuality, setExportQuality] = React.useState(92);

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = React.useRef<HTMLImageElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);
  const objectUrlRef = React.useRef<string | null>(null);
  const logoImagesRef = React.useRef<Map<string, HTMLImageElement>>(new Map());
  const selectedTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  const draggingOverlayIdRef = React.useRef<string | null>(null);
  const dragBoxStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const resizingOverlayRef = React.useRef<{
    id: string;
    startDist: number;
    startSize: number;
    kind: ImageOverlay["kind"];
  } | null>(null);
  const rotatingOverlayRef = React.useRef<{ id: string } | null>(null);
  const overlayBoxesRef = React.useRef<
    Map<string, { px: number; py: number; boxW: number; boxH: number; rotation: number }>
  >(new Map());
  const overlayIdCounterRef = React.useRef<number>(0);

  // Cache inpainted canvas per patch signature to avoid re-running ray inpaint on drag
  const inpaintCacheRef = React.useRef<Map<string, HTMLCanvasElement>>(new Map());
  const uploadedFileRef = React.useRef<File | null>(null);
  const hasRestoredRef = React.useRef(false);

  React.useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  const loadFile = React.useCallback((file: File, resetEdits = true) => {
    if (!file.type.startsWith("image/")) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    uploadedFileRef.current = file;
    setFileName(file.name);
    setImageSrc(url);
    if (resetEdits) {
      setBrightness(100);
      setContrast(100);
      setSaturation(100);
      setRotation(0);
      setFlipH(false);
      setOverlays([]);
      setSelectedOverlayId(null);
      setColorRegions([]);
      setSelectedColorRegionId(null);
      setActiveTool("replaceText");
    }
    inpaintCacheRef.current.clear();

    const img = new Image();
    img.onload = () => {
      loadedImageRef.current = img;
      setImageVersion((v) => v + 1);
    };
    img.src = url;
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("image-editor", projectId).then((ws) => {
      if (cancelled) return;
      if (ws && ws.files[0]) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        if (typeof st.brightness === "number") setBrightness(st.brightness);
        if (typeof st.contrast === "number") setContrast(st.contrast);
        if (typeof st.saturation === "number") setSaturation(st.saturation);
        if (typeof st.rotation === "number") setRotation(st.rotation);
        if (typeof st.flipH === "boolean") setFlipH(st.flipH);
        if (Array.isArray(st.overlays)) setOverlays(st.overlays as ImageOverlay[]);
        if (Array.isArray(st.colorRegions)) setColorRegions(st.colorRegions as ColorRegionEdit[]);
        loadFile(ws.files[0].file, false);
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
        toolId: "image-editor",
        toolName: "Image Editor",
        category: "image",
        type: "photo",
        route: "/creative/image-editor",
        files: [{ file: f }],
        state: {
          brightness,
          contrast,
          saturation,
          rotation,
          flipH,
          overlays,
          colorRegions,
        },
      },
      240
    );
    return () => {
      flushToolWorkspaceSave("image-editor");
    };
  }, [imageSrc, imageVersion, brightness, contrast, saturation, rotation, flipH, overlays, colorRegions]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
    e.target.value = "";
  };

  // Renders base transformed image + optional cover patches + overlays
  const buildBaseTransformedCanvas = React.useCallback(
    (img: HTMLImageElement, targetW: number, targetH: number) => {
      const base = document.createElement("canvas");
      base.width = targetW;
      base.height = targetH;
      const bctx = base.getContext("2d");
      if (!bctx) return base;

      bctx.save();
      bctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
      bctx.translate(targetW / 2, targetH / 2);
      bctx.rotate((rotation * Math.PI) / 180);
      if (flipH) bctx.scale(-1, 1);

      const isRotated90 = Math.abs(rotation) % 180 === 90;
      const drawW = isRotated90 ? targetH : targetW;
      const drawH = isRotated90 ? targetW : targetH;
      bctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      bctx.restore();
      return base;
    },
    [brightness, contrast, saturation, rotation, flipH]
  );

  const renderEditorScene = React.useCallback(
    (
      canvas: HTMLCanvasElement,
      img: HTMLImageElement,
      maxPreviewDim: number | null,
      forExport = false
    ) => {
      const isRotated90 = Math.abs(rotation) % 180 === 90;
      const natW = isRotated90 ? img.height : img.width;
      const natH = isRotated90 ? img.width : img.height;

      let outW = natW;
      let outH = natH;
      if (maxPreviewDim !== null) {
        const scale = Math.min(1, maxPreviewDim / Math.max(natW, natH));
        outW = Math.max(1, Math.round(natW * scale));
        outH = Math.max(1, Math.round(natH * scale));
      }

      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // 1. Base transformed photo
      const baseCanvas = buildBaseTransformedCanvas(img, outW, outH);
      ctx.clearRect(0, 0, outW, outH);
      ctx.drawImage(baseCanvas, 0, 0);

      // 2. Render any existing-text cover patches BEFORE drawing new text/logos
      for (const item of overlays) {
        if (!item.coverPatch) continue;
        const p = item.coverPatch;
        const px = p.x * outW;
        const py = p.y * outH;
        const pw = Math.max(4, p.w * outW);
        const ph = Math.max(4, p.h * outH);

        if (p.fillMode === "inpaint") {
          const cacheKey = `${forExport ? "exp" : "prev"}_${outW}x${outH}_${item.id}_${p.x.toFixed(4)}_${p.y.toFixed(4)}_${p.w.toFixed(4)}_${p.h.toFixed(4)}_${brightness}_${contrast}_${saturation}_${rotation}_${flipH}`;
          let inpainted = inpaintCacheRef.current.get(cacheKey);
          if (!inpainted) {
            const maskCanvas = document.createElement("canvas");
            maskCanvas.width = outW;
            maskCanvas.height = outH;
            const mctx = maskCanvas.getContext("2d");
            if (mctx) {
              mctx.fillStyle = "#ffffff";
              mctx.fillRect(px, py, pw, ph);
              inpainted = inpaintCanvasRegion(baseCanvas, maskCanvas);
              inpaintCacheRef.current.set(cacheKey, inpainted);
              if (inpaintCacheRef.current.size > 24) {
                const firstKey = inpaintCacheRef.current.keys().next().value;
                if (firstKey) inpaintCacheRef.current.delete(firstKey);
              }
            }
          }
          if (inpainted) {
            ctx.drawImage(inpainted, px, py, pw, ph, px, py, pw, ph);
          }
        } else {
          // Solid match with subtle 1px radial edge feather so patches blend seamlessly
          ctx.save();
          ctx.fillStyle = p.fillColor;
          ctx.fillRect(px, py, pw, ph);
          ctx.restore();
        }

        // Subtle dashed indicator when selected in editor
        if (!forExport && item.id === selectedOverlayId) {
          ctx.save();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(px, py, pw, ph);
          ctx.restore();
        }
      }

      // 2.5 Apply Section / Region Color Swaps (after cover patches so old-text patches recolor seamlessly too!)
      for (const region of colorRegions) {
        applyColorRegionToCanvas(ctx, outW, outH, region);
      }

      if (!forExport && selectedColorRegionId) {
        const activeRegion = colorRegions.find((r) => r.id === selectedColorRegionId);
        if (activeRegion) {
          ctx.save();
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(
            activeRegion.x * outW,
            activeRegion.y * outH,
            activeRegion.w * outW,
            activeRegion.h * outH
          );
          ctx.restore();
        }
      }

      // 3. Render replacement text & logo overlays
      if (!forExport) {
        overlayBoxesRef.current.clear();
      }
      const overlayScale = outW / 700;

      for (const item of overlays) {
        const px = item.x * outW;
        const py = item.y * outH;
        const drawSize = Math.max(10, Math.round(item.size * overlayScale));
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
        ctx.textBaseline = "middle";

        let boxW = drawSize + 14;
        let boxH = drawSize + 14;

        if (item.kind === "text") {
          const fontFam = item.fontFamily || FONT_PRESETS[0].css;
          const isItalic = Boolean(item.italic);
          const alignMode = item.align || "center";
          const displayStr = item.content.trim().length > 0 ? item.content : "";

          if (displayStr.length > 0) {
            const richLines = parseRichTextLines(
              item.content,
              item.bold ?? false,
              item.color
            );
            const lineHeight = Math.round(drawSize * 1.24);
            const lineMetrics = richLines.map((runs) => {
              let lineWidth = 0;
              const runWidths = runs.map((run) => {
                ctx.font = `${isItalic ? "italic " : ""}${run.bold ? "700" : "400"} ${drawSize}px ${fontFam}`;
                const w = ctx.measureText(run.text).width;
                lineWidth += w;
                return w;
              });
              return { runs, runWidths, lineWidth };
            });

            const maxLineW = lineMetrics.reduce((m, l) => Math.max(m, l.lineWidth), drawSize);
            const totalTextH = lineHeight * lineMetrics.length;
            const padX = Math.max(10, Math.round(drawSize * 0.42));
            const padY = Math.max(6, Math.round(drawSize * 0.26));

            if (item.bgColor) {
              const bgW = maxLineW + padX * 2;
              const bgH = totalTextH + padY * 1.4;
              const rx = Math.min(18, Math.round(drawSize * 0.28));
              ctx.save();
              ctx.fillStyle = item.bgColor;
              ctx.beginPath();
              ctx.roundRect(-bgW / 2, -bgH / 2, bgW, bgH, rx);
              ctx.fill();
              ctx.restore();
            }

            ctx.textAlign = "left";
            const startY = -((lineMetrics.length - 1) * lineHeight) / 2;
            lineMetrics.forEach((lm, lineIdx) => {
              let cursorX = -lm.lineWidth / 2;
              if (alignMode === "left") cursorX = -maxLineW / 2;
              else if (alignMode === "right") cursorX = maxLineW / 2 - lm.lineWidth;

              const lineY = startY + lineIdx * lineHeight;
              lm.runs.forEach((run, runIdx) => {
                ctx.font = `${isItalic ? "italic " : ""}${run.bold ? "700" : "400"} ${drawSize}px ${fontFam}`;
                if (item.strokeColor) {
                  ctx.strokeStyle = item.strokeColor;
                  ctx.lineWidth = Math.max(2, Math.round(drawSize * 0.1));
                  ctx.lineJoin = "round";
                  ctx.strokeText(run.text, cursorX, lineY);
                }
                ctx.fillStyle = run.color;
                ctx.fillText(run.text, cursorX, lineY);
                cursorX += lm.runWidths[runIdx];
              });
            });

            boxW = Math.max(drawSize, maxLineW) + (item.bgColor ? padX * 2 + 6 : 20);
            boxH = totalTextH + (item.bgColor ? padY * 1.4 + 6 : 14);
          } else {
            // Blank text (patch-only erase mode)
            boxW = item.coverPatch ? Math.max(28, item.coverPatch.w * outW) : 48;
            boxH = item.coverPatch ? Math.max(22, item.coverPatch.h * outH) : 28;
          }
        } else if (item.kind === "logo" && item.logoDataUrl) {
          const logoImg = logoImagesRef.current.get(item.id);
          if (!logoImg && item.logoDataUrl) {
            const imgEl = new Image();
            imgEl.onload = () => {
              logoImagesRef.current.set(item.id, imgEl);
              setAssetLoadVersion((v) => v + 1);
            };
            imgEl.src = item.logoDataUrl;
          }
          const ratio =
            item.logoAspectRatio && item.logoAspectRatio > 0 ? item.logoAspectRatio : 1;
          const drawW = ratio >= 1 ? drawSize : drawSize * ratio;
          const drawH = ratio >= 1 ? drawSize / ratio : drawSize;
          if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
            ctx.save();
            const radiusPct = Math.max(0, Math.min(50, item.borderRadius ?? 0));
            if (radiusPct > 0) {
              const rPx = (Math.min(drawW, drawH) * radiusPct) / 100;
              ctx.beginPath();
              ctx.roundRect(-drawW / 2, -drawH / 2, drawW, drawH, rPx);
              ctx.clip();
            }
            ctx.drawImage(logoImg, -drawW / 2, -drawH / 2, drawW, drawH);
            ctx.restore();
          }
          boxW = drawW + 12;
          boxH = drawH + 12;
        }
        ctx.restore();

        if (!forExport) {
          overlayBoxesRef.current.set(item.id, { px, py, boxW, boxH, rotation: itemRot });
        }

        if (!forExport && item.id === selectedOverlayId) {
          const left = -boxW / 2;
          const top = -boxH / 2;
          ctx.strokeStyle = "#fb6b6a";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(left, top, boxW, boxH);

          // Rotation handle
          const rotHandleY = top - Math.max(18, Math.min(26, outW * 0.03));
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(0, top);
          ctx.lineTo(0, rotHandleY);
          ctx.stroke();

          const handleR = Math.max(5, Math.min(7, outW * 0.008));
          ctx.fillStyle = "#fb6b6a";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, rotHandleY, handleR + 1, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          const corners: Array<[number, number]> = [
            [left, top],
            [left + boxW, top],
            [left, top + boxH],
            [left + boxW, top + boxH],
          ];
          for (const [cx, cy] of corners) {
            ctx.fillStyle = "#ffffff";
            ctx.strokeStyle = "#fb6b6a";
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(cx, cy, handleR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 4. Active drag-box preview for "Edit Text in Image"
      if (!forExport && dragSelectionRect) {
        ctx.save();
        const sx = dragSelectionRect.x * outW;
        const sy = dragSelectionRect.y * outH;
        const sw = dragSelectionRect.w * outW;
        const sh = dragSelectionRect.h * outH;
        ctx.fillStyle = "rgba(251, 107, 106, 0.16)";
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = "#fb6b6a";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.restore();
      }
    },
    [
      rotation,
      brightness,
      contrast,
      saturation,
      flipH,
      buildBaseTransformedCanvas,
      overlays,
      selectedOverlayId,
      colorRegions,
      selectedColorRegionId,
      dragSelectionRect,
      assetLoadVersion,
    ]
  );

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const img = loadedImageRef.current;
    if (!canvas || !img) return;
    renderEditorScene(canvas, img, 1100, false);
  }, [imageVersion, renderEditorScene]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      canvasX: (clientX - rect.left) * scaleX,
      canvasY: (clientY - rect.top) * scaleY,
      normX: Math.max(0, Math.min(1, ((clientX - rect.left) * scaleX) / canvas.width)),
      normY: Math.max(0, Math.min(1, ((clientY - rect.top) * scaleY) / canvas.height)),
    };
  };

  const isInsideOverlayBox = (
    canvasX: number,
    canvasY: number,
    box: { px: number; py: number; boxW: number; boxH: number; rotation: number }
  ) => {
    const { lx, ly } = toLocalBoxCoords(canvasX, canvasY, box);
    return (
      lx >= -box.boxW / 2 - 4 &&
      lx <= box.boxW / 2 + 4 &&
      ly >= -box.boxH / 2 - 4 &&
      ly <= box.boxH / 2 + 4
    );
  };

  const hitCornerHandle = (canvasX: number, canvasY: number, overlayId: string) => {
    const canvas = canvasRef.current;
    const box = overlayBoxesRef.current.get(overlayId);
    if (!canvas || !box) return null;
    const { lx, ly } = toLocalBoxCoords(canvasX, canvasY, box);
    const halfW = box.boxW / 2;
    const halfH = box.boxH / 2;
    const tol = Math.max(12, canvas.width * 0.02);
    const corners: Array<{ x: number; y: number; cursor: string }> = [
      { x: -halfW, y: -halfH, cursor: "nwse-resize" },
      { x: halfW, y: -halfH, cursor: "nesw-resize" },
      { x: -halfW, y: halfH, cursor: "nesw-resize" },
      { x: halfW, y: halfH, cursor: "nwse-resize" },
    ];
    for (const c of corners) {
      if (Math.hypot(lx - c.x, ly - c.y) <= tol) return { ...c, box };
    }
    return null;
  };

  const hitRotateHandle = (canvasX: number, canvasY: number, overlayId: string) => {
    const canvas = canvasRef.current;
    const box = overlayBoxesRef.current.get(overlayId);
    if (!canvas || !box) return false;
    const { lx, ly } = toLocalBoxCoords(canvasX, canvasY, box);
    const rotHandleY = -box.boxH / 2 - Math.max(18, Math.min(26, canvas.width * 0.03));
    const tol = Math.max(12, canvas.width * 0.022);
    return Math.hypot(lx, ly - rotHandleY) <= tol;
  };

  const updateOverlaySize = (id: string, nextSize: number) => {
    const target = overlays.find((o) => o.id === id);
    if (!target) return;
    const maxS = target.kind === "text" ? 200 : 480;
    const clamped = Math.max(8, Math.min(maxS, Math.round(nextSize)));
    setOverlays((prev) =>
      prev.map((item) => (item.id === id ? { ...item, size: clamped } : item))
    );
    if (target.kind === "text") setTextSize(clamped);
    else setLogoSize(clamped);
  };

  const updateOverlayProps = (id: string, patch: Partial<ImageOverlay>) => {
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
    const copy: ImageOverlay = {
      ...src,
      coverPatch: src.coverPatch ? { ...src.coverPatch } : undefined,
      id: `${src.kind}-${overlayIdCounterRef.current}`,
      x: Math.min(0.92, src.x + 0.04),
      y: Math.min(0.92, src.y + 0.04),
    };
    setOverlays((prev) => [...prev, copy]);
    setSelectedOverlayId(copy.id);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = toCanvasCoords(e.clientX, e.clientY);
    const canvas = canvasRef.current;
    const img = loadedImageRef.current;
    if (!coords || !canvas || !img) return;

    if (activeTool === "eyedropper") {
      const baseCanvas = buildBaseTransformedCanvas(img, canvas.width, canvas.height);
      const bctx = baseCanvas.getContext("2d");
      if (bctx) {
        const px = Math.max(0, Math.min(baseCanvas.width - 1, Math.round(coords.canvasX)));
        const py = Math.max(0, Math.min(baseCanvas.height - 1, Math.round(coords.canvasY)));
        const d = bctx.getImageData(px, py, 1, 1).data;
        const picked = rgbToHex(d[0], d[1], d[2]);
        if (eyedropperTarget === "patch" && selectedOverlayId) {
          const sel = overlays.find((o) => o.id === selectedOverlayId);
          if (sel?.coverPatch) {
            updateOverlayProps(sel.id, {
              coverPatch: { ...sel.coverPatch, fillMode: "solid", fillColor: picked },
            });
          }
        } else if (eyedropperTarget === "regionSource" && selectedColorRegionId) {
          updateColorRegion(selectedColorRegionId, { sourceColor: picked });
        } else {
          setTextColor(picked);
          if (selectedOverlayId) {
            const sel = overlays.find((o) => o.id === selectedOverlayId);
            if (sel?.kind === "text") {
              updateOverlayProps(sel.id, { color: picked });
            }
          }
        }
      }
      setActiveTool("select");
      return;
    }

    if (activeTool === "replaceText" || activeTool === "recolorArea") {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragBoxStartRef.current = { x: coords.normX, y: coords.normY };
      setDragSelectionRect({ x: coords.normX, y: coords.normY, w: 0, h: 0 });
      return;
    }

    // Select mode: check rotation & corner handles on selected overlay first
    if (selectedOverlayId) {
      if (hitRotateHandle(coords.canvasX, coords.canvasY, selectedOverlayId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
        rotatingOverlayRef.current = { id: selectedOverlayId };
        setCanvasCursor("grabbing");
        return;
      }

      const hitCorner = hitCornerHandle(coords.canvasX, coords.canvasY, selectedOverlayId);
      const selectedItem = overlays.find((o) => o.id === selectedOverlayId);
      if (hitCorner && selectedItem) {
        e.currentTarget.setPointerCapture(e.pointerId);
        const startDist = Math.max(
          10,
          Math.hypot(coords.canvasX - hitCorner.box.px, coords.canvasY - hitCorner.box.py)
        );
        resizingOverlayRef.current = {
          id: selectedItem.id,
          startDist,
          startSize: selectedItem.size,
          kind: selectedItem.kind,
        };
        return;
      }
    }

    // Hit test overlay boxes (top-most first)
    for (let i = overlays.length - 1; i >= 0; i--) {
      const ov = overlays[i];
      const box = overlayBoxesRef.current.get(ov.id);
      if (box && isInsideOverlayBox(coords.canvasX, coords.canvasY, box)) {
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingOverlayIdRef.current = ov.id;
        setSelectedOverlayId(ov.id);
        setSelectedColorRegionId(null);
        if (ov.kind === "text") {
          setTextSize(ov.size);
          setTextColor(ov.color);
          setTextBold(ov.bold ?? false);
          setTextItalic(Boolean(ov.italic));
          setTextAlign(ov.align || "center");
          setTextFontFamily(ov.fontFamily || FONT_PRESETS[0].css);
          setTextBgColor(ov.bgColor ?? null);
          setTextStrokeColor(ov.strokeColor ?? null);
        } else {
          setLogoSize(ov.size);
        }
        return;
      }
    }
    setSelectedOverlayId(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = toCanvasCoords(e.clientX, e.clientY);
    if (!coords) return;

    if (activeTool === "eyedropper") {
      if (canvasCursor !== "crosshair") setCanvasCursor("crosshair");
      return;
    }

    if (activeTool === "replaceText" || activeTool === "recolorArea") {
      if (dragBoxStartRef.current) {
        const sx = dragBoxStartRef.current.x;
        const sy = dragBoxStartRef.current.y;
        setDragSelectionRect({
          x: Math.min(sx, coords.normX),
          y: Math.min(sy, coords.normY),
          w: Math.abs(coords.normX - sx),
          h: Math.abs(coords.normY - sy),
        });
      }
      if (canvasCursor !== "crosshair") setCanvasCursor("crosshair");
      return;
    }

    if (rotatingOverlayRef.current) {
      const rotId = rotatingOverlayRef.current.id;
      const box = overlayBoxesRef.current.get(rotId);
      if (box) {
        const rawDeg =
          (Math.atan2(coords.canvasY - box.py, coords.canvasX - box.px) * 180) / Math.PI + 90;
        let nextDeg = normalizeDeg(rawDeg);
        if (e.shiftKey) nextDeg = normalizeDeg(Math.round(nextDeg / 15) * 15);
        else if (Math.abs(nextDeg) <= 3) nextDeg = 0;
        updateOverlayProps(rotId, { rotation: nextDeg });
      }
      return;
    }

    if (resizingOverlayRef.current) {
      const activeResize = resizingOverlayRef.current;
      const box = overlayBoxesRef.current.get(activeResize.id);
      if (box) {
        const curDist = Math.max(8, Math.hypot(coords.canvasX - box.px, coords.canvasY - box.py));
        const maxS = activeResize.kind === "text" ? 200 : 480;
        const nextSize = Math.max(
          8,
          Math.min(maxS, Math.round(activeResize.startSize * (curDist / activeResize.startDist)))
        );
        setOverlays((prev) =>
          prev.map((item) => (item.id === activeResize.id ? { ...item, size: nextSize } : item))
        );
        if (activeResize.kind === "text") setTextSize(nextSize);
        else setLogoSize(nextSize);
      }
      return;
    }

    if (draggingOverlayIdRef.current) {
      const dragId = draggingOverlayIdRef.current;
      setOverlays((prev) =>
        prev.map((item) =>
          item.id === dragId ? { ...item, x: coords.normX, y: coords.normY } : item
        )
      );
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
    if (
      (activeTool === "replaceText" || activeTool === "recolorArea") &&
      dragBoxStartRef.current &&
      dragSelectionRect
    ) {
      const rect = dragSelectionRect;
      dragBoxStartRef.current = null;
      setDragSelectionRect(null);

      // Ignore tiny accidental clicks (< 1.5% width & height)
      if (rect.w > 0.015 && rect.h > 0.015 && loadedImageRef.current && canvasRef.current) {
        const canvas = canvasRef.current;
        const baseCanvas = buildBaseTransformedCanvas(
          loadedImageRef.current,
          canvas.width,
          canvas.height
        );

        if (activeTool === "recolorArea") {
          const domHex = detectDominantColorInRect(baseCanvas, rect);
          const lum = (() => {
            const [r, g, b] = hexToRgb(domHex);
            return 0.299 * r + 0.587 * g + 0.114 * b;
          })();
          overlayIdCounterRef.current += 1;
          const newRegion: ColorRegionEdit = {
            id: `region-${overlayIdCounterRef.current}`,
            label: `Custom Area #${colorRegions.length + 1}`,
            x: rect.x,
            y: rect.y,
            w: rect.w,
            h: rect.h,
            sourceColor: domHex,
            targetColor: lum > 200 ? "#eff6ff" : "#1e3a8a",
            tolerance: 65,
            preserveShading: true,
          };
          setColorRegions((prev) => [...prev, newRegion]);
          setSelectedColorRegionId(newRegion.id);
          setSelectedOverlayId(null);
          setActiveTool("select");
        } else {
          const analysis = analyzeSelectedRegion(baseCanvas, rect);
          const boxHeightOn700 = (rect.h * canvas.height) / (canvas.width / 700);
          const matchedSize = Math.max(
            10,
            Math.min(180, Math.round(boxHeightOn700 * analysis.estimatedFontRatio))
          );

          overlayIdCounterRef.current += 1;
          const newItem: ImageOverlay = {
            id: `text-${overlayIdCounterRef.current}`,
            kind: "text",
            content: "Type replacement text",
            coverPatch: {
              x: rect.x,
              y: rect.y,
              w: rect.w,
              h: rect.h,
              fillMode: analysis.suggestedMode,
              fillColor: analysis.bgHex,
            },
            bold: false,
            italic: false,
            align: "center",
            fontFamily: textFontFamily,
            x: rect.x + rect.w / 2,
            y: rect.y + rect.h / 2,
            color: analysis.fgHex,
            size: matchedSize,
            rotation: 0,
            opacity: 100,
          };

          setOverlays((prev) => [...prev, newItem]);
          setSelectedOverlayId(newItem.id);
          setSelectedColorRegionId(null);
          setTextSize(matchedSize);
          setTextColor(analysis.fgHex);
          setActiveTool("select");

          // Auto-focus & select text so user can immediately start typing!
          requestAnimationFrame(() => {
            if (selectedTextareaRef.current) {
              selectedTextareaRef.current.focus();
              selectedTextareaRef.current.select();
            }
          });
        }
      }
    }

    draggingOverlayIdRef.current = null;
    resizingOverlayRef.current = null;
    rotatingOverlayRef.current = null;
  };

  const updateColorRegion = (id: string, patch: Partial<ColorRegionEdit>) => {
    setColorRegions((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  };

  const addPresetColorRegion = (section: "header" | "middle" | "footer") => {
    const img = loadedImageRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const baseCanvas = buildBaseTransformedCanvas(img, canvas.width, canvas.height);
    const { headerEndY, footerStartY } = detectDocumentBands(baseCanvas);

    let rect = { x: 0, y: 0, w: 1, h: headerEndY };
    let label = "Header Section";
    if (section === "middle") {
      rect = {
        x: 0,
        y: headerEndY,
        w: 1,
        h: Math.max(0.1, footerStartY - headerEndY),
      };
      label = "Middle Body Section";
    } else if (section === "footer") {
      rect = {
        x: 0,
        y: footerStartY,
        w: 1,
        h: Math.max(0.04, 1 - footerStartY),
      };
      label = "Footer Section";
    }

    const domHex = detectDominantColorInRect(baseCanvas, rect);
    const [r, g, b] = hexToRgb(domHex);
    const isLightBg = 0.299 * r + 0.587 * g + 0.114 * b > 200;

    // Replace existing preset region with same label if already added, otherwise append
    const existing = colorRegions.find((cr) => cr.label === label);
    if (existing) {
      setSelectedColorRegionId(existing.id);
      setSelectedOverlayId(null);
      setActiveTool("select");
      return;
    }

    overlayIdCounterRef.current += 1;
    const newRegion: ColorRegionEdit = {
      id: `region-${overlayIdCounterRef.current}`,
      label,
      ...rect,
      sourceColor: domHex,
      targetColor: isLightBg ? "#eff6ff" : section === "footer" ? "#0f766e" : "#1e3a8a",
      tolerance: 65,
      preserveShading: true,
    };
    setColorRegions((prev) => [...prev, newRegion]);
    setSelectedColorRegionId(newRegion.id);
    setSelectedOverlayId(null);
    setActiveTool("select");
  };

  const handleAddText = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const content = textInput.trim();
    if (!content) return;
    overlayIdCounterRef.current += 1;
    const newItem: ImageOverlay = {
      id: `text-${overlayIdCounterRef.current}`,
      kind: "text",
      content,
      bold: textBold,
      italic: textItalic,
      align: textAlign,
      fontFamily: textFontFamily,
      bgColor: textBgColor,
      strokeColor: textStrokeColor,
      x: 0.5,
      y: 0.5,
      color: textColor,
      size: textSize,
      rotation: 0,
      opacity: 100,
    };
    setOverlays((prev) => [...prev, newItem]);
    setSelectedOverlayId(newItem.id);
    setSelectedColorRegionId(null);
    setTextInput("");
    setActiveTool("select");
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) return;
      const logoImg = new Image();
      logoImg.onload = () => {
        overlayIdCounterRef.current += 1;
        const id = `logo-${overlayIdCounterRef.current}`;
        const aspect =
          logoImg.naturalHeight > 0 ? logoImg.naturalWidth / logoImg.naturalHeight : 1;
        logoImagesRef.current.set(id, logoImg);
        const offset = (overlays.length % 4) * 0.04;
        const cleanName = file.name.replace(/\.[^/.]+$/, "");
        const newItem: ImageOverlay = {
          id,
          kind: "logo",
          content: cleanName || "Logo",
          logoDataUrl: dataUrl,
          logoAspectRatio: aspect,
          borderRadius: 0,
          x: Math.min(0.82, 0.5 + offset),
          y: Math.min(0.82, 0.5 + offset),
          color: "#ffffff",
          size: logoSize,
          rotation: 0,
          flipX: false,
          opacity: 100,
        };
        setOverlays((prev) => [...prev, newItem]);
        setSelectedOverlayId(id);
        setSelectedColorRegionId(null);
        setActiveTool("select");
        setAssetLoadVersion((v) => v + 1);
      };
      logoImg.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const formatSelectedWordInOverlay = (
    overlay: ImageOverlay,
    styleAction: { type: "bold" } | { type: "color"; color: string }
  ) => {
    const textarea = selectedTextareaRef.current;
    const raw = overlay.content;
    if (!textarea) return;
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    if (start >= end) return;

    const selectedSlice = raw.slice(start, end);
    let replacement = selectedSlice;
    if (styleAction.type === "bold") {
      if (
        selectedSlice.startsWith("**") &&
        selectedSlice.endsWith("**") &&
        selectedSlice.length > 4
      ) {
        replacement = selectedSlice.slice(2, -2);
      } else {
        replacement = `**${selectedSlice}**`;
      }
    } else {
      const existingColorMatch = selectedSlice.match(/^\{(#[0-9a-fA-F]{3,8}):([\s\S]*)\}$/);
      const inner = existingColorMatch ? existingColorMatch[2] : selectedSlice;
      replacement = `{${styleAction.color}:${inner}}`;
    }

    const updated = raw.slice(0, start) + replacement + raw.slice(end);
    updateOverlayProps(overlay.id, { content: updated });
    requestAnimationFrame(() => {
      if (selectedTextareaRef.current) {
        selectedTextareaRef.current.focus();
        selectedTextareaRef.current.setSelectionRange(start, start + replacement.length);
      }
    });
  };

  const expandSelectedPatch = (overlay: ImageOverlay, delta: number) => {
    if (!overlay.coverPatch) return;
    const p = overlay.coverPatch;
    const nextX = Math.max(0, p.x - delta);
    const nextY = Math.max(0, p.y - delta);
    const nextW = Math.max(0.01, Math.min(1 - nextX, p.w + delta * 2));
    const nextH = Math.max(0.01, Math.min(1 - nextY, p.h + delta * 2));
    updateOverlayProps(overlay.id, {
      coverPatch: { ...p, x: nextX, y: nextY, w: nextW, h: nextH },
    });
  };

  const handleResetAll = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setRotation(0);
    setFlipH(false);
    setOverlays([]);
    setSelectedOverlayId(null);
    setColorRegions([]);
    setSelectedColorRegionId(null);
    inpaintCacheRef.current.clear();
  };

  const handleExport = () => {
    const img = loadedImageRef.current;
    if (!img) return;
    const exportCanvas = document.createElement("canvas");
    renderEditorScene(exportCanvas, img, null, true);

    let targetCanvas = exportCanvas;
    if (exportFormat === "image/jpeg") {
      const filled = document.createElement("canvas");
      filled.width = exportCanvas.width;
      filled.height = exportCanvas.height;
      const fctx = filled.getContext("2d");
      if (fctx) {
        fctx.fillStyle = "#ffffff";
        fctx.fillRect(0, 0, filled.width, filled.height);
        fctx.drawImage(exportCanvas, 0, 0);
        targetCanvas = filled;
      }
    }

    const ext =
      exportFormat === "image/jpeg" ? "jpg" : exportFormat === "image/webp" ? "webp" : "png";
    const q = exportFormat === "image/png" ? undefined : exportQuality / 100;
    const a = document.createElement("a");
    a.href = targetCanvas.toDataURL(exportFormat, q);
    const base = fileName.replace(/\.[^/.]+$/, "") || "photo";
    a.download = `editshub_${base}_${Date.now()}.${ext}`;
    a.click();
    analytics.track({ action: "tool_export", tool: "image_editor", category: "image" });
  };

  const selectedOverlay = selectedOverlayId
    ? overlays.find((o) => o.id === selectedOverlayId)
    : undefined;
  const selectedColorRegion = selectedColorRegionId
    ? colorRegions.find((r) => r.id === selectedColorRegionId)
    : undefined;

  // Build active edit badges
  const appliedEdits: Array<{ id: string; label: string; onClear?: () => void }> = [];
  if (brightness !== 100)
    appliedEdits.push({
      id: "brightness",
      label: `Brightness ${brightness}%`,
      onClear: () => setBrightness(100),
    });
  if (contrast !== 100)
    appliedEdits.push({
      id: "contrast",
      label: `Contrast ${contrast}%`,
      onClear: () => setContrast(100),
    });
  if (saturation !== 100)
    appliedEdits.push({
      id: "saturation",
      label: `Saturation ${saturation}%`,
      onClear: () => setSaturation(100),
    });
  if (rotation !== 0)
    appliedEdits.push({
      id: "rotation",
      label: `Rotated ${rotation}°`,
      onClear: () => setRotation(0),
    });
  if (flipH)
    appliedEdits.push({
      id: "flip",
      label: "Flipped Horiz.",
      onClear: () => setFlipH(false),
    });

  for (const reg of colorRegions) {
    appliedEdits.push({
      id: reg.id,
      label: `Color ${reg.label}: ${reg.sourceColor} -> ${reg.targetColor}`,
      onClear: () => {
        setColorRegions((prev) => prev.filter((item) => item.id !== reg.id));
        if (selectedColorRegionId === reg.id) setSelectedColorRegionId(null);
      },
    });
  }

  for (const ov of overlays) {
    const cleanText = ov.kind === "text" ? stripRichTextMarkup(ov.content) : ov.content;
    appliedEdits.push({
      id: ov.id,
      label:
        ov.kind === "text"
          ? ov.coverPatch
            ? cleanText.trim()
              ? `Replaced Text: "${cleanText}"`
              : "Erased Image Text"
            : `Text: "${cleanText}"`
          : `Logo: ${cleanText}`,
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
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        onChange={handleLogoUpload}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5e7eb] dark:border-[#27272a]">
        <div>
          <div className="flex items-center gap-2">
            <Type className="h-5 w-5 text-[#fb6b6a]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[#f4f4f5]">
              Photo Editor
            </h1>
          </div>
          <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa] mt-0.5">
            Edit existing text inside images, bold or recolor specific words, overlay brand logos, and export PNG/JPG/WebP.
          </p>
        </div>

        {imageSrc && (
          <div className="flex flex-wrap items-center gap-2">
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
            <div className="flex items-center rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] p-0.5">
              {(
                [
                  { id: "image/png", label: "PNG" },
                  { id: "image/jpeg", label: "JPG" },
                  { id: "image/webp", label: "WebP" },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => setExportFormat(fmt.id)}
                  className={`px-2 py-1 text-[10px] font-mono rounded-[4px] transition-colors ${
                    exportFormat === fmt.id
                      ? "bg-[#fb6b6a] text-white font-semibold"
                      : "text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#111827] dark:hover:text-[#f4f4f5]"
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>
            <Button onClick={handleExport} className="h-8 text-xs px-3">
              <Download className="h-3 w-3 mr-1" />
              Export{" "}
              {exportFormat === "image/jpeg"
                ? "JPG"
                : exportFormat === "image/webp"
                  ? "WebP"
                  : "PNG"}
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
              Upload any photo, banner, or card to edit text &amp; add logos
            </span>
            <span className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] mt-1">
              Supports JPG, PNG, WebP, AVIF (100% browser-side, zero uploads)
            </span>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Main Stage (8 cols) */}
          <div className="lg:col-span-8 space-y-3">
            {/* Compact Interactive Mode Toolbar */}
            <Card className="p-2.5 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={activeTool === "replaceText" ? "default" : "outline"}
                  onClick={() => setActiveTool("replaceText")}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <ScanText className="h-3.5 w-3.5 mr-1.5" />
                  Edit Text in Photo
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={activeTool === "recolorArea" ? "default" : "outline"}
                  onClick={() => setActiveTool("recolorArea")}
                  className="h-7 px-2.5 text-[11px]"
                  title="Drag any region (header, middle, footer) to swap its background color"
                >
                  <PaintBucket className="h-3.5 w-3.5 mr-1.5" />
                  Recolor Area
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={activeTool === "select" ? "default" : "outline"}
                  onClick={() => setActiveTool("select")}
                  className="h-7 px-2.5 text-[11px]"
                >
                  <MousePointer2 className="h-3.5 w-3.5 mr-1.5" />
                  Select / Move
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={activeTool === "eyedropper" ? "default" : "outline"}
                  onClick={() => {
                    setEyedropperTarget("text");
                    setActiveTool("eyedropper");
                  }}
                  className="h-7 px-2.5 text-[11px]"
                  title="Click any pixel on photo to pick its exact color"
                >
                  <Pipette className="h-3.5 w-3.5 mr-1.5" />
                  Pick Color
                </Button>
              </div>
              <span className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                {activeTool === "replaceText"
                  ? "Drag a rectangle over existing text in the photo to replace or erase it"
                  : activeTool === "recolorArea"
                    ? "Drag over any section (header, middle, footer) to change its color"
                    : activeTool === "eyedropper"
                      ? "Click anywhere on the image to sample color"
                      : "Click text or logo to edit, drag, resize, or rotate"}
              </span>
            </Card>

            {/* Preview Canvas */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] flex flex-col items-center justify-center min-h-[380px] overflow-hidden">
              <div className="canvas-checkerboard p-2 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a]">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ cursor: canvasCursor }}
                  className="max-w-full max-h-[58vh] object-contain block touch-none select-none"
                />
              </div>

              {/* Selected Overlay Live Editor Panel */}
              {selectedOverlay && (
                <div className="mt-3 w-full space-y-2.5 p-3 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#111827] dark:text-[#f4f4f5] truncate max-w-[230px]">
                      {selectedOverlay.kind === "text"
                        ? selectedOverlay.coverPatch
                          ? `Replaced Text: "${stripRichTextMarkup(selectedOverlay.content) || "(Erased)"}"`
                          : `Text: "${stripRichTextMarkup(selectedOverlay.content)}"`
                        : `Logo: ${selectedOverlay.content}`}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={selectedOverlay.flipX ? "default" : "outline"}
                        className="h-6 px-1.5 text-[10px]"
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

                  {selectedOverlay.kind === "text" && (
                    <div className="space-y-2.5 pt-2 border-t border-[#e5e7eb] dark:border-[#27272a]">
                      {/* Whole-text formatting row */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant={selectedOverlay.bold ? "default" : "outline"}
                            className="h-6 px-2 text-[10px]"
                            onClick={() => {
                              const nextBold = !selectedOverlay.bold;
                              setTextBold(nextBold);
                              updateOverlayProps(selectedOverlay.id, { bold: nextBold });
                            }}
                          >
                            <Bold className="h-3 w-3 mr-1" />
                            Bold All
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={selectedOverlay.italic ? "default" : "outline"}
                            className="h-6 px-2 text-[10px]"
                            onClick={() => {
                              const nextItalic = !selectedOverlay.italic;
                              setTextItalic(nextItalic);
                              updateOverlayProps(selectedOverlay.id, { italic: nextItalic });
                            }}
                          >
                            <Italic className="h-3 w-3 mr-1" />
                            Italic
                          </Button>
                          <div className="flex items-center rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] p-0.5 bg-white dark:bg-[#121215]">
                            {(
                              [
                                { id: "left", Icon: AlignLeft },
                                { id: "center", Icon: AlignCenter },
                                { id: "right", Icon: AlignRight },
                              ] as const
                            ).map(({ id, Icon }) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => {
                                  setTextAlign(id);
                                  updateOverlayProps(selectedOverlay.id, { align: id });
                                }}
                                className={`h-5 w-5 flex items-center justify-center rounded-[3px] ${
                                  (selectedOverlay.align || "center") === id
                                    ? "bg-[#fb6b6a] text-white"
                                    : "text-[#6b7280] dark:text-[#a1a1aa]"
                                }`}
                                title={`Align ${id}`}
                              >
                                <Icon className="h-3 w-3" />
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          {FONT_PRESETS.map((fp) => (
                            <button
                              key={fp.id}
                              type="button"
                              onClick={() => {
                                setTextFontFamily(fp.css);
                                updateOverlayProps(selectedOverlay.id, { fontFamily: fp.css });
                              }}
                              className={`px-1.5 h-6 rounded-[4px] border text-[10px] transition-colors ${
                                (selectedOverlay.fontFamily || FONT_PRESETS[0].css) === fp.css
                                  ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a] font-semibold"
                                  : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa]"
                              }`}
                              style={{ fontFamily: fp.css }}
                            >
                              {fp.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <textarea
                        ref={selectedTextareaRef}
                        rows={2}
                        value={selectedOverlay.content}
                        onChange={(e) =>
                          updateOverlayProps(selectedOverlay.id, { content: e.target.value })
                        }
                        placeholder="Type text (leave empty to only erase existing text in patch mode)..."
                        className="w-full rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] px-2.5 py-1.5 text-xs text-[#111827] dark:text-[#f4f4f5] focus:outline-none focus:ring-1 focus:ring-[#fb6b6a] resize-y"
                      />

                      {/* Particular word bold/color + whole text color */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[#6b7280] dark:text-[#a1a1aa] mr-0.5 font-medium">
                            Selected word:
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-6 px-2 text-[10px]"
                            title="Highlight word(s) above first, then click to bold just that part"
                            onClick={() =>
                              formatSelectedWordInOverlay(selectedOverlay, { type: "bold" })
                            }
                          >
                            <Bold className="h-2.5 w-2.5 mr-1" />
                            Bold Word
                          </Button>
                          {TEXT_COLOR_PRESETS.map((c) => (
                            <button
                              key={`sel-${c}`}
                              type="button"
                              title={`Color selected word ${c}`}
                              onClick={() =>
                                formatSelectedWordInOverlay(selectedOverlay, {
                                  type: "color",
                                  color: c,
                                })
                              }
                              className="h-4 w-4 rounded-full border border-[#d1d5db] dark:border-[#3f3f46] hover:scale-110 transition-transform"
                              style={{ backgroundColor: c }}
                            />
                          ))}
                          <label className="px-1.5 h-5 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] text-[9px] text-[#6b7280] dark:text-[#a1a1aa] cursor-pointer inline-flex items-center">
                            <input
                              type="color"
                              value={selectedOverlay.color}
                              onChange={(e) =>
                                formatSelectedWordInOverlay(selectedOverlay, {
                                  type: "color",
                                  color: e.target.value,
                                })
                              }
                              className="sr-only"
                            />
                            Custom
                          </label>
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          <span className="text-[#6b7280] dark:text-[#a1a1aa] mr-0.5 font-medium">
                            All text:
                          </span>
                          {TEXT_COLOR_PRESETS.map((c) => (
                            <button
                              key={`all-${c}`}
                              type="button"
                              onClick={() => {
                                setTextColor(c);
                                updateOverlayProps(selectedOverlay.id, { color: c });
                              }}
                              className={`h-4 w-4 rounded-full border transition-transform ${
                                selectedOverlay.color === c
                                  ? "ring-2 ring-[#fb6b6a] scale-110"
                                  : "border-[#d1d5db] dark:border-[#3f3f46]"
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                          <label className="px-1.5 h-5 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] text-[9px] text-[#6b7280] dark:text-[#a1a1aa] cursor-pointer inline-flex items-center">
                            <input
                              type="color"
                              value={selectedOverlay.color}
                              onChange={(e) => {
                                setTextColor(e.target.value);
                                updateOverlayProps(selectedOverlay.id, {
                                  color: e.target.value,
                                });
                              }}
                              className="sr-only"
                            />
                            Pick
                          </label>
                        </div>
                      </div>

                      {/* Cover patch settings if replacing image text */}
                      {selectedOverlay.coverPatch && (
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-[4px] bg-white dark:bg-[#121215] border border-[#e5e7eb] dark:border-[#27272a] text-[10px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#111827] dark:text-[#f4f4f5] flex items-center gap-1">
                              <Sparkles className="h-3 w-3 text-[#fb6b6a]" />
                              Old Text Cover:
                            </span>
                            {(["solid", "inpaint"] as const).map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() =>
                                  updateOverlayProps(selectedOverlay.id, {
                                    coverPatch: {
                                      ...selectedOverlay.coverPatch!,
                                      fillMode: m,
                                    },
                                  })
                                }
                                className={`px-1.5 h-5 rounded-[4px] border capitalize ${
                                  selectedOverlay.coverPatch!.fillMode === m
                                    ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a] font-semibold"
                                    : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa]"
                                }`}
                              >
                                {m === "solid" ? "Solid Match" : "Smart Inpaint"}
                              </button>
                            ))}
                            {selectedOverlay.coverPatch.fillMode === "solid" && (
                              <>
                                <input
                                  type="color"
                                  value={selectedOverlay.coverPatch.fillColor}
                                  onChange={(e) =>
                                    updateOverlayProps(selectedOverlay.id, {
                                      coverPatch: {
                                        ...selectedOverlay.coverPatch!,
                                        fillColor: e.target.value,
                                      },
                                    })
                                  }
                                  className="h-5 w-6 rounded cursor-pointer border border-[#e5e7eb] dark:border-[#27272a] bg-transparent p-0"
                                  title="Adjust cover background color"
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-5 px-1.5 text-[9px]"
                                  onClick={() => {
                                    setEyedropperTarget("patch");
                                    setActiveTool("eyedropper");
                                  }}
                                >
                                  <Pipette className="h-2.5 w-2.5 mr-1" />
                                  Sample BG
                                </Button>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <span className="text-[#6b7280] dark:text-[#a1a1aa]">Mask Box:</span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-5 px-1.5 text-[9px]"
                              onClick={() => expandSelectedPatch(selectedOverlay, -0.004)}
                            >
                              Shrink
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-5 px-1.5 text-[9px]"
                              onClick={() => expandSelectedPatch(selectedOverlay, 0.004)}
                            >
                              Expand
                            </Button>
                            {selectedOverlay.content.trim().length > 0 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-5 px-1.5 text-[9px] text-[#fb6b6a]"
                                onClick={() =>
                                  updateOverlayProps(selectedOverlay.id, { content: "" })
                                }
                              >
                                Erase Only
                              </Button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Backdrop Pill & Outline */}
                      <div className="flex flex-wrap items-center gap-3 text-[10px]">
                        <div className="flex items-center gap-1">
                          <span className="text-[#6b7280] dark:text-[#a1a1aa]">Backdrop:</span>
                          {TEXT_BG_PRESETS.map((bg) => (
                            <button
                              key={bg.label}
                              type="button"
                              onClick={() => {
                                setTextBgColor(bg.value);
                                updateOverlayProps(selectedOverlay.id, { bgColor: bg.value });
                              }}
                              className={`px-1.5 h-5 rounded-[4px] border transition-colors ${
                                (selectedOverlay.bgColor ?? null) === bg.value
                                  ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a] font-semibold"
                                  : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa]"
                              }`}
                            >
                              {bg.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-[#6b7280] dark:text-[#a1a1aa]">Outline:</span>
                          {TEXT_STROKE_PRESETS.map((st) => (
                            <button
                              key={st.label}
                              type="button"
                              onClick={() => {
                                setTextStrokeColor(st.value);
                                updateOverlayProps(selectedOverlay.id, { strokeColor: st.value });
                              }}
                              className={`px-1.5 h-5 rounded-[4px] border transition-colors ${
                                (selectedOverlay.strokeColor ?? null) === st.value
                                  ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a] font-semibold"
                                  : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa]"
                              }`}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedOverlay.kind === "logo" && (
                    <div className="flex items-center gap-2 pt-1 border-t border-[#e5e7eb] dark:border-[#27272a]">
                      <span className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa] w-24 shrink-0">
                        Corner Roundness
                      </span>
                      <Slider
                        value={[selectedOverlay.borderRadius ?? 0]}
                        min={0}
                        max={50}
                        step={1}
                        onValueChange={(v) =>
                          updateOverlayProps(selectedOverlay.id, { borderRadius: v[0] })
                        }
                      />
                      <span className="font-mono text-[10px] text-[#fb6b6a] w-9 text-right shrink-0">
                        {selectedOverlay.borderRadius ?? 0}%
                      </span>
                    </div>
                  )}

                  {/* Size, Angle, Opacity */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa] w-10 shrink-0">
                        Size
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-5 w-5 p-0 shrink-0"
                        onClick={() =>
                          updateOverlaySize(selectedOverlay.id, selectedOverlay.size - 2)
                        }
                      >
                        <Minus className="h-2.5 w-2.5" />
                      </Button>
                      <Slider
                        value={[selectedOverlay.size]}
                        min={8}
                        max={selectedOverlay.kind === "text" ? 200 : 480}
                        step={1}
                        onValueChange={(v) => updateOverlaySize(selectedOverlay.id, v[0])}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-5 w-5 p-0 shrink-0"
                        onClick={() =>
                          updateOverlaySize(selectedOverlay.id, selectedOverlay.size + 2)
                        }
                      >
                        <Plus className="h-2.5 w-2.5" />
                      </Button>
                      <span className="font-mono text-[10px] text-[#fb6b6a] w-9 text-right shrink-0">
                        {selectedOverlay.size}px
                      </span>
                    </div>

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
                        onClick={() => updateOverlayProps(selectedOverlay.id, { rotation: 0 })}
                        className="font-mono text-[10px] text-[#fb6b6a] w-9 text-right shrink-0 hover:underline"
                      >
                        {selectedOverlay.rotation || 0}°
                      </button>
                    </div>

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

              {/* Selected Color Region Inspector */}
              {selectedColorRegion && (
                <div className="mt-3 w-full space-y-2.5 p-3 rounded-[6px] border border-[#38bdf8]/40 bg-[#fbfbfb] dark:bg-[#18181c]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#111827] dark:text-[#f4f4f5] flex items-center gap-1.5">
                      <PaintBucket className="h-3.5 w-3.5 text-[#38bdf8]" />
                      {selectedColorRegion.label} Color Change
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateColorRegion(selectedColorRegion.id, {
                            preserveShading: !selectedColorRegion.preserveShading,
                          })
                        }
                        className={`px-2 h-6 rounded-[4px] border text-[10px] ${
                          selectedColorRegion.preserveShading
                            ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a] font-medium"
                            : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa]"
                        }`}
                      >
                        Keep Gradient
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setColorRegions((prev) =>
                            prev.filter((r) => r.id !== selectedColorRegion.id)
                          );
                          setSelectedColorRegionId(null);
                        }}
                        className="inline-flex items-center gap-1 px-1.5 h-6 text-[11px] text-[#fb6b6a] hover:underline font-medium"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                  </div>

                  {/* Color From -> Color To */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#e5e7eb] dark:border-[#27272a]">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-[#6b7280] dark:text-[#a1a1aa]">
                        <span>Replace Which Color?</span>
                        <span className="font-mono uppercase">{selectedColorRegion.sourceColor}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="color"
                          value={selectedColorRegion.sourceColor}
                          onChange={(e) =>
                            updateColorRegion(selectedColorRegion.id, {
                              sourceColor: e.target.value,
                            })
                          }
                          className="h-6 w-8 rounded cursor-pointer border border-[#e5e7eb] dark:border-[#27272a] bg-transparent p-0"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateColorRegion(selectedColorRegion.id, { sourceColor: "#ef0000" })
                          }
                          className="px-2 h-6 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] text-[10px] hover:border-[#fb6b6a]"
                        >
                          Red
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateColorRegion(selectedColorRegion.id, { sourceColor: "#ffffff" })
                          }
                          className="px-2 h-6 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] text-[10px] hover:border-[#fb6b6a]"
                        >
                          White
                        </button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[10px]"
                          onClick={() => {
                            setEyedropperTarget("regionSource");
                            setActiveTool("eyedropper");
                          }}
                        >
                          <Pipette className="h-3 w-3 mr-1" />
                          Pick on Photo
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-[#6b7280] dark:text-[#a1a1aa]">
                        <span>New Section Color</span>
                        <span className="font-mono uppercase">{selectedColorRegion.targetColor}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {REGION_COLOR_PRESETS.map((c) => (
                          <button
                            key={`reg-c-${c}`}
                            type="button"
                            onClick={() =>
                              updateColorRegion(selectedColorRegion.id, { targetColor: c })
                            }
                            className={`h-5 w-5 rounded-[3px] border transition-transform ${
                              selectedColorRegion.targetColor.toLowerCase() === c.toLowerCase()
                                ? "ring-2 ring-[#fb6b6a] scale-110"
                                : "border-[#d1d5db] dark:border-[#3f3f46]"
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                        <label className="px-1.5 h-5 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] text-[10px] font-mono text-[#6b7280] dark:text-[#a1a1aa] cursor-pointer inline-flex items-center">
                          <input
                            type="color"
                            value={selectedColorRegion.targetColor}
                            onChange={(e) =>
                              updateColorRegion(selectedColorRegion.id, {
                                targetColor: e.target.value,
                              })
                            }
                            className="sr-only"
                          />
                          Custom
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Bounds + Tolerance */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa] w-14 shrink-0">
                        Tolerance
                      </span>
                      <Slider
                        value={[selectedColorRegion.tolerance]}
                        min={15}
                        max={140}
                        step={1}
                        onValueChange={(v) =>
                          updateColorRegion(selectedColorRegion.id, { tolerance: v[0] })
                        }
                      />
                      <span className="font-mono text-[10px] text-[#fb6b6a] w-7 text-right">
                        {selectedColorRegion.tolerance}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa] w-12 shrink-0">
                        Top %
                      </span>
                      <Slider
                        value={[Math.round(selectedColorRegion.y * 100)]}
                        min={0}
                        max={95}
                        step={1}
                        onValueChange={(v) => {
                          const nextY = Math.min(0.95, v[0] / 100);
                          const bottom = Math.max(nextY + 0.02, selectedColorRegion.y + selectedColorRegion.h);
                          updateColorRegion(selectedColorRegion.id, {
                            y: nextY,
                            h: Math.min(1 - nextY, bottom - nextY),
                          });
                        }}
                      />
                      <span className="font-mono text-[10px] text-[#fb6b6a] w-8 text-right">
                        {Math.round(selectedColorRegion.y * 100)}%
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa] w-14 shrink-0">
                        Bottom %
                      </span>
                      <Slider
                        value={[Math.round((selectedColorRegion.y + selectedColorRegion.h) * 100)]}
                        min={3}
                        max={100}
                        step={1}
                        onValueChange={(v) => {
                          const nextBottom = Math.max(selectedColorRegion.y + 0.02, v[0] / 100);
                          updateColorRegion(selectedColorRegion.id, {
                            h: Math.min(1 - selectedColorRegion.y, nextBottom - selectedColorRegion.y),
                          });
                        }}
                      />
                      <span className="font-mono text-[10px] text-[#fb6b6a] w-8 text-right">
                        {Math.round((selectedColorRegion.y + selectedColorRegion.h) * 100)}%
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </Card>

            {/* Active Edits List */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-[#fb6b6a]" />
                  Active Layers &amp; Edits ({appliedEdits.length})
                </span>
                {appliedEdits.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#fb6b6a]"
                  >
                    Clear All
                  </button>
                )}
              </div>
              {appliedEdits.length === 0 ? (
                <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                  Drag over any existing text in the photo to replace it, add new rich text, or upload a logo.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {appliedEdits.map((edit) => (
                    <span
                      key={edit.id}
                      onClick={() => {
                        if (overlays.some((o) => o.id === edit.id)) {
                          setSelectedOverlayId(edit.id);
                          setSelectedColorRegionId(null);
                          setActiveTool("select");
                        } else if (colorRegions.some((r) => r.id === edit.id)) {
                          setSelectedColorRegionId(edit.id);
                          setSelectedOverlayId(null);
                          setActiveTool("select");
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] text-[11px] text-[#111827] dark:text-[#f4f4f5] cursor-pointer hover:border-[#fb6b6a]/60"
                    >
                      <span>{edit.label}</span>
                      {edit.onClear && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            edit.onClear?.();
                          }}
                          className="text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#fb6b6a]"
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

          {/* Right Panel (4 cols) — Text Replace, New Text, Logo, Adjustments */}
          <div className="lg:col-span-4 space-y-4">
            {/* 1. Replace Existing Image Text & Add Text */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-3">
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] pb-2 border-b border-[#e5e7eb] dark:border-[#27272a] flex items-center gap-1.5">
                <ScanText className="h-3.5 w-3.5 text-[#fb6b6a]" />
                <span>Edit Existing &amp; Add Text</span>
              </div>

              {/* Hero CTA: Edit Text Inside Uploaded Photo */}
              <div className="p-3 rounded-[6px] border border-[#fb6b6a]/30 bg-[#fb6b6a]/5 space-y-2">
                <div className="text-[11px] font-semibold text-[#111827] dark:text-[#f4f4f5]">
                  Replace Text Already on Image
                </div>
                <p className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa] leading-relaxed">
                  Click below and drag a box over any address, name, or line in the photo — we auto-match background &amp; text color so you can edit it cleanly.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant={activeTool === "replaceText" ? "default" : "outline"}
                  onClick={() => setActiveTool("replaceText")}
                  className="w-full h-8 text-xs font-semibold"
                >
                  <ScanText className="h-3.5 w-3.5 mr-1.5" />
                  {activeTool === "replaceText"
                    ? "Drag on Photo to Select Text..."
                    : "Select Existing Text on Image"}
                </Button>
              </div>

              {/* Add New Standalone Text */}
              <form onSubmit={handleAddText} className="space-y-2.5 pt-2 border-t border-[#e5e7eb] dark:border-[#27272a]">
                <div className="text-[11px] font-medium text-[#111827] dark:text-[#f4f4f5]">
                  Add New Text Anywhere
                </div>
                <div className="flex gap-1.5">
                  <Input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder="Type text to add..."
                    className="h-8 text-xs"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="h-8 px-2.5 text-xs shrink-0"
                    disabled={!textInput.trim()}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={textBold ? "default" : "outline"}
                    className="h-6 px-2 text-[10px]"
                    onClick={() => {
                      const next = !textBold;
                      setTextBold(next);
                      if (selectedOverlay?.kind === "text") {
                        updateOverlayProps(selectedOverlay.id, { bold: next });
                      }
                    }}
                  >
                    <Bold className="h-3 w-3 mr-1" />
                    Bold
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={textItalic ? "default" : "outline"}
                    className="h-6 px-2 text-[10px]"
                    onClick={() => {
                      const next = !textItalic;
                      setTextItalic(next);
                      if (selectedOverlay?.kind === "text") {
                        updateOverlayProps(selectedOverlay.id, { italic: next });
                      }
                    }}
                  >
                    <Italic className="h-3 w-3 mr-1" />
                    Italic
                  </Button>
                  {FONT_PRESETS.map((fp) => (
                    <button
                      key={`side-${fp.id}`}
                      type="button"
                      onClick={() => {
                        setTextFontFamily(fp.css);
                        if (selectedOverlay?.kind === "text") {
                          updateOverlayProps(selectedOverlay.id, { fontFamily: fp.css });
                        }
                      }}
                      className={`px-1.5 h-6 rounded-[4px] border text-[10px] transition-colors ${
                        textFontFamily === fp.css
                          ? "border-[#fb6b6a] bg-[#fb6b6a]/15 text-[#fb6b6a] font-semibold"
                          : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa]"
                      }`}
                      style={{ fontFamily: fp.css }}
                    >
                      {fp.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                    <span>Text Size</span>
                    <span className="font-mono text-[#fb6b6a]">{textSize}px</span>
                  </div>
                  <Slider
                    value={[textSize]}
                    min={8}
                    max={200}
                    step={1}
                    onValueChange={(v) => {
                      const nextSize = v[0];
                      setTextSize(nextSize);
                      if (selectedOverlay?.kind === "text") {
                        updateOverlayProps(selectedOverlay.id, { size: nextSize });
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
                    if (selectedOverlay?.kind === "text") {
                      updateOverlayProps(selectedOverlay.id, { color: c });
                    }
                  }}
                />
              </form>
            </Card>

            {/* 2. Change Section Color (Header / Middle / Footer / Custom) */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-3">
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] pb-2 border-b border-[#e5e7eb] dark:border-[#27272a] flex items-center gap-1.5">
                <PaintBucket className="h-3.5 w-3.5 text-[#38bdf8]" />
                <span>Change Section Color</span>
              </div>
              <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                Change red/white background colors independently in the Header, Middle body, or Footer — keeping text crisp &amp; untouched.
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => addPresetColorRegion("header")}
                  className="h-8 text-[11px]"
                >
                  Header
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => addPresetColorRegion("middle")}
                  className="h-8 text-[11px]"
                >
                  Middle
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => addPresetColorRegion("footer")}
                  className="h-8 text-[11px]"
                >
                  Footer
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant={activeTool === "recolorArea" ? "default" : "outline"}
                onClick={() => setActiveTool("recolorArea")}
                className="w-full h-8 text-xs"
              >
                <PaintBucket className="h-3.5 w-3.5 mr-1.5" />
                {activeTool === "recolorArea"
                  ? "Drag Any Area on Photo..."
                  : "Select Custom Area to Recolor"}
              </Button>

              {colorRegions.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-[#e5e7eb] dark:border-[#27272a]">
                  {colorRegions.map((reg) => (
                    <div
                      key={reg.id}
                      onClick={() => {
                        setSelectedColorRegionId(reg.id);
                        setSelectedOverlayId(null);
                      }}
                      className={`p-2 rounded-[6px] border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        selectedColorRegionId === reg.id
                          ? "border-[#38bdf8] bg-[#38bdf8]/10"
                          : "border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c]"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: reg.sourceColor }}
                        />
                        <span className="text-[10px] text-[#6b7280]">&rarr;</span>
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: reg.targetColor }}
                        />
                        <span className="text-[11px] font-medium text-[#111827] dark:text-[#f4f4f5] truncate">
                          {reg.label}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setColorRegions((prev) => prev.filter((r) => r.id !== reg.id));
                          if (selectedColorRegionId === reg.id) setSelectedColorRegionId(null);
                        }}
                        className="text-[#6b7280] hover:text-[#fb6b6a]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* 3. Add Logo / Custom Image */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-3">
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] pb-2 border-b border-[#e5e7eb] dark:border-[#27272a] flex items-center gap-1.5">
                <ImagePlus className="h-3.5 w-3.5 text-[#fb6b6a]" />
                <span>Add Logo / Image Overlay</span>
              </div>
              <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                Insert your brand logo, watermark, or PNG cutout directly onto the photo.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => logoInputRef.current?.click()}
                className="w-full h-9 text-xs border-dashed border-[#fb6b6a]/50 hover:bg-[#fb6b6a]/10 text-[#111827] dark:text-[#f4f4f5]"
              >
                <Upload className="h-3.5 w-3.5 mr-1.5 text-[#fb6b6a]" />
                Upload Logo (PNG / JPG / SVG)
              </Button>
            </Card>

            {/* 3. Quick Color Levels, Transform & Export */}
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-3">
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] pb-2 border-b border-[#e5e7eb] dark:border-[#27272a] flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-[#fb6b6a]" />
                <span>Adjustments &amp; Export</span>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                    <span>Brightness</span>
                    <span className="font-mono text-[#fb6b6a]">{brightness}%</span>
                  </div>
                  <Slider
                    value={[brightness]}
                    min={40}
                    max={180}
                    step={1}
                    onValueChange={(v) => setBrightness(v[0])}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                    <span>Contrast</span>
                    <span className="font-mono text-[#fb6b6a]">{contrast}%</span>
                  </div>
                  <Slider
                    value={[contrast]}
                    min={40}
                    max={180}
                    step={1}
                    onValueChange={(v) => setContrast(v[0])}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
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
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                >
                  <RotateCw className="h-3 w-3 mr-1" /> Rotate 90°
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => setFlipH((f) => !f)}
                >
                  <FlipHorizontal2 className="h-3 w-3 mr-1" /> Flip H
                </Button>
              </div>

              {exportFormat !== "image/png" && (
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                    <span>Export Quality</span>
                    <span className="font-mono text-[#fb6b6a]">{exportQuality}%</span>
                  </div>
                  <Slider
                    value={[exportQuality]}
                    min={20}
                    max={100}
                    step={1}
                    onValueChange={(v) => setExportQuality(v[0])}
                  />
                </div>
              )}

              <Button onClick={handleExport} className="w-full h-9 text-xs font-semibold">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Export Edited{" "}
                {exportFormat === "image/jpeg"
                  ? "JPG"
                  : exportFormat === "image/webp"
                    ? "WebP"
                    : "PNG"}
              </Button>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
