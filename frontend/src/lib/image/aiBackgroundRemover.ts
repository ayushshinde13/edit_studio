// Client-Side Neural AI Subject & Object Background Removal Engine
// Features:
// 1. Adaptive Shadow-Lift Pre-Pass for dark-on-dark limbs & low-light scenes
// 2. High-Precision IS-Net FP16 (@imgly/background-removal) + RMBG-1.4 fallback
// 3. Connected-Component Border Artifact Cleanup (removes stray detached banner spots)
// 4. Non-Destructive Cutout Tolerance Matte Refinement

import { removeBackgroundCanvas } from "./imageProcessing";

export interface AiBgRemovalResult {
  cutoutCanvas: HTMLCanvasElement;
  engine: "ai-isnet" | "ai-rmbg" | "local";
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Canvas toBlob failed"))),
      "image/png"
    );
  });
}

async function importRemoteEsm(url: string): Promise<unknown> {
  return import(/* webpackIgnore: true */ url);
}

/**
 * Builds a contrast/shadow-lifted, bounded-size temporary canvas ONLY for object detection.
 * Capping longest edge at 1536px prevents 24MP+ images (e.g. 6000x4000) from exceeding
 * ONNX WASM heap or WebGPU maxTextureDimension2D limits while preserving crisp 1024px+ detection.
 * Final exported cutout colors still come 100% unmodified from `originalCanvas`.
 */
function createShadowLiftedDetectionCanvas(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const MAX_DETECT_DIM = 1536;
  const scale = Math.min(1, MAX_DETECT_DIM / Math.max(sourceCanvas.width, sourceCanvas.height));
  const w = Math.max(1, Math.round(sourceCanvas.width * scale));
  const h = Math.max(1, Math.round(sourceCanvas.height * scale));
  const detCanvas = document.createElement("canvas");
  detCanvas.width = w;
  detCanvas.height = h;
  const ctx = detCanvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Build fast 256-entry shadow-lift LUT (gamma 0.78 + gentle shadow separation)
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    const norm = v / 255;
    // Lift dark shadows without blowing out highlights
    const gammaLifted = Math.pow(norm, 0.78);
    const darkLift = norm < 0.35 ? (0.35 - norm) * 0.18 : 0;
    lut[v] = Math.min(255, Math.round((gammaLifted + darkLift) * 255));
  }

  for (let i = 0; i < d.length; i += 4) {
    d[i] = lut[d[i]];
    d[i + 1] = lut[d[i + 1]];
    d[i + 2] = lut[d[i + 2]];
  }

  ctx.putImageData(imgData, 0, 0);
  return detCanvas;
}

/**
 * Applies alpha mask from `maskSourceCanvas` onto unmodified `originalCanvas`.
 */
function applyMaskToOriginal(
  originalCanvas: HTMLCanvasElement,
  maskSourceCanvas: HTMLCanvasElement
): HTMLCanvasElement {
  const w = originalCanvas.width;
  const h = originalCanvas.height;

  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(originalCanvas, 0, 0, w, h);

  const maskTemp = document.createElement("canvas");
  maskTemp.width = w;
  maskTemp.height = h;
  const mCtx = maskTemp.getContext("2d", { willReadFrequently: true })!;
  mCtx.drawImage(maskSourceCanvas, 0, 0, w, h);

  const origData = ctx.getImageData(0, 0, w, h);
  const maskData = mCtx.getImageData(0, 0, w, h).data;
  const px = origData.data;

  for (let i = 0; i < px.length; i += 4) {
    px[i + 3] = maskData[i + 3];
  }

  ctx.putImageData(origData, 0, 0);
  return out;
}

/**
 * Removes tiny detached background artifacts (e.g. small stray logo circles at image borders)
 * using downscaled connected-component analysis, keeping main foreground subjects intact.
 */
function cleanStrayBorderArtifacts(cutoutCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const w = cutoutCanvas.width;
  const h = cutoutCanvas.height;
  if (w < 64 || h < 64) return cutoutCanvas;

  // Analyze components on a fast max-256px grid
  const scale = Math.min(1, 256 / Math.max(w, h));
  const gw = Math.max(16, Math.round(w * scale));
  const gh = Math.max(16, Math.round(h * scale));

  const gridCanvas = document.createElement("canvas");
  gridCanvas.width = gw;
  gridCanvas.height = gh;
  const gCtx = gridCanvas.getContext("2d", { willReadFrequently: true })!;
  gCtx.drawImage(cutoutCanvas, 0, 0, gw, gh);

  const gData = gCtx.getImageData(0, 0, gw, gh).data;
  const total = gw * gh;
  const labels = new Int32Array(total);
  const queue = new Int32Array(total);

  interface CompInfo {
    id: number;
    area: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }

  const comps: CompInfo[] = [];
  let nextLabel = 1;

  for (let i = 0; i < total; i++) {
    if (labels[i] !== 0 || gData[i * 4 + 3] < 28) continue;

    const id = nextLabel++;
    let qHead = 0;
    let qTail = 0;
    labels[i] = id;
    queue[qTail++] = i;

    let area = 0;
    let minX = gw;
    let minY = gh;
    let maxX = 0;
    let maxY = 0;

    while (qHead < qTail) {
      const curr = queue[qHead++];
      const x = curr % gw;
      const y = Math.floor(curr / gw);
      area++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const neighbors = [
        x > 0 ? curr - 1 : -1,
        x < gw - 1 ? curr + 1 : -1,
        y > 0 ? curr - gw : -1,
        y < gh - 1 ? curr + gw : -1,
      ];

      for (let n = 0; n < 4; n++) {
        const next = neighbors[n];
        if (next !== -1 && labels[next] === 0 && gData[next * 4 + 3] >= 28) {
          labels[next] = id;
          queue[qTail++] = next;
        }
      }
    }

    comps.push({ id, area, minX, minY, maxX, maxY });
  }

  if (comps.length <= 1) return cutoutCanvas;

  // Find primary (largest) subject component
  comps.sort((a, b) => b.area - a.area);
  const primary = comps[0];

  // Decide which components are stray noise to drop
  const dropSet = new Set<number>();
  const padX = Math.round(gw * 0.08);
  const padY = Math.round(gh * 0.08);

  for (let c = 1; c < comps.length; c++) {
    const comp = comps[c];
    const relArea = comp.area / primary.area;
    const isNearPrimary =
      comp.maxX >= primary.minX - padX &&
      comp.minX <= primary.maxX + padX &&
      comp.maxY >= primary.minY - padY &&
      comp.minY <= primary.maxY + padY;

    // Only drop tiny detached spots (< 6% of primary subject) far outside primary's vicinity
    if (relArea < 0.06 && !isNearPrimary) {
      dropSet.add(comp.id);
    }
  }

  if (dropSet.size === 0) return cutoutCanvas;

  const ctx = cutoutCanvas.getContext("2d", { willReadFrequently: true })!;
  const fullData = ctx.getImageData(0, 0, w, h);
  const px = fullData.data;

  for (let y = 0; y < h; y++) {
    const gy = Math.min(gh - 1, Math.floor((y / h) * gh));
    for (let x = 0; x < w; x++) {
      const gx = Math.min(gw - 1, Math.floor((x / w) * gw));
      const lbl = labels[gy * gw + gx];
      if (dropSet.has(lbl)) {
        px[(y * w + x) * 4 + 3] = 0;
      }
    }
  }

  ctx.putImageData(fullData, 0, 0);
  return cutoutCanvas;
}

/**
 * Primary segmentation engine via @imgly/background-removal (IS-Net)
 */
async function runImglySegmentation(
  originalCanvas: HTMLCanvasElement,
  detectionCanvas: HTMLCanvasElement,
  onProgress?: (stage: string, percent: number) => void
): Promise<HTMLCanvasElement | null> {
  try {
    onProgress?.("Loading object detection model...", 15);
    const mod = (await importRemoteEsm(
      "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm"
    )) as {
      removeBackground?: (img: Blob, cfg?: Record<string, unknown>) => Promise<Blob>;
      default?: (img: Blob, cfg?: Record<string, unknown>) => Promise<Blob>;
    };

    const removeBackground = mod.removeBackground || mod.default;
    if (typeof removeBackground !== "function") {
      throw new Error("removeBackground export not found");
    }

    onProgress?.("Scanning image & isolating subject (HD)...", 32);
    const inputBlob = await canvasToBlob(detectionCanvas);

    const runWithModel = async (
      modelVariant: "isnet_fp16" | "isnet_quint8",
      device: "cpu" | "gpu"
    ) => {
      return await removeBackground(inputBlob, {
        model: modelVariant,
        device,
        // Disable cross-origin module worker proxy inside jsDelivr +esm bundles to avoid ONNX worker/WASM crashes
        proxyToWorker: false,
        output: {
          format: "image/png",
          type: "foreground",
        },
        progress: (key: string, current: number, total: number) => {
          if (total > 0) {
            const ratio = Math.min(1, current / total);
            const pct = Math.min(92, Math.round(32 + ratio * 58));
            const label = key.includes("fetch")
              ? "Downloading HD model weights..."
              : "Scanning subject & dark contours...";
            onProgress?.(label, pct);
          }
        },
      });
    };

    let outBlob: Blob;
    try {
      outBlob = await runWithModel("isnet_fp16", "cpu");
    } catch {
      outBlob = await runWithModel("isnet_quint8", "cpu");
    }

    onProgress?.("Refining edges & cleaning stray noise...", 96);
    const cutoutImg = await loadImageFromBlob(outBlob);

    const maskSourceCanvas = document.createElement("canvas");
    maskSourceCanvas.width = originalCanvas.width;
    maskSourceCanvas.height = originalCanvas.height;
    maskSourceCanvas
      .getContext("2d")!
      .drawImage(cutoutImg, 0, 0, originalCanvas.width, originalCanvas.height);

    const composited = applyMaskToOriginal(originalCanvas, maskSourceCanvas);
    const cleaned = cleanStrayBorderArtifacts(composited);
    onProgress?.("Complete", 100);
    return cleaned;
  } catch (err) {
    console.warn("IS-Net engine failed, trying fallback:", err);
    return null;
  }
}

/**
 * Secondary neural engine via @huggingface/transformers (onnx-community/ormbg-ONNX)
 * Uses native Transformers.js background-removal pipeline (no custom model class warnings).
 */
async function runTransformersRmbg(
  originalCanvas: HTMLCanvasElement,
  detectionCanvas: HTMLCanvasElement,
  onProgress?: (stage: string, percent: number) => void
): Promise<HTMLCanvasElement | null> {
  try {
    onProgress?.("Loading ORMBG neural segmentation...", 25);
    const tf = (await importRemoteEsm(
      "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.0/+esm"
    )) as {
      pipeline: (
        task: string,
        model: string,
        opts?: Record<string, unknown>
      ) => Promise<(img: unknown) => Promise<Array<{ toCanvas: () => HTMLCanvasElement }>>>;
      RawImage: {
        fromCanvas: (c: HTMLCanvasElement) => unknown;
      };
    };

    const segmenter = await tf.pipeline("background-removal", "onnx-community/ormbg-ONNX", {
      device: "wasm",
    });

    onProgress?.("Scanning foreground object...", 65);
    const rawImg = tf.RawImage.fromCanvas(detectionCanvas);
    const output = await segmenter(rawImg);

    onProgress?.("Extracting cutout mask...", 90);
    const firstResult = output?.[0];
    if (!firstResult) throw new Error("Empty segmentation output");

    const maskCanvas = firstResult.toCanvas();

    const w = originalCanvas.width;
    const h = originalCanvas.height;
    const outCanvas = document.createElement("canvas");
    outCanvas.width = w;
    outCanvas.height = h;
    const ctx = outCanvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(originalCanvas, 0, 0, w, h);

    const alphaCanvas = document.createElement("canvas");
    alphaCanvas.width = w;
    alphaCanvas.height = h;
    const aCtx = alphaCanvas.getContext("2d", { willReadFrequently: true })!;
    aCtx.drawImage(maskCanvas, 0, 0, w, h);
    const aData = aCtx.getImageData(0, 0, w, h);
    const px = aData.data;

    // Detect whether toCanvas() emitted an RGBA cutout (varying alpha) or grayscale mask (opaque alpha)
    let hasTransparency = false;
    for (let i = 3; i < px.length; i += 64) {
      if (px[i] < 250) {
        hasTransparency = true;
        break;
      }
    }

    if (!hasTransparency) {
      for (let i = 0; i < px.length; i += 4) {
        px[i + 3] = px[i];
      }
      aCtx.putImageData(aData, 0, 0);
    }

    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(alphaCanvas, 0, 0);
    ctx.globalCompositeOperation = "source-over";

    const cleaned = cleanStrayBorderArtifacts(outCanvas);
    onProgress?.("Complete", 100);
    return cleaned;
  } catch (err) {
    console.warn("ORMBG fallback failed, using local engine:", err);
    return null;
  }
}

/**
 * Refines an AI neural cutout's alpha threshold cleanly based on Cutout Tolerance (10..80, default 35).
 * At tolerance=35, returns the untouched neural cutout.
 */
export function refineNeuralCutoutTolerance(
  neuralCanvas: HTMLCanvasElement,
  tolerance: number
): HTMLCanvasElement {
  if (tolerance === 35) return neuralCanvas;

  const w = neuralCanvas.width;
  const h = neuralCanvas.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(neuralCanvas, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Higher tolerance -> trims outer halos; lower tolerance -> recovers dark/faint subject areas
  const delta = tolerance - 35;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a > 0 && a < 255) {
      if (delta > 0) {
        d[i + 3] = Math.max(0, Math.round(a - delta * 2.2));
      } else {
        const boost = 1 + Math.abs(delta) / 14;
        d[i + 3] = a > 12 ? Math.min(255, Math.round(a * boost)) : a;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

/**
 * Main AI Object Segmentation Entry Point
 */
export async function removeBackgroundWithAi(
  sourceCanvas: HTMLCanvasElement,
  tolerance = 35,
  onProgress?: (stage: string, percent: number) => void
): Promise<AiBgRemovalResult> {
  if (typeof window !== "undefined") {
    // Prepare shadow-lifted detection copy so dark limbs/pants stand out cleanly
    const detectionCanvas = createShadowLiftedDetectionCanvas(sourceCanvas);

    // 1. Primary AI IS-Net FP16
    const isnetCanvas = await runImglySegmentation(sourceCanvas, detectionCanvas, onProgress);
    if (isnetCanvas) {
      return {
        cutoutCanvas: isnetCanvas,
        engine: "ai-isnet",
      };
    }

    // 2. Secondary AI RMBG-1.4
    const rmbgCanvas = await runTransformersRmbg(sourceCanvas, detectionCanvas, onProgress);
    if (rmbgCanvas) {
      return {
        cutoutCanvas: rmbgCanvas,
        engine: "ai-rmbg",
      };
    }
  }

  // 3. Offline local fallback
  onProgress?.("Applying local boundary segmentation...", 85);
  const localCanvas = removeBackgroundCanvas(sourceCanvas, tolerance);
  onProgress?.("Complete", 100);
  return {
    cutoutCanvas: localCanvas,
    engine: "local",
  };
}
