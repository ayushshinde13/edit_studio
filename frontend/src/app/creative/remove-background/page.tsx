"use client";

import * as React from "react";
import {
  Sparkles,
  Download,
  Plus,
  X,
  Images,
  CheckCircle2,
  Eye,
  ScanLine,
  Paintbrush,
  Eraser,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { Label } from "@/components/ui/label";
import { removeBackgroundCanvas } from "@/lib/image/imageProcessing";
import { downloadCanvasAsBlob } from "@/lib/image/downloadCanvas";
import {
  removeBackgroundWithAi,
  refineNeuralCutoutTolerance,
} from "@/lib/image/aiBackgroundRemover";
import { analytics } from "@/lib/analytics/tracker";
import {
  scheduleToolWorkspaceSave,
  flushToolWorkspaceSave,
  loadToolWorkspace,
  clearToolWorkspace,
} from "@/lib/storage/indexeddb";

interface ImageItem {
  id: string;
  src: string;
  name: string;
  originalCanvas?: HTMLCanvasElement | null;
  processedCanvas: HTMLCanvasElement | null;
  rawNeuralCanvas?: HTMLCanvasElement | null;
  engineUsed?: "ai-isnet" | "ai-rmbg" | "local";
}

export default function BackgroundRemoverPage() {
  const [images, setImages] = React.useState<ImageItem[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [tolerance, setTolerance] = React.useState(35);
  const [bgColor, setBgColor] = React.useState<string>("transparent");
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [scanStatus, setScanStatus] = React.useState("Scanning image...");
  const [scanPercent, setScanPercent] = React.useState(0);
  const [showOriginal, setShowOriginal] = React.useState(false);
  const [brushMode, setBrushMode] = React.useState<"none" | "restore" | "erase">("none");
  const [brushSize, setBrushSize] = React.useState(26);
  const isPaintingRef = React.useRef(false);

  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const addInputRef = React.useRef<HTMLInputElement | null>(null);
  const initialInputRef = React.useRef<HTMLInputElement | null>(null);
  const filesMapRef = React.useRef<Map<string, File>>(new Map());
  const hasRestoredRef = React.useRef(false);

  const activeImage = images.find((img) => img.id === activeId) ?? null;

  // ── Render composite onto preview canvas ─────────────────────────────────
  const drawToCanvas = React.useCallback(
    (src: string, processed: HTMLCanvasElement | null, bg: string, forceOriginal = false) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      if (forceOriginal || !processed) {
        const img = new Image();
        img.src = src;
        img.onload = () => {
          canvas.width = img.naturalWidth || img.width;
          canvas.height = img.naturalHeight || img.height;
          const ctx = canvas.getContext("2d")!;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
        };
      } else {
        canvas.width = processed.width;
        canvas.height = processed.height;
        const ctx = canvas.getContext("2d")!;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (bg !== "transparent") {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(processed, 0, 0);
      }
    },
    []
  );

  // ── Switch active image ─────────────────────────────────────────────────
  const selectImage = React.useCallback(
    (item: ImageItem, bg: string) => {
      setActiveId(item.id);
      drawToCanvas(item.src, item.processedCanvas, bg, showOriginal);
    },
    [drawToCanvas, showOriginal]
  );

  // ── Handle file(s) added ────────────────────────────────────────────────
  const addFiles = React.useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;

      const newItems: ImageItem[] = Array.from(files).map((f) => {
        const id = `img_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        filesMapRef.current.set(id, f);
        return {
          id,
          src: URL.createObjectURL(f),
          name: f.name,
          processedCanvas: null,
        };
      });

      setImages((prev) => [...prev, ...newItems]);

      const first = newItems[0];
      setActiveId(first.id);
      drawToCanvas(first.src, null, bgColor, false);
    },
    [bgColor, drawToCanvas]
  );

  const initialBgRef = React.useRef(bgColor);
  const drawToCanvasRef = React.useRef(drawToCanvas);
  React.useEffect(() => {
    drawToCanvasRef.current = drawToCanvas;
  }, [drawToCanvas]);

  React.useEffect(() => {
    let cancelled = false;
    const projectId =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("projectId")
        : null;
    loadToolWorkspace("remove-background", projectId).then((ws) => {
      if (cancelled) return;
      if (ws && ws.files.length > 0) {
        const st = (ws.project.state || {}) as Record<string, unknown>;
        if (typeof st.tolerance === "number") setTolerance(st.tolerance);
        if (typeof st.bgColor === "string") setBgColor(st.bgColor);

        const restored: ImageItem[] = ws.files.map((item, idx) => {
          const id = item.id || `img_${Date.now()}_${idx}`;
          filesMapRef.current.set(id, item.file);
          return {
            id,
            src: URL.createObjectURL(item.file),
            name: item.file.name,
            processedCanvas: null,
          };
        });
        setImages(restored);
        if (restored[0]) {
          setActiveId(restored[0].id);
          const nextBg = typeof st.bgColor === "string" ? st.bgColor : initialBgRef.current;
          drawToCanvasRef.current(restored[0].src, null, nextBg, false);
        }
      }
      hasRestoredRef.current = true;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const imagesSignature = images.map((im) => im.id).join("|");
  React.useEffect(() => {
    if (!hasRestoredRef.current || images.length === 0) return;
    const filesToSave = images
      .map((im) => {
        const file = filesMapRef.current.get(im.id);
        return file ? { id: im.id, file } : null;
      })
      .filter((x): x is { id: string; file: File } => Boolean(x));
    if (filesToSave.length === 0) return;
    scheduleToolWorkspaceSave({
      toolId: "remove-background",
      toolName: "Background Remover",
      category: "image",
      type: "photo",
      route: "/creative/remove-background",
      files: filesToSave,
      state: { tolerance, bgColor },
    });
    return () => {
      flushToolWorkspaceSave("remove-background");
    };
  }, [imagesSignature, tolerance, bgColor, images]);

  const handleInitialUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(e.target.files);
    e.target.value = "";
  };

  const handleAddMore = (e: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(e.target.files);
    e.target.value = "";
  };

  // ── Remove image from queue ─────────────────────────────────────────────
  const removeImage = (id: string) => {
    filesMapRef.current.delete(id);
    setImages((prev) => {
      const remaining = prev.filter((img) => img.id !== id);
      if (activeId === id && remaining.length > 0) {
        const next = remaining[0];
        setActiveId(next.id);
        drawToCanvas(next.src, next.processedCanvas, bgColor, false);
      } else if (remaining.length === 0) {
        setActiveId(null);
        void clearToolWorkspace("remove-background");
      }
      return remaining;
    });
  };

  // ── Run AI Object Detection & Background Removal ─────────────────────────
  const handleRemoveBg = React.useCallback(async () => {
    if (!activeImage) return;
    setIsProcessing(true);
    setScanStatus("Initializing scanner...");
    setScanPercent(8);

    // Show the original photo under the scanner while re-scanning
    drawToCanvas(activeImage.src, null, bgColor, true);

    // Smooth monotonic progress ticker during heavy inference phases
    const progressTimer = setInterval(() => {
      setScanPercent((prev) => (prev < 88 ? prev + 2 : prev));
    }, 350);

    // Yield briefly so the scanner UI renders before inference begins
    await new Promise((r) => setTimeout(r, 40));

    try {
      const img = new Image();
      img.src = activeImage.src;
      await new Promise<void>((resolve, reject) => {
        if (img.complete && img.naturalWidth > 0) {
          resolve();
          return;
        }
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load image"));
      });

      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = img.naturalWidth || img.width;
      tempCanvas.height = img.naturalHeight || img.height;
      const ctx = tempCanvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);

      const { cutoutCanvas, engine } = await removeBackgroundWithAi(
        tempCanvas,
        tolerance,
        (stage, pct) => {
          setScanStatus(stage);
          setScanPercent((prev) => Math.max(prev, pct));
        }
      );

      const refined =
        engine === "local"
          ? cutoutCanvas
          : refineNeuralCutoutTolerance(cutoutCanvas, tolerance);

      setImages((prev) =>
        prev.map((item) =>
          item.id === activeImage.id
            ? {
                ...item,
                originalCanvas: tempCanvas,
                processedCanvas: refined,
                rawNeuralCanvas: engine === "local" ? null : cutoutCanvas,
                engineUsed: engine,
              }
            : item
        )
      );

      setBrushMode("none");
      drawToCanvas(activeImage.src, refined, bgColor, false);
      analytics.track({
        action: "tool_process",
        category: "image",
        tool: "remove_background",
        backend_used: "wasm",
        metadata: { engine },
      });
    } catch (err) {
      console.error("Background removal error:", err);
      analytics.track({
        action: "tool_error",
        category: "image",
        tool: "remove_background",
        ok: false,
        error_type: "BackgroundRemovalFailed",
        backend_used: "wasm",
      });
    } finally {
      clearInterval(progressTimer);
      setIsProcessing(false);
      setScanPercent(0);
    }
  }, [activeImage, tolerance, bgColor, drawToCanvas]);

  // ── Refine tolerance cleanly without re-running full AI inference ───────
  const prevToleranceRef = React.useRef(tolerance);
  React.useEffect(() => {
    if (prevToleranceRef.current === tolerance) return;
    prevToleranceRef.current = tolerance;

    if (!activeImage || !activeImage.processedCanvas) return;

    const timer = setTimeout(async () => {
      if (activeImage.rawNeuralCanvas) {
        const refined = refineNeuralCutoutTolerance(activeImage.rawNeuralCanvas, tolerance);
        setImages((prev) =>
          prev.map((item) =>
            item.id === activeImage.id ? { ...item, processedCanvas: refined } : item
          )
        );
        drawToCanvas(activeImage.src, refined, bgColor, showOriginal);
      } else {
        const img = new Image();
        img.src = activeImage.src;
        await new Promise<void>((res) => {
          if (img.complete && img.naturalWidth > 0) {
            res();
            return;
          }
          img.onload = () => res();
        });
        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = img.naturalWidth || img.width;
        tempCanvas.height = img.naturalHeight || img.height;
        tempCanvas.getContext("2d")!.drawImage(img, 0, 0);
        const cutout = removeBackgroundCanvas(tempCanvas, tolerance);
        setImages((prev) =>
          prev.map((item) =>
            item.id === activeImage.id ? { ...item, processedCanvas: cutout } : item
          )
        );
        drawToCanvas(activeImage.src, cutout, bgColor, showOriginal);
      }
    }, 90);

    return () => clearTimeout(timer);
  }, [tolerance, activeImage, bgColor, showOriginal, drawToCanvas]);

  // ── Re-render on backdrop or original view toggle ───────────────────────
  React.useEffect(() => {
    if (activeImage) {
      drawToCanvas(activeImage.src, activeImage.processedCanvas, bgColor, showOriginal);
    }
  }, [bgColor, showOriginal, drawToCanvas, activeImage]);

  // ── Touch-Up Restore / Erase Brush ──────────────────────────────────────
  const paintBrushAt = React.useCallback(
    (clientX: number, clientY: number) => {
      if (brushMode === "none" || !activeImage?.processedCanvas || !activeImage?.originalCanvas) {
        return;
      }
      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const cx = (clientX - rect.left) * scaleX;
      const cy = (clientY - rect.top) * scaleY;
      const radius = brushSize * Math.max(scaleX, scaleY);

      const target = activeImage.processedCanvas;
      const ctx = target.getContext("2d")!;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      if (brushMode === "restore") {
        ctx.drawImage(activeImage.originalCanvas, 0, 0);
      } else {
        ctx.clearRect(cx - radius - 2, cy - radius - 2, radius * 2 + 4, radius * 2 + 4);
      }
      ctx.restore();

      drawToCanvas(activeImage.src, target, bgColor, false);
    },
    [brushMode, activeImage, brushSize, bgColor, drawToCanvas]
  );

  // ── Export Cutout ───────────────────────────────────────────────────────
  const handleExport = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    downloadCanvasAsBlob(
      canvas,
      "image/png",
      `editshub_${activeImage?.name?.replace(/\.[^/.]+$/, "") || "cutout"}_nobg.png`
    );
    analytics.track({
      action: "tool_export",
      category: "image",
      tool: "remove_background",
      backend_used: "wasm",
    });
  };

  const hasImages = images.length > 0;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 space-y-4">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5e7eb] dark:border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#fb6b6a]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
              Background Remover & Transparent PNG
            </h1>
          </div>
          <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
            Automatic object boundary isolation. 100% in-browser, zero server uploads.
          </p>
        </div>

        {hasImages && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs select-none"
              onMouseDown={() => setShowOriginal(true)}
              onMouseUp={() => setShowOriginal(false)}
              onTouchStart={() => setShowOriginal(true)}
              onTouchEnd={() => setShowOriginal(false)}
            >
              <Eye className="h-3.5 w-3.5 mr-1" />
              Hold: Original
            </Button>
            <Button onClick={handleExport} className="h-8 text-xs px-3">
              <Download className="h-3.5 w-3.5 mr-1" />
              Export PNG
            </Button>
          </div>
        )}
      </div>

      {/* ── Empty state ── */}
      {!hasImages ? (
        <Card className="max-w-xl mx-auto p-8 glass-card">
          <label className="flex flex-col items-center justify-center p-8 rounded-[6px] border border-dashed border-[#d1d5db] dark:border-[var(--border)] hover:border-[#fb6b6a] dark:hover:border-[var(--bg-maroon)] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] cursor-pointer transition-colors text-center">
            <Images className="h-9 w-9 text-[#fb6b6a] mb-2" />
            <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
              Select one or more photos
            </span>
            <span className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] mt-1">
              Supports JPG, PNG, WebP · Select multiple at once
            </span>
            <input
              ref={initialInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleInitialUpload}
              className="hidden"
            />
          </label>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* ── Left: Canvas preview ── */}
          <div className="lg:col-span-8 space-y-3">
            <Card className="p-4 glass-card flex flex-col items-center justify-center min-h-[460px] overflow-hidden relative">
              <div className="canvas-checkerboard p-2 rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] max-h-[70vh] overflow-auto">
                <div className="relative inline-block overflow-hidden rounded-[4px]">
                  <canvas
                    ref={canvasRef}
                    onPointerDown={(e) => {
                      if (brushMode === "none" || isProcessing) return;
                      isPaintingRef.current = true;
                      paintBrushAt(e.clientX, e.clientY);
                    }}
                    onPointerMove={(e) => {
                      if (!isPaintingRef.current || brushMode === "none") return;
                      paintBrushAt(e.clientX, e.clientY);
                    }}
                    onPointerUp={() => {
                      isPaintingRef.current = false;
                    }}
                    onPointerLeave={() => {
                      isPaintingRef.current = false;
                    }}
                    className={`max-w-full rounded-[4px] block touch-none ${
                      brushMode !== "none" ? "cursor-crosshair" : "cursor-default"
                    }`}
                  />

                  {/* AI Scanner Overlay during background detection */}
                  {isProcessing && (
                    <div className="absolute inset-0 z-20 bg-[#080809]/55 pointer-events-none">
                      {/* Subtle scanner grid */}
                      <div
                        className="absolute inset-0 opacity-20"
                        style={{
                          backgroundImage:
                            "linear-gradient(to right, rgba(251,107,106,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(251,107,106,0.28) 1px, transparent 1px)",
                          backgroundSize: "24px 24px",
                        }}
                      />

                      {/* 4 Corner Targeting Brackets */}
                      <div className="absolute top-3 left-3 w-6 h-6 border-t-2 border-l-2 border-[#fb6b6a] rounded-tl-[3px]" />
                      <div className="absolute top-3 right-3 w-6 h-6 border-t-2 border-r-2 border-[#fb6b6a] rounded-tr-[3px]" />
                      <div className="absolute bottom-3 left-3 w-6 h-6 border-b-2 border-l-2 border-[#fb6b6a] rounded-bl-[3px]" />
                      <div className="absolute bottom-3 right-3 w-6 h-6 border-b-2 border-r-2 border-[#fb6b6a] rounded-br-[3px]" />

                      {/* Sweeping GPU-Composited Laser Scan Line + Symmetrical Glow */}
                      <div className="absolute inset-0 pointer-events-none animate-scan-sweep">
                        <div className="relative -translate-y-1/2">
                          <div className="h-8 w-full bg-gradient-to-b from-transparent to-[#fb6b6a]/25" />
                          <div className="h-[2px] w-full bg-[#fb6b6a] shadow-[0_0_16px_4px_rgba(251,107,106,0.85)]" />
                          <div className="h-8 w-full bg-gradient-to-t from-transparent to-[#fb6b6a]/25" />
                        </div>
                      </div>

                      {/* Scanner HUD Status Pill */}
                      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(280px,90%)] rounded-[6px] bg-[#09090b]/90 border border-[#fb6b6a]/50 px-3 py-2 shadow-lg">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#f4f4f5]">
                          <span className="flex items-center gap-1.5 truncate">
                            <ScanLine className="h-3.5 w-3.5 text-[#fb6b6a] animate-pulse shrink-0" />
                            <span className="truncate">{scanStatus}</span>
                          </span>
                          <span className="text-[#fb6b6a] font-semibold shrink-0">
                            {scanPercent}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#27272a] overflow-hidden">
                          <div
                            className="h-full bg-[#fb6b6a] transition-all duration-200"
                            style={{ width: `${Math.max(8, scanPercent)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </Card>

            {/* ── Image Queue Strip ── */}
            <Card className="p-3 glass-card">
              <div className="flex items-center gap-2 mb-2">
                <Images className="h-3.5 w-3.5 text-[#fb6b6a]" />
                <span className="text-[11px] font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  Image Queue
                </span>
                <span className="text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                  {images.length} photo{images.length !== 1 ? "s" : ""}
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((item) => (
                  <div
                    key={item.id}
                    className={`relative flex-shrink-0 group cursor-pointer rounded-[6px] border-2 transition-all ${
                      activeId === item.id
                        ? "border-[#fb6b6a] shadow-[0_0_0_2px_#fb6b6a33]"
                        : "border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a]/60"
                    }`}
                    onClick={() => selectImage(item, bgColor)}
                  >
                    <img
                      src={item.src}
                      alt={item.name}
                      className="h-16 w-16 object-cover rounded-[4px]"
                    />

                    {item.processedCanvas && (
                      <div className="absolute top-0.5 right-0.5 h-4 w-4 bg-[#10b981] rounded-full flex items-center justify-center">
                        <CheckCircle2 className="h-2.5 w-2.5 text-white" />
                      </div>
                    )}

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeImage(item.id);
                      }}
                      className="absolute -top-1.5 -left-1.5 h-4 w-4 bg-[#ef4444] text-white rounded-full hidden group-hover:flex items-center justify-center shadow"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}

                <label className="flex-shrink-0 h-16 w-16 rounded-[6px] border-2 border-dashed border-[#d1d5db] dark:border-[var(--border)] hover:border-[#fb6b6a] dark:hover:border-[var(--bg-maroon)] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] flex flex-col items-center justify-center cursor-pointer transition-colors gap-0.5">
                  <Plus className="h-5 w-5 text-[#fb6b6a]" />
                  <span className="text-[9px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">Add</span>
                  <input
                    ref={addInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleAddMore}
                    className="hidden"
                  />
                </label>
              </div>
            </Card>
          </div>

          {/* ── Right: Controls ── */}
          <div className="lg:col-span-4 space-y-4">
            <Card className="p-4 glass-card space-y-4">
              <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] pb-2 border-b border-[#e5e7eb] dark:border-[var(--border)] flex items-center justify-between">
                <span>Background Controls</span>
                {activeImage && (
                  <span className="font-normal text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] truncate max-w-[130px]">
                    {activeImage.name}
                  </span>
                )}
              </div>

              {/* Sensitivity & Tolerance */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                  <span>Cutout Tolerance</span>
                  <span className="font-mono text-[#fb6b6a]">{tolerance}</span>
                </div>
                <Slider
                  value={[tolerance]}
                  min={10}
                  max={80}
                  step={1}
                  onValueChange={(v) => setTolerance(v[0])}
                />
              </div>

              {/* Primary Remove Button */}
              <Button
                onClick={handleRemoveBg}
                disabled={isProcessing || !activeImage}
                className="w-full h-9 text-xs font-semibold bg-[#fb6b6a] hover:bg-[#e05655] text-white shadow-sm"
              >
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                {isProcessing ? "Scanning & Removing..." : "Remove Background"}
              </Button>

              {/* Simple Touch-Up Brush (only shown once cutout exists) */}
              {activeImage?.processedCanvas && (
                <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-2">
                  <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                    Touch-Up Brush (Restore / Erase)
                  </Label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={brushMode === "none" ? "default" : "outline"}
                      onClick={() => setBrushMode("none")}
                      className="h-7 text-[11px] px-2"
                    >
                      View
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={brushMode === "restore" ? "default" : "outline"}
                      onClick={() => setBrushMode("restore")}
                      className="h-7 text-[11px] px-2"
                    >
                      <Paintbrush className="h-3 w-3 mr-1" />
                      Restore
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={brushMode === "erase" ? "default" : "outline"}
                      onClick={() => setBrushMode("erase")}
                      className="h-7 text-[11px] px-2"
                    >
                      <Eraser className="h-3 w-3 mr-1" />
                      Erase
                    </Button>
                  </div>
                  {brushMode !== "none" && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                        <span>Brush Size</span>
                        <span className="font-mono text-[#fb6b6a]">{brushSize}px</span>
                      </div>
                      <Slider
                        value={[brushSize]}
                        min={6}
                        max={60}
                        step={2}
                        onValueChange={(v) => setBrushSize(v[0])}
                      />
                    </div>
                  )}
                </div>
              )}

              {/* ── Replace Canvas Backdrop ── */}
              <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-1.5">
                <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                  Replace Canvas Backdrop
                </Label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: "None", val: "transparent" },
                    { label: "White", val: "#ffffff" },
                    { label: "Dark", val: "#09090b" },
                    { label: "Coral", val: "#fb6b6a" },
                    { label: "Sky", val: "#38bdf8" },
                    { label: "Green", val: "#10b981" },
                    { label: "Yellow", val: "#f59e0b" },
                    { label: "Grey", val: "#71717a" },
                  ].map((color) => (
                    <button
                      key={color.val}
                      onClick={() => setBgColor(color.val)}
                      className={`h-7 rounded-[4px] border text-[10px] font-mono transition-all ${
                        bgColor === color.val
                          ? "border-[#fb6b6a] ring-1 ring-[#fb6b6a]"
                          : "border-[#e5e7eb] dark:border-[var(--border)]"
                      }`}
                      style={{
                        backgroundColor: color.val === "transparent" ? "transparent" : color.val,
                        color: color.val === "#ffffff" ? "#000000" : "#ffffff",
                      }}
                    >
                      {color.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick stats */}
              {images.length > 0 && (
                <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
                  <div className="flex justify-between text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                    <span>Total images</span>
                    <span className="text-[#111827] dark:text-[var(--text-primary)] font-semibold">
                      {images.length}
                    </span>
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] mt-1">
                    <span>Processed</span>
                    <span className="text-[#10b981] font-semibold">
                      {images.filter((i) => i.processedCanvas).length} / {images.length}
                    </span>
                  </div>
                  {activeImage?.engineUsed && (
                    <div className="flex justify-between text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] mt-1">
                      <span>Detection Engine</span>
                      <span className="text-[#fb6b6a] font-semibold">
                        {activeImage.engineUsed === "ai-isnet"
                          ? "HD Neural (IS-Net)"
                          : activeImage.engineUsed === "ai-rmbg"
                          ? "Smart Cutout (ORMBG)"
                          : "Local Contour"}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
