"use client";

import * as React from "react";
import {
  Smile,
  Sliders,
  Download,
  Upload,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Eye,
  Eraser,
  Sun,
  Flame,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { analytics } from "@/lib/analytics/tracker";
import { applyPortraitRetouch } from "@/lib/image/imageProcessing";
import { downloadCanvasAsBlob } from "@/lib/image/downloadCanvas";
import {
  scheduleToolWorkspaceSave,
  flushToolWorkspaceSave,
  loadToolWorkspace,
} from "@/lib/storage/indexeddb";

export default function RetouchPage() {
  const [imageSrc, setImageSrc] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState<string>("");
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [imageVersion, setImageVersion] = React.useState(0);
  const [smoothing, setSmoothing] = React.useState(35);
  const [blemishReduction, setBlemishReduction] = React.useState(40);
  const [eyeBrightness, setEyeBrightness] = React.useState(25);
  const [teethBrightening, setTeethBrightening] = React.useState(20);
  const [warmth, setWarmth] = React.useState(10);
  const [sliderPosition, setSliderPosition] = React.useState(50);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [exportFormat, setExportFormat] = React.useState<"png" | "jpeg" | "webp">("png");

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const originalImageRef = React.useRef<HTMLImageElement | null>(null);
  const previewBaseDataRef = React.useRef<ImageData | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const objectUrlRef = React.useRef<string | null>(null);
  const uploadedFileRef = React.useRef<File | null>(null);
  const hasRestoredRef = React.useRef(false);

  React.useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const loadImageFile = React.useCallback((file: File, isRestore = false) => {
    const isImage =
      file.type.startsWith("image/") ||
      /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(file.name);
    if (!isImage) {
      setUploadError("Please select a valid JPG, PNG, or WebP image.");
      return;
    }

    setUploadError(null);
    setFileName(file.name);
    uploadedFileRef.current = file;

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;

    const img = new Image();
    img.onload = () => {
      originalImageRef.current = img;
      previewBaseDataRef.current = null;
      setImageSrc(url);
      setImageVersion((v) => v + 1);
      if (!isRestore) {
        analytics.track({ action: "tool_open", tool: "retouch", category: "image" });
      }
    };
    img.onerror = () => {
      setUploadError("Unable to decode that image file. Try JPG, PNG, or WebP.");
    };
    img.src = url;
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("retouch", projectId).then((ws) => {
      if (cancelled) return;
      if (ws && ws.files[0]) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        if (typeof st.smoothing === "number") setSmoothing(st.smoothing);
        if (typeof st.blemishReduction === "number") setBlemishReduction(st.blemishReduction);
        if (typeof st.eyeBrightness === "number") setEyeBrightness(st.eyeBrightness);
        if (typeof st.teethBrightening === "number") setTeethBrightening(st.teethBrightening);
        if (typeof st.warmth === "number") setWarmth(st.warmth);
        if (st.exportFormat === "png" || st.exportFormat === "jpeg" || st.exportFormat === "webp") {
          setExportFormat(st.exportFormat);
        }
        loadImageFile(ws.files[0].file, true);
      }
      hasRestoredRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, [loadImageFile]);

  React.useEffect(() => {
    if (!hasRestoredRef.current || !uploadedFileRef.current || !imageSrc) return;
    const f = uploadedFileRef.current;
    scheduleToolWorkspaceSave({
      toolId: "retouch",
      toolName: "Face Retouch",
      category: "image",
      type: "photo",
      route: "/creative/retouch",
      files: [{ file: f }],
      state: {
        smoothing,
        blemishReduction,
        eyeBrightness,
        teethBrightening,
        warmth,
        exportFormat,
      },
    });
    return () => {
      flushToolWorkspaceSave("retouch");
    };
  }, [imageSrc, imageVersion, smoothing, blemishReduction, eyeBrightness, teethBrightening, warmth, exportFormat]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      loadImageFile(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      loadImageFile(file);
    }
  };

  const renderRetouch = React.useCallback(
    (
      img: HTMLImageElement,
      smoothVal: number,
      blemishVal: number,
      eyeVal: number,
      teethVal: number,
      warmthVal: number,
      splitPos: number
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      const maxDim = 1000;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = Math.round((h * maxDim) / w);
          w = maxDim;
        } else {
          w = Math.round((w * maxDim) / h);
          h = maxDim;
        }
      }

      if (canvas.width !== w || canvas.height !== h || !previewBaseDataRef.current) {
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(img, 0, 0, w, h);
        previewBaseDataRef.current = ctx.getImageData(0, 0, w, h);
      }

      const baseData = previewBaseDataRef.current;
      const retouched = applyPortraitRetouch(baseData, {
        smoothing: smoothVal,
        blemishReduction: blemishVal,
        eyeBrightness: eyeVal,
        teethBrightening: teethVal,
        warmth: warmthVal,
      });

      const splitX = Math.round((w * splitPos) / 100);
      if (splitPos < 100 && splitX > 0) {
        // Keep left side original ("Before") and right side retouched ("After")
        const combined = new ImageData(new Uint8ClampedArray(retouched.data), w, h);
        const orig = baseData.data;
        const out = combined.data;
        for (let y = 0; y < h; y++) {
          const rowByteStart = y * w * 4;
          const rowByteSplit = rowByteStart + splitX * 4;
          out.set(orig.subarray(rowByteStart, rowByteSplit), rowByteStart);
        }
        ctx.putImageData(combined, 0, 0);
      } else {
        ctx.putImageData(retouched, 0, 0);
      }

      if (splitPos > 0 && splitPos < 100) {
        ctx.save();
        ctx.strokeStyle = "#fb6b6a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, h);
        ctx.stroke();

        // Crisp Before / After labels along top edge
        ctx.font = "600 11px monospace";
        const drawLabel = (text: string, x: number, alignRight = false) => {
          const padX = 7;
          const boxW = ctx.measureText(text).width + padX * 2;
          const boxX = alignRight ? x - boxW - 8 : x + 8;
          ctx.fillStyle = "rgba(9, 9, 11, 0.72)";
          ctx.fillRect(boxX, 10, boxW, 20);
          ctx.fillStyle = "#ffffff";
          ctx.fillText(text, boxX + padX, 24);
        };
        if (splitX > 70) drawLabel("BEFORE", splitX, true);
        if (w - splitX > 70) drawLabel("AFTER", splitX, false);
        ctx.restore();
      }
    },
    []
  );

  React.useEffect(() => {
    if (originalImageRef.current && imageSrc) {
      renderRetouch(
        originalImageRef.current,
        smoothing,
        blemishReduction,
        eyeBrightness,
        teethBrightening,
        warmth,
        sliderPosition
      );
    }
  }, [imageSrc, imageVersion, smoothing, blemishReduction, eyeBrightness, teethBrightening, warmth, sliderPosition, renderRetouch]);

  const handleExport = () => {
    if (!canvasRef.current || !originalImageRef.current) return;
    setIsProcessing(true);

    // Render fully retouched full-resolution image without split line for export
    const exportCanvas = document.createElement("canvas");
    const img = originalImageRef.current;
    exportCanvas.width = img.width;
    exportCanvas.height = img.height;
    const expCtx = exportCanvas.getContext("2d");

    if (expCtx) {
      expCtx.drawImage(img, 0, 0, img.width, img.height);
      const fullSource = expCtx.getImageData(0, 0, img.width, img.height);
      const retouchedFull = applyPortraitRetouch(fullSource, {
        smoothing,
        blemishReduction,
        eyeBrightness,
        teethBrightening,
        warmth,
      });
      expCtx.putImageData(retouchedFull, 0, 0);

      const mime = exportFormat === "png" ? "image/png" : exportFormat === "jpeg" ? "image/jpeg" : "image/webp";
      const base = fileName.replace(/\.[^/.]+$/, "") || "portrait";
      const ext = exportFormat === "jpeg" ? "jpg" : exportFormat;
      downloadCanvasAsBlob(
        exportCanvas,
        mime,
        `${base}_retouched.${ext}`,
        exportFormat === "png" ? undefined : 0.95
      );

      analytics.track({ action: "tool_export", tool: "retouch", category: "image", metadata: { format: exportFormat } });
    }
    setIsProcessing(false);
  };

  const handleReset = () => {
    setSmoothing(35);
    setBlemishReduction(40);
    setEyeBrightness(25);
    setTeethBrightening(20);
    setWarmth(10);
    setSliderPosition(50);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="max-w-2xl mb-6">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border glass-card text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] mb-2">
          <ShieldCheck className="h-3 w-3 text-[#10b981]" />
          <span>FACE RETOUCH & SKIN SMOOTHING • 100% PRIVATE</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
          Face & Skin Retouch
        </h1>
        <p className="text-xs sm:text-sm text-[#6b7280] dark:text-[var(--text-muted)] mt-1">
          Touch up portraits, smooth skin texture, minimize blemishes, and brighten eyes and smile privately in your browser.
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageUpload}
        className="hidden"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Center Canvas Stage */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          <Card className="p-4 glass-card flex flex-col items-center justify-center min-h-[460px] relative overflow-hidden">
            {!imageSrc ? (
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
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center border-2 border-dashed rounded-[8px] p-12 text-center cursor-pointer transition-colors w-full h-[400px] ${
                  isDragging
                    ? "border-[#fb6b6a] bg-[#fb6b6a]/5"
                    : "border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a]"
                }`}
              >
                <Smile className="h-10 w-10 text-[#6b7280] dark:text-[var(--text-muted)] mb-3" />
                <span className="text-sm font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  Upload Portrait or Selfie
                </span>
                <span className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] mt-1">
                  Supports JPG, PNG, WebP up to 4000px. No upload to server.
                </span>
                <span className="mt-4 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] text-[11px] font-medium text-[#111827] dark:text-[var(--text-primary)] bg-transparent hover:border-[#fb6b6a] transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  Select Image
                </span>
                {uploadError && (
                  <span className="mt-3 text-xs text-red-500 font-medium">
                    {uploadError}
                  </span>
                )}
              </div>
            ) : (
              <div className="relative w-full flex flex-col items-center">
                <div className="w-full flex items-center justify-between mb-3">
                  <span className="text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] truncate max-w-[260px]">
                    {fileName}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-7 text-[11px] px-2.5"
                  >
                    <Upload className="h-3 w-3 mr-1" />
                    Change Image
                  </Button>
                </div>
                <canvas
                  ref={canvasRef}
                  className="max-w-full max-h-[500px] object-contain rounded-[4px] border border-[#e5e7eb] dark:border-[var(--border)] shadow-sm"
                />
                {/* Before / After Split Controller */}
                <div className="w-full max-w-md mt-4 space-y-1">
                  <div className="flex justify-between text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                    <span>← Before (Original)</span>
                    <span className="text-[#fb6b6a] font-semibold">Before / After Split: {sliderPosition}%</span>
                    <span>After (Retouched) →</span>
                  </div>
                  <Slider
                    value={[sliderPosition]}
                    min={0}
                    max={100}
                    step={1}
                    onValueChange={(v) => setSliderPosition(v[0])}
                  />
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Right Inspector & Retouch Controls */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="p-4 glass-card space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#e5e7eb] dark:border-[var(--border)]">
              <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-[#fb6b6a]" />
                Retouch Sliders
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={handleReset}
                disabled={!imageSrc}
                className="h-6 text-[10px] px-2"
              >
                <RotateCcw className="h-2.5 w-2.5 mr-1" />
                Reset
              </Button>
            </div>

            {/* Skin Smoothing */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-[#fb6b6a]" />
                  Skin Smoothing
                </span>
                <span className="font-mono text-xs text-[#fb6b6a]">{smoothing}%</span>
              </div>
              <Slider
                value={[smoothing]}
                min={0}
                max={100}
                step={1}
                disabled={!imageSrc}
                onValueChange={(v) => setSmoothing(v[0])}
              />
            </div>

            {/* Blemish Reduction */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1">
                  <Eraser className="h-3 w-3 text-[#38bdf8]" />
                  Blemish Reduction
                </span>
                <span className="font-mono text-xs text-[#fb6b6a]">{blemishReduction}%</span>
              </div>
              <Slider
                value={[blemishReduction]}
                min={0}
                max={100}
                step={1}
                disabled={!imageSrc}
                onValueChange={(v) => setBlemishReduction(v[0])}
              />
            </div>

            {/* Brighten Eyes */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1">
                  <Eye className="h-3 w-3 text-[#a855f7]" />
                  Brighten Eyes
                </span>
                <span className="font-mono text-xs text-[#fb6b6a]">{eyeBrightness}%</span>
              </div>
              <Slider
                value={[eyeBrightness]}
                min={0}
                max={100}
                step={1}
                disabled={!imageSrc}
                onValueChange={(v) => setEyeBrightness(v[0])}
              />
            </div>

            {/* Whiten Smile / Teeth */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1">
                  <Sun className="h-3 w-3 text-[#f59e0b]" />
                  Smile & Teeth Whitening
                </span>
                <span className="font-mono text-xs text-[#fb6b6a]">{teethBrightening}%</span>
              </div>
              <Slider
                value={[teethBrightening]}
                min={0}
                max={100}
                step={1}
                disabled={!imageSrc}
                onValueChange={(v) => setTeethBrightening(v[0])}
              />
            </div>

            {/* Warmth & Glow */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1">
                  <Flame className="h-3 w-3 text-[#10b981]" />
                  Warm Tone Glow
                </span>
                <span className="font-mono text-xs text-[#fb6b6a]">{warmth}%</span>
              </div>
              <Slider
                value={[warmth]}
                min={0}
                max={100}
                step={1}
                disabled={!imageSrc}
                onValueChange={(v) => setWarmth(v[0])}
              />
            </div>
          </Card>

          {/* Export Settings */}
          <Card className="p-4 glass-card space-y-3">
            <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] block">
              Export Retouched Photo
            </span>

            <div className="flex gap-1">
              {(["png", "jpeg", "webp"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`flex-1 py-1 text-[11px] font-mono rounded-[4px] border ${
                    exportFormat === fmt
                      ? "bg-[#fb6b6a] text-white border-transparent"
                      : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
                  }`}
                >
                  {fmt.toUpperCase()}
                </button>
              ))}
            </div>

            <Button
              className="w-full h-8 text-xs bg-[#fb6b6a] text-white hover:bg-[#ea5857]"
              disabled={!imageSrc || isProcessing}
              onClick={handleExport}
            >
              <Download className="h-3.5 w-3.5 mr-1" />
              {isProcessing ? "Processing..." : "Export Retouched Image"}
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
