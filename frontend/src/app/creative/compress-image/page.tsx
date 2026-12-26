"use client";

import * as React from "react";
import {
  Minimize2,
  Upload,
  Download,
  FolderArchive,
  Trash2,
  CheckCircle2,
  Eye,
  X,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/design-system/primitives/input";
import { compressImage } from "@/lib/image/imageProcessing";
import { zipSync } from "fflate";
import { formatBytes } from "@/lib/utils";
import { analytics } from "@/lib/analytics/tracker";

interface CompressImageItem {
  id: string;
  file: File;
  previewUrl: string;
  originalWidth: number;
  originalHeight: number;
  compressedBlob?: Blob;
  compressedUrl?: string;
  compressedWidth?: number;
  compressedHeight?: number;
  compressedBytes?: number;
  usedQuality?: number;
  keptOriginal?: boolean;
  compressedKey?: string;
}

const TARGET_KB_PRESETS = [
  { label: "20 KB", kb: 20 },
  { label: "50 KB", kb: 50 },
  { label: "100 KB", kb: 100 },
  { label: "200 KB", kb: 200 },
  { label: "500 KB", kb: 500 },
  { label: "1 MB", kb: 1024 },
];

const QUALITY_PRESETS = [
  { label: "Light (85%)", q: 85 },
  { label: "Balanced (70%)", q: 70 },
  { label: "Strong (50%)", q: 50 },
  { label: "Ultra Tiny (30%)", q: 30 },
];

const DIMENSION_CAPS = [
  { label: "Original", px: 0 },
  { label: "1920 px", px: 1920 },
  { label: "1280 px", px: 1280 },
  { label: "800 px", px: 800 },
];

export default function CompressImagePage() {
  const [items, setItems] = React.useState<CompressImageItem[]>([]);
  const [mode, setMode] = React.useState<"quality" | "targetSize">("quality");
  const [qualityPercent, setQualityPercent] = React.useState(75);
  const [targetSizeKB, setTargetSizeKB] = React.useState(100);
  const [targetSizeInput, setTargetSizeInput] = React.useState("100");
  const [format, setFormat] = React.useState<"image/webp" | "image/jpeg" | "image/png">("image/webp");
  const [maxDimension, setMaxDimension] = React.useState<number>(0);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isDone, setIsDone] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [compareItemId, setCompareItemId] = React.useState<string | null>(null);
  const [showOriginalInCompare, setShowOriginalInCompare] = React.useState(false);

  const itemsRef = React.useRef<CompressImageItem[]>([]);

  React.useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  React.useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
        if (item.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
      }
    };
  }, []);

  const loadImage = (src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files) return;
    const validFiles = Array.from(files)
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, 50);
    if (validFiles.length === 0) return;

    const loaded: CompressImageItem[] = [];
    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImage(url);
        loaded.push({
          id: `${Date.now()}-${i}-${file.name}`,
          file,
          previewUrl: url,
          originalWidth: img.width,
          originalHeight: img.height,
        });
      } catch {
        URL.revokeObjectURL(url);
      }
    }

    if (loaded.length > 0) {
      setItems((prev) => [...prev, ...loaded].slice(0, 50));
      setIsDone(false);
    }
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        if (target.compressedUrl) URL.revokeObjectURL(target.compressedUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
    if (compareItemId === id) setCompareItemId(null);
  };

  const clearAll = () => {
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
      if (item.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
    }
    setItems([]);
    setCompareItemId(null);
    setIsDone(false);
  };

  const itemsSignature = React.useMemo(
    () => items.map((it) => it.id).join("|"),
    [items]
  );

  const settingsKey = `${mode}|${qualityPercent}|${targetSizeKB}|${format}|${maxDimension}`;

  // Debounced live compression preview across queued images
  React.useEffect(() => {
    const snapshot = itemsRef.current;
    if (snapshot.length === 0) return;
    let cancelled = false;
    setIsDone(false);

    const timer = setTimeout(async () => {
      setIsProcessing(true);
      try {
        const resultsById = new Map<
          string,
          {
            compressedBlob: Blob;
            compressedUrl: string;
            compressedWidth: number;
            compressedHeight: number;
            compressedBytes: number;
            usedQuality: number;
            keptOriginal?: boolean;
            compressedKey: string;
          }
        >();

        await Promise.all(
          snapshot.map(async (item) => {
            try {
              const img = await loadImage(item.previewUrl);
              const res = await compressImage(img, {
                mode,
                format,
                quality: qualityPercent / 100,
                targetSizeKB: mode === "targetSize" ? Math.max(1, targetSizeKB) : undefined,
                maxDimension: maxDimension > 0 ? maxDimension : undefined,
                originalBlob: item.file,
                originalType: item.file.type,
              });
              if (cancelled) return;
              const compressedUrl = URL.createObjectURL(res.blob);
              resultsById.set(item.id, {
                compressedBlob: res.blob,
                compressedUrl,
                compressedWidth: res.width,
                compressedHeight: res.height,
                compressedBytes: res.blob.size,
                usedQuality: res.usedQuality,
                keptOriginal: res.keptOriginal,
                compressedKey: settingsKey,
              });
            } catch {
              // Keep existing item data on individual failure
            }
          })
        );

        if (cancelled) {
          for (const res of resultsById.values()) {
            URL.revokeObjectURL(res.compressedUrl);
          }
          return;
        }

        setItems((prev) =>
          prev.map((item) => {
            const next = resultsById.get(item.id);
            if (!next) return item;
            if (item.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
            return { ...item, ...next };
          })
        );
        setIsDone(true);
      } finally {
        if (!cancelled) setIsProcessing(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [itemsSignature, mode, qualityPercent, targetSizeKB, format, maxDimension, settingsKey]);

  const getExt = () => (format === "image/jpeg" ? "jpg" : format === "image/webp" ? "webp" : "png");

  const triggerDownloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const compressItemFresh = async (item: CompressImageItem) => {
    const img = await loadImage(item.previewUrl);
    return compressImage(img, {
      mode,
      format,
      quality: qualityPercent / 100,
      targetSizeKB: mode === "targetSize" ? Math.max(1, targetSizeKB) : undefined,
      maxDimension: maxDimension > 0 ? maxDimension : undefined,
      originalBlob: item.file,
      originalType: item.file.type,
    });
  };

  const handleDownloadSingle = async (item: CompressImageItem) => {
    const baseName = item.file.name.replace(/\.[^/.]+$/, "");
    const ext = getExt();
    if (item.compressedBlob && item.compressedKey === settingsKey) {
      triggerDownloadBlob(item.compressedBlob, `${baseName}_compressed.${ext}`);
      analytics.track({ action: "tool_export", tool: "compress_image", category: "image" });
      return;
    }
    const res = await compressItemFresh(item);
    triggerDownloadBlob(res.blob, `${baseName}_compressed.${ext}`);
    analytics.track({ action: "tool_export", tool: "compress_image", category: "image" });
  };

  const handleDownloadAll = async () => {
    if (items.length === 0) return;
    setIsProcessing(true);
    try {
      const ext = getExt();
      if (items.length === 1) {
        await handleDownloadSingle(items[0]);
        setStatusMessage("Compressed image downloaded!");
        return;
      }

      const filesMap: Record<string, Uint8Array> = {};
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        let blob =
          item.compressedBlob && item.compressedKey === settingsKey
            ? item.compressedBlob
            : undefined;
        if (!blob) {
          const res = await compressItemFresh(item);
          blob = res.blob;
        }
        const baseName = item.file.name.replace(/\.[^/.]+$/, "");
        const uniqueName = filesMap[`${baseName}.${ext}`]
          ? `${baseName}_${i + 1}.${ext}`
          : `${baseName}.${ext}`;
        filesMap[uniqueName] = new Uint8Array(await blob.arrayBuffer());
      }

      const zipped = zipSync(filesMap);
      const zipBuffer = zipped.buffer.slice(
        zipped.byteOffset,
        zipped.byteOffset + zipped.byteLength
      ) as ArrayBuffer;
      triggerDownloadBlob(
        new Blob([zipBuffer], { type: "application/zip" }),
        `compressed_images_${items.length}.zip`
      );
      analytics.track({ action: "tool_export", tool: "compress_image", category: "image" });
      setStatusMessage(`Downloaded ZIP of ${items.length} compressed images!`);
    } catch (err) {
      console.error(err);
      setStatusMessage("Failed to export compressed images");
    } finally {
      setIsProcessing(false);
    }
  };

  const totalOriginalBytes = items.reduce((acc, it) => acc + it.file.size, 0);
  const totalCompressedBytes = items.reduce(
    (acc, it) => acc + (it.compressedBytes ?? it.file.size),
    0
  );
  const totalSavedBytes = Math.max(0, totalOriginalBytes - totalCompressedBytes);
  const totalSavedPercent =
    totalOriginalBytes > 0
      ? Math.round(((totalOriginalBytes - totalCompressedBytes) / totalOriginalBytes) * 100)
      : 0;

  const compareItem = compareItemId ? items.find((it) => it.id === compareItemId) : null;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-[6px] bg-[#fb6b6a]/10 border border-[#fb6b6a]/20 flex items-center justify-center text-[#fb6b6a]">
            <Minimize2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#111827] dark:text-[#f4f4f5]">
              Image Compressor
            </h1>
            <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa]">
              Shrink photo file weight by quality % or exact target KB (WebP, JPEG, PNG) • Zero uploads.
            </p>
          </div>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={clearAll}
              className="text-xs h-8 border-[#e5e7eb] dark:border-[#27272a]"
            >
              Clear All
            </Button>
            <Button
              onClick={handleDownloadAll}
              disabled={isProcessing}
              size="sm"
              className="text-xs h-8 bg-[#fb6b6a] hover:bg-[#e55352] text-white"
            >
              {items.length > 1 ? (
                <>
                  <FolderArchive className="h-3.5 w-3.5 mr-1.5" />
                  Download ZIP ({items.length})
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                  Download Compressed
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      {/* Upload Dropzone when empty */}
      {items.length === 0 ? (
        <label className="block cursor-pointer">
          <div className="border-2 border-dashed border-[#e5e7eb] dark:border-[#27272a] hover:border-[#fb6b6a]/60 rounded-[8px] bg-[#fbfbfb] dark:bg-[#121215] p-12 text-center transition-colors">
            <div className="mx-auto h-12 w-12 rounded-full bg-[#fb6b6a]/10 text-[#fb6b6a] flex items-center justify-center mb-3">
              <Upload className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-[#111827] dark:text-[#f4f4f5] mb-1">
              Drop photos to compress or click to upload
            </p>
            <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa]">
              Supports PNG, JPG, WebP, BMP (up to 50 photos at once • 100% browser-side)
            </p>
          </div>
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
        </label>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Image Queue */}
          <div className="lg:col-span-7 space-y-3">
            {/* Total Savings Summary Banner */}
            <Card className="p-3.5 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-[6px] bg-[#10b981]/10 text-[#10b981] flex items-center justify-center">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
                    {items.length} {items.length === 1 ? "Photo" : "Photos"} Ready
                    {isProcessing ? " • Compressing..." : isDone ? " • Compressed" : ""}
                  </div>
                  <div className="text-[11px] font-mono text-[#6b7280] dark:text-[#a1a1aa]">
                    {formatBytes(totalOriginalBytes)} &rarr;{" "}
                    <span className="text-[#111827] dark:text-[#f4f4f5] font-semibold">
                      {formatBytes(totalCompressedBytes)}
                    </span>
                    {totalSavedBytes > 0 && (
                      <span className="ml-2 text-[#10b981] font-semibold">
                        ({totalSavedPercent}% smaller • saved {formatBytes(totalSavedBytes)})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <label className="cursor-pointer">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1.5 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] hover:border-[#fb6b6a]/50 text-[#111827] dark:text-[#f4f4f5]">
                  <Upload className="h-3 w-3" /> Add More
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
              </label>
            </Card>

            {/* Queue Items */}
            <div className="space-y-2.5">
              {items.map((item) => {
                const savedBytes = item.compressedBytes
                  ? item.file.size - item.compressedBytes
                  : 0;
                const savedPct =
                  item.compressedBytes && item.file.size > 0
                    ? Math.round((savedBytes / item.file.size) * 100)
                    : 0;

                return (
                  <Card
                    key={item.id}
                    className="p-3 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] flex items-center gap-3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.compressedUrl || item.previewUrl}
                      alt={item.file.name}
                      className="h-14 w-14 rounded-[4px] object-cover border border-[#e5e7eb] dark:border-[#27272a] shrink-0 bg-[#18181b]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] truncate">
                          {item.file.name}
                        </p>
                        {item.compressedBytes !== undefined && (
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-[4px] shrink-0 ${
                              savedPct >= 0
                                ? "bg-[#10b981]/10 text-[#10b981]"
                                : "bg-amber-500/10 text-amber-500"
                            }`}
                          >
                            {savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-[#6b7280] dark:text-[#a1a1aa]">
                        <span>
                          {item.originalWidth}x{item.originalHeight}
                          {item.compressedWidth &&
                          item.compressedHeight &&
                          (item.compressedWidth !== item.originalWidth ||
                            item.compressedHeight !== item.originalHeight)
                            ? ` -> ${item.compressedWidth}x${item.compressedHeight}`
                            : ""}
                        </span>
                        <span>
                          {formatBytes(item.file.size)} &rarr;{" "}
                          <strong className="text-[#111827] dark:text-[#f4f4f5]">
                            {item.compressedBytes ? formatBytes(item.compressedBytes) : "..."}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {item.compressedUrl && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setCompareItemId(item.id);
                            setShowOriginalInCompare(false);
                          }}
                          className="h-7 px-2 text-[11px] border-[#e5e7eb] dark:border-[#27272a]"
                          title="Compare Original vs Compressed"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownloadSingle(item)}
                        disabled={isProcessing}
                        className="h-7 px-2.5 text-[11px] border-[#e5e7eb] dark:border-[#27272a]"
                        title="Download Compressed File"
                      >
                        <Download className="h-3.5 w-3.5 mr-1" />
                        {getExt().toUpperCase()}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeItem(item.id)}
                        className="h-7 w-7 p-0 text-[#6b7280] hover:text-[#fb6b6a]"
                        title="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Right: Compression Controls */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-6">
            <Card className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
                  <SlidersHorizontal className="h-4 w-4 text-[#fb6b6a]" />
                  <span>Compression Settings</span>
                </div>
                {isDone && !isProcessing && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#10b981]">
                    <CheckCircle2 className="h-3 w-3" /> Live Updated
                  </span>
                )}
              </div>

              {/* Mode Switch */}
              <div className="space-y-1.5">
                <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                  Compression Mode
                </Label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[6px] bg-[#fbfbfb] dark:bg-[#18181b] border border-[#e5e7eb] dark:border-[#27272a]">
                  <button
                    type="button"
                    onClick={() => setMode("quality")}
                    className={`py-1.5 px-2.5 rounded-[4px] text-xs font-medium transition-colors ${
                      mode === "quality"
                        ? "bg-[#fb6b6a] text-white"
                        : "text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#111827] dark:hover:text-[#f4f4f5]"
                    }`}
                  >
                    Quality Slider
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("targetSize")}
                    className={`py-1.5 px-2.5 rounded-[4px] text-xs font-medium transition-colors ${
                      mode === "targetSize"
                        ? "bg-[#fb6b6a] text-white"
                        : "text-[#6b7280] dark:text-[#a1a1aa] hover:text-[#111827] dark:hover:text-[#f4f4f5]"
                    }`}
                  >
                    Target KB Size
                  </button>
                </div>
              </div>

              {mode === "quality" ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                      Compression Quality
                    </Label>
                    <span className="text-xs font-mono font-semibold text-[#fb6b6a]">
                      {qualityPercent}%
                    </span>
                  </div>
                  <Slider
                    value={[qualityPercent]}
                    min={10}
                    max={98}
                    step={1}
                    onValueChange={([v]) => setQualityPercent(v)}
                  />
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {QUALITY_PRESETS.map((p) => (
                      <button
                        key={p.q}
                        type="button"
                        onClick={() => setQualityPercent(p.q)}
                        className={`text-[11px] py-1.5 px-2 rounded-[4px] border text-left transition-colors ${
                          qualityPercent === p.q
                            ? "border-[#fb6b6a] bg-[#fb6b6a]/10 text-[#fb6b6a] font-medium"
                            : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa] hover:border-[#fb6b6a]/40"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                      Target File Size (KB)
                    </Label>
                    <span className="text-[11px] font-mono text-[#6b7280] dark:text-[#a1a1aa]">
                      Auto quality &amp; scale
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={1}
                      max={10240}
                      value={targetSizeInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setTargetSizeInput(raw);
                        const parsed = Math.round(Number(raw));
                        if (raw !== "" && Number.isFinite(parsed) && parsed >= 1 && parsed <= 10240) {
                          setTargetSizeKB(parsed);
                        }
                      }}
                      onBlur={() => {
                        const parsed = Math.round(Number(targetSizeInput));
                        const clamped =
                          Number.isFinite(parsed) && parsed >= 1
                            ? Math.min(10240, parsed)
                            : targetSizeKB;
                        setTargetSizeKB(clamped);
                        setTargetSizeInput(String(clamped));
                      }}
                      className="h-8 text-xs font-mono"
                    />
                    <span className="text-xs font-mono text-[#6b7280] dark:text-[#a1a1aa] shrink-0">
                      KB
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TARGET_KB_PRESETS.map((p) => (
                      <button
                        key={p.kb}
                        type="button"
                        onClick={() => {
                          setTargetSizeKB(p.kb);
                          setTargetSizeInput(String(p.kb));
                        }}
                        className={`text-[11px] py-1 px-2 rounded-[4px] border font-mono transition-colors ${
                          targetSizeKB === p.kb
                            ? "border-[#fb6b6a] bg-[#fb6b6a]/10 text-[#fb6b6a] font-semibold"
                            : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa] hover:border-[#fb6b6a]/40"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Output Format */}
              <div className="space-y-1.5">
                <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                  Output Format
                </Label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "image/webp", label: "WebP", note: "Smallest" },
                      { id: "image/jpeg", label: "JPEG", note: "Universal" },
                      { id: "image/png", label: "PNG", note: "Transparent" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFormat(f.id)}
                      className={`py-1.5 px-2 rounded-[4px] border text-center transition-colors ${
                        format === f.id
                          ? "border-[#fb6b6a] bg-[#fb6b6a]/10 text-[#fb6b6a]"
                          : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa]"
                      }`}
                    >
                      <div className="text-xs font-semibold">{f.label}</div>
                      <div className="text-[9px] opacity-80">{f.note}</div>
                    </button>
                  ))}
                </div>
                {format === "image/png" &&
                  items.some((it) => it.compressedBytes && it.compressedBytes > it.file.size) && (
                    <p className="text-[10px] leading-relaxed text-amber-500/90 pt-0.5">
                      PNG is lossless/indexed so converting from compressed JPG/WebP can increase size. Switch to WebP or JPEG to shrink file weight.
                    </p>
                  )}
              </div>

              {/* Max Dimension Cap */}
              <div className="space-y-1.5">
                <Label className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                  Max Dimension Cap (Optional)
                </Label>
                <div className="grid grid-cols-4 gap-1.5">
                  {DIMENSION_CAPS.map((cap) => (
                    <button
                      key={cap.px}
                      type="button"
                      onClick={() => setMaxDimension(cap.px)}
                      className={`py-1.5 px-1.5 rounded-[4px] border text-[11px] font-medium transition-colors ${
                        maxDimension === cap.px
                          ? "border-[#fb6b6a] bg-[#fb6b6a]/10 text-[#fb6b6a]"
                          : "border-[#e5e7eb] dark:border-[#27272a] text-[#6b7280] dark:text-[#a1a1aa]"
                      }`}
                    >
                      {cap.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Export CTA */}
              <Button
                onClick={handleDownloadAll}
                disabled={isProcessing || items.length === 0}
                className="w-full h-9 text-xs font-semibold bg-[#fb6b6a] hover:bg-[#e55352] text-white"
              >
                {items.length > 1 ? (
                  <>
                    <FolderArchive className="h-4 w-4 mr-1.5" />
                    Download All Compressed (ZIP)
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4 mr-1.5" />
                    Download Compressed Photo
                  </>
                )}
              </Button>
              {statusMessage && (
                <div className="text-[11px] font-mono text-center text-[#10b981] bg-[#10b981]/10 border border-[#10b981]/20 rounded-[4px] py-1.5 px-2">
                  {statusMessage}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* Visual Comparison Modal */}
      {compareItem && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <Card className="w-full max-w-3xl p-4 border-[#27272a] bg-[#121215] text-[#f4f4f5] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold truncate">{compareItem.file.name}</h3>
                <p className="text-[11px] font-mono text-[#a1a1aa]">
                  Original: {formatBytes(compareItem.file.size)} &rarr; Compressed:{" "}
                  {compareItem.compressedBytes
                    ? formatBytes(compareItem.compressedBytes)
                    : "..."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowOriginalInCompare((v) => !v)}
                  className="h-7 text-xs border-[#27272a] bg-[#18181b] text-[#f4f4f5]"
                >
                  {showOriginalInCompare ? "Showing Original" : "Showing Compressed"} (Toggle)
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCompareItemId(null)}
                  className="h-7 w-7 p-0 text-[#a1a1aa] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="relative rounded-[6px] overflow-hidden bg-[#09090b] border border-[#27272a] flex items-center justify-center max-h-[65vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  showOriginalInCompare
                    ? compareItem.previewUrl
                    : compareItem.compressedUrl || compareItem.previewUrl
                }
                alt={compareItem.file.name}
                className="max-h-[62vh] w-auto object-contain"
              />
              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-[4px] bg-black/75 text-[11px] font-mono text-white border border-white/10">
                {showOriginalInCompare
                  ? `ORIGINAL • ${formatBytes(compareItem.file.size)}`
                  : `COMPRESSED • ${
                      compareItem.compressedBytes
                        ? formatBytes(compareItem.compressedBytes)
                        : "..."
                    }`}
              </span>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
