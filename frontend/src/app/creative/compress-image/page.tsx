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
import {
  scheduleToolWorkspaceSave,
  flushToolWorkspaceSave,
  loadToolWorkspace,
  clearToolWorkspace,
} from "@/lib/storage/indexeddb";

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
  const [isExporting, setIsExporting] = React.useState(false);
  const [progressCount, setProgressCount] = React.useState<{ done: number; total: number } | null>(null);
  const [isDone, setIsDone] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [compareItemId, setCompareItemId] = React.useState<string | null>(null);
  const [showOriginalInCompare, setShowOriginalInCompare] = React.useState(false);

  const itemsRef = React.useRef<CompressImageItem[]>([]);
  const hasRestoredRef = React.useRef(false);

  const loadImage = React.useCallback((src: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    }), []);

  React.useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("compress-image", projectId).then(async (ws) => {
      if (cancelled) return;
      if (ws && ws.files.length > 0) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        if (st.mode === "quality" || st.mode === "targetSize") setMode(st.mode);
        if (typeof st.qualityPercent === "number") setQualityPercent(st.qualityPercent);
        if (typeof st.targetSizeKB === "number") {
          setTargetSizeKB(st.targetSizeKB);
          setTargetSizeInput(String(st.targetSizeKB));
        }
        if (st.format === "image/webp" || st.format === "image/jpeg" || st.format === "image/png") {
          setFormat(st.format);
        }
        if (typeof st.maxDimension === "number") setMaxDimension(st.maxDimension);

        const loaded: CompressImageItem[] = [];
        for (let i = 0; i < ws.files.length; i++) {
          const file = ws.files[i].file;
          const url = URL.createObjectURL(file);
          try {
            const img = await loadImage(url);
            if (cancelled) {
              URL.revokeObjectURL(url);
              return;
            }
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
        if (!cancelled && loaded.length > 0) {
          setItems(loaded);
        }
      }
      hasRestoredRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [loadImage]);

  React.useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
        if (item.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
      }
    };
  }, []);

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
      const next = prev.filter((item) => item.id !== id);
      if (next.length === 0) {
        void clearToolWorkspace("compress-image");
      }
      return next;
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
    void clearToolWorkspace("compress-image");
  };

  const itemsSignature = React.useMemo(
    () => items.map((it) => it.id).join("|"),
    [items]
  );

  // Persist active photos & compression settings for Local Projects
  React.useEffect(() => {
    if (!hasRestoredRef.current || items.length === 0) return;
    scheduleToolWorkspaceSave({
      toolId: "compress-image",
      toolName: "Image Compressor",
      category: "image",
      type: "photo",
      route: "/creative/compress-image",
      files: items.map((it) => ({ id: it.id, file: it.file })),
      state: {
        mode,
        qualityPercent,
        targetSizeKB,
        format,
        maxDimension,
      },
    });
    return () => {
      flushToolWorkspaceSave("compress-image");
    };
  }, [itemsSignature, mode, qualityPercent, targetSizeKB, format, maxDimension, items]);

  const settingsKey = `${mode}|${qualityPercent}|${targetSizeKB}|${format}|${maxDimension}`;

  // Debounced cooperative live compression preview across queued images
  React.useEffect(() => {
    const snapshot = itemsRef.current;
    if (snapshot.length === 0) {
      setIsProcessing(false);
      setProgressCount(null);
      return;
    }

    const signal = { cancelled: false };
    setIsDone(false);
    setStatusMessage(null);

    const timer = setTimeout(async () => {
      setIsProcessing(true);
      setProgressCount({ done: 0, total: snapshot.length });
      try {
        for (let i = 0; i < snapshot.length; i++) {
          if (signal.cancelled) break;
          const item = snapshot[i];
          try {
            const img = await loadImage(item.previewUrl);
            if (signal.cancelled) break;
            const res = await compressImage(img, {
              mode,
              format,
              quality: qualityPercent / 100,
              targetSizeKB: mode === "targetSize" ? Math.max(1, targetSizeKB) : undefined,
              maxDimension: maxDimension > 0 ? maxDimension : undefined,
              originalBlob: item.file,
              originalType: item.file.type,
              signal,
            });
            if (signal.cancelled) break;

            const compressedUrl = URL.createObjectURL(res.blob);
            setItems((prev) =>
              prev.map((curr) => {
                if (curr.id !== item.id) return curr;
                if (curr.compressedUrl) URL.revokeObjectURL(curr.compressedUrl);
                return {
                  ...curr,
                  compressedBlob: res.blob,
                  compressedUrl,
                  compressedWidth: res.width,
                  compressedHeight: res.height,
                  compressedBytes: res.blob.size,
                  usedQuality: res.usedQuality,
                  keptOriginal: res.keptOriginal,
                  compressedKey: settingsKey,
                };
              })
            );
          } catch {
            // Keep existing item state on cancellation or individual error
          }
          if (!signal.cancelled) {
            setProgressCount({ done: i + 1, total: snapshot.length });
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        if (!signal.cancelled) {
          setIsDone(true);
        }
      } finally {
        if (!signal.cancelled) {
          setIsProcessing(false);
          setProgressCount(null);
        }
      }
    }, 180);

    return () => {
      signal.cancelled = true;
      clearTimeout(timer);
    };
  }, [itemsSignature, mode, qualityPercent, targetSizeKB, format, maxDimension, settingsKey]);

  const getExtFor = (fmt: "image/webp" | "image/jpeg" | "image/png") =>
    fmt === "image/jpeg" ? "jpg" : fmt === "image/webp" ? "webp" : "png";

  const getExt = () => getExtFor(format);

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

  const compressItemFresh = async (
    item: CompressImageItem,
    targetFormat: "image/webp" | "image/jpeg" | "image/png" = format
  ) => {
    const img = await loadImage(item.previewUrl);
    return compressImage(img, {
      mode,
      format: targetFormat,
      quality: qualityPercent / 100,
      targetSizeKB: mode === "targetSize" ? Math.max(1, targetSizeKB) : undefined,
      maxDimension: maxDimension > 0 ? maxDimension : undefined,
      originalBlob: item.file,
      originalType: item.file.type,
    });
  };

  const getItemBlobForFormat = async (
    item: CompressImageItem,
    targetFormat: "image/webp" | "image/jpeg" | "image/png"
  ): Promise<Blob> => {
    if (targetFormat === format && item.compressedBlob && item.compressedKey === settingsKey) {
      return item.compressedBlob;
    }
    const res = await compressItemFresh(item, targetFormat);
    return res.blob;
  };

  const handleDownloadSingle = async (
    item: CompressImageItem,
    targetFormat: "image/webp" | "image/jpeg" | "image/png" = format
  ) => {
    setIsExporting(true);
    try {
      const baseName = item.file.name.replace(/\.[^/.]+$/, "");
      const ext = getExtFor(targetFormat);
      const blob = await getItemBlobForFormat(item, targetFormat);
      triggerDownloadBlob(blob, `${baseName}_compressed.${ext}`);
      analytics.track({ action: "tool_export", tool: "compress_image", category: "image" });
      setStatusMessage(`Downloaded ${ext.toUpperCase()} image!`);
    } catch (err) {
      console.error(err);
      setStatusMessage("Failed to download compressed image");
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadAsFormat = async (
    targetFormat: "image/webp" | "image/jpeg" | "image/png" = format
  ) => {
    if (items.length === 0) return;
    setIsExporting(true);
    const ext = getExtFor(targetFormat);
    setStatusMessage(
      items.length > 1
        ? `Preparing ${items.length} ${ext.toUpperCase()} downloads...`
        : `Preparing ${ext.toUpperCase()} download...`
    );
    try {
      const prepared: Array<{ blob: Blob; filename: string }> = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const blob = await getItemBlobForFormat(item, targetFormat);
        const baseName = item.file.name.replace(/\.[^/.]+$/, "");
        prepared.push({
          blob,
          filename: `${baseName}_compressed.${ext}`,
        });
      }

      for (let i = 0; i < prepared.length; i++) {
        if (i > 0) {
          await new Promise((r) => setTimeout(r, 140));
        }
        triggerDownloadBlob(prepared[i].blob, prepared[i].filename);
      }
      analytics.track({ action: "tool_export", tool: "compress_image", category: "image" });
      setStatusMessage(
        items.length > 1
          ? `Downloaded ${items.length} compressed ${ext.toUpperCase()} images!`
          : `Downloaded ${ext.toUpperCase()} image!`
      );
    } catch (err) {
      console.error(err);
      setStatusMessage("Failed to download compressed images");
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadZip = async (
    targetFormat: "image/webp" | "image/jpeg" | "image/png" = format
  ) => {
    if (items.length === 0) return;
    setIsExporting(true);
    const ext = getExtFor(targetFormat);
    setStatusMessage(`Creating ZIP (${ext.toUpperCase()}) for ${items.length} ${items.length === 1 ? "photo" : "photos"}...`);
    try {
      const filesMap: Record<string, Uint8Array> = {};
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const blob = await getItemBlobForFormat(item, targetFormat);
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
        `compressed_images_${items.length}_${ext}.zip`
      );
      analytics.track({ action: "tool_export", tool: "compress_image", category: "image" });
      setStatusMessage(`Downloaded ZIP of ${items.length} ${ext.toUpperCase()} ${items.length === 1 ? "image" : "images"}!`);
    } catch (err) {
      console.error(err);
      setStatusMessage("Failed to export ZIP archive");
    } finally {
      setIsExporting(false);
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
            <h1 className="text-xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
              Image Compressor
            </h1>
            <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
              Shrink photo file weight by quality % or exact target KB (WebP, JPEG, PNG) • Zero uploads.
            </p>
          </div>
        </div>

        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={clearAll}
              className="text-xs h-8 border-[#e5e7eb] dark:border-[var(--border)]"
            >
              Clear All
            </Button>
            <Button
              variant="outline"
              onClick={() => handleDownloadAsFormat(format)}
              disabled={isExporting}
              size="sm"
              className="text-xs h-8 border-[#e5e7eb] dark:border-[var(--border)]"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              {items.length > 1
                ? `Download All (${getExt().toUpperCase()})`
                : `Download ${getExt().toUpperCase()}`}
            </Button>
            <Button
              onClick={() => handleDownloadZip(format)}
              disabled={isExporting}
              size="sm"
              className="text-xs h-8 bg-[#fb6b6a] hover:bg-[#e55352] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white"
            >
              <FolderArchive className="h-3.5 w-3.5 mr-1.5" />
              {isExporting ? "Creating ZIP..." : `Download ZIP (${items.length})`}
            </Button>
          </div>
        )}
      </div>

      {/* Upload Dropzone when empty */}
      {items.length === 0 ? (
        <label className="block cursor-pointer">
          <div className="border-2 border-dashed border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a]/60 rounded-[8px] glass-card glass-card-hover p-12 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-[#fb6b6a]/10 text-[#fb6b6a] flex items-center justify-center mb-3">
              <Upload className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-[#111827] dark:text-[var(--text-primary)] mb-1">
              Drop photos to compress or click to upload
            </p>
            <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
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
            <Card className="p-3.5 glass-card flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-[6px] bg-[#10b981]/10 text-[#10b981] flex items-center justify-center">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                    {items.length} {items.length === 1 ? "Photo" : "Photos"} Ready
                    {isProcessing
                      ? progressCount
                        ? ` • Compressing ${progressCount.done}/${progressCount.total}...`
                        : " • Compressing..."
                      : isDone
                      ? " • Compressed"
                      : ""}
                  </div>
                  <div className="text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                    {formatBytes(totalOriginalBytes)} &rarr;{" "}
                    <span className="text-[#111827] dark:text-[var(--text-primary)] font-semibold">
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
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1.5 rounded-[4px] border border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a]/50 text-[#111827] dark:text-[var(--text-primary)]">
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
                    className="p-3 glass-card flex items-center gap-3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.compressedUrl || item.previewUrl}
                      alt={item.file.name}
                      className="h-14 w-14 rounded-[4px] object-cover border border-[#e5e7eb] dark:border-[var(--border)] shrink-0 bg-[#18181b]"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] truncate">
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

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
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
                          <strong className="text-[#111827] dark:text-[var(--text-primary)]">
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
                          className="h-7 px-2 text-[11px] border-[#e5e7eb] dark:border-[var(--border)]"
                          title="Compare Original vs Compressed"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDownloadSingle(item)}
                        disabled={isExporting}
                        className="h-7 px-2.5 text-[11px] border-[#e5e7eb] dark:border-[var(--border)]"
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
            <Card className="p-4 glass-card space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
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
                <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  Compression Mode
                </Label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[6px] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] border border-[#e5e7eb] dark:border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setMode("quality")}
                    className={`py-1.5 px-2.5 rounded-[4px] text-xs font-medium transition-colors ${
                      mode === "quality"
                        ? "bg-[#fb6b6a] text-white"
                        : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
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
                        : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Target KB Size
                  </button>
                </div>
              </div>

              {mode === "quality" ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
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
                            : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a]/40"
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
                    <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                      Target File Size (KB)
                    </Label>
                    <span className="text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                      Auto quality &amp; scale
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={1}
                      max={51200}
                      value={targetSizeInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setTargetSizeInput(raw);
                        const parsed = Math.round(Number(raw));
                        if (raw !== "" && Number.isFinite(parsed) && parsed >= 1 && parsed <= 51200) {
                          setTargetSizeKB(parsed);
                        }
                      }}
                      onBlur={() => {
                        const parsed = Math.round(Number(targetSizeInput));
                        const clamped =
                          Number.isFinite(parsed) && parsed >= 1
                            ? Math.min(51200, parsed)
                            : targetSizeKB;
                        setTargetSizeKB(clamped);
                        setTargetSizeInput(String(clamped));
                      }}
                      className="h-8 text-xs font-mono"
                    />
                    <span className="text-xs font-mono text-[#6b7280] dark:text-[var(--text-muted)] shrink-0">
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
                            : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a]/40"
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
                <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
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
                          : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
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
                <Label className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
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
                          : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
                      }`}
                    >
                      {cap.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Export CTAs */}
              <div className="space-y-2 pt-1">
                <Button
                  onClick={() => handleDownloadZip(format)}
                  disabled={isExporting || items.length === 0}
                  className="w-full h-9 text-xs font-semibold bg-[#fb6b6a] hover:bg-[#e55352] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white"
                >
                  <FolderArchive className="h-4 w-4 mr-1.5" />
                  {isExporting
                    ? "Preparing Export..."
                    : items.length > 1
                    ? `Download All as ZIP (${items.length})`
                    : "Download as ZIP"}
                </Button>

                <div className="space-y-1">
                  <Label className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    Or download {items.length > 1 ? `all (${items.length}) directly` : "directly"} as:
                  </Label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "image/webp", label: "WebP" },
                        { id: "image/jpeg", label: "JPEG" },
                        { id: "image/png", label: "PNG" },
                      ] as const
                    ).map((opt) => (
                      <Button
                        key={opt.id}
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isExporting || items.length === 0}
                        onClick={() => handleDownloadAsFormat(opt.id)}
                        className="h-8 text-[11px] font-semibold border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a]/60 hover:text-[#fb6b6a]"
                      >
                        <Download className="h-3 w-3 mr-1" />
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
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
          <Card className="w-full max-w-3xl p-4 glass-modal text-[#f4f4f5] space-y-3">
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
