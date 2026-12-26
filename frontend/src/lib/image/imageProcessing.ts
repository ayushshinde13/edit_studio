// Image manipulation utilities: Resize, Inpaint Watermark, Effects, Background Cutout, and Collage
import { zlibSync } from "fflate";

export interface ResizeOptions {
  width: number;
  height: number;
  format: "image/jpeg" | "image/png" | "image/webp";
  quality?: number; // 0 to 1
  targetSizeKB?: number;
  fitMode?: "contain" | "cover" | "stretch";
}

export async function resizeImage(
  imgSource: HTMLImageElement | ImageBitmap,
  options: ResizeOptions
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = options.width;
  canvas.height = options.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create 2D canvas");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const srcW = imgSource.width;
  const srcH = imgSource.height;
  const targetW = options.width;
  const targetH = options.height;

  if (options.fitMode === "contain") {
    const ratio = Math.min(targetW / srcW, targetH / srcH);
    const renderW = srcW * ratio;
    const renderH = srcH * ratio;
    const offsetX = (targetW - renderW) / 2;
    const offsetY = (targetH - renderH) / 2;
    ctx.drawImage(imgSource, offsetX, offsetY, renderW, renderH);
  } else if (options.fitMode === "cover") {
    const ratio = Math.max(targetW / srcW, targetH / srcH);
    const renderW = srcW * ratio;
    const renderH = srcH * ratio;
    const offsetX = (targetW - renderW) / 2;
    const offsetY = (targetH - renderH) / 2;
    ctx.drawImage(imgSource, offsetX, offsetY, renderW, renderH);
  } else {
    ctx.drawImage(imgSource, 0, 0, targetW, targetH);
  }

  // If targetSizeKB is set, binary search on quality
  if (options.targetSizeKB && options.format !== "image/png") {
    let minQ = 0.05;
    let maxQ = 1.0;
    let bestBlob: Blob | null = null;

    for (let iter = 0; iter < 6; iter++) {
      const midQ = (minQ + maxQ) / 2;
      const b = await new Promise<Blob | null>((res) => canvas.toBlob(res, options.format, midQ));
      if (!b) break;
      const sizeKB = b.size / 1024;
      bestBlob = b;
      if (sizeKB > options.targetSizeKB) {
        maxQ = midQ;
      } else {
        minQ = midQ;
      }
    }
    if (bestBlob) return bestBlob;
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Canvas toBlob failed"))),
      options.format,
      options.quality ?? 0.92
    );
  });
}

export interface CompressOptions {
  mode: "quality" | "targetSize";
  format: "image/jpeg" | "image/webp" | "image/png";
  quality?: number; // 0.05 to 1.0
  targetSizeKB?: number;
  maxDimension?: number; // optional max width/height cap in px
  fillBackground?: string; // background fill when saving JPEG
  originalBlob?: Blob; // used to avoid size bloat on same-format unresized compression
  originalType?: string;
  signal?: { cancelled: boolean };
}

export interface CompressResult {
  blob: Blob;
  width: number;
  height: number;
  usedQuality: number;
  scaleApplied: number;
  format: "image/jpeg" | "image/webp" | "image/png";
  keptOriginal?: boolean;
}

const PNG_CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function pngCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = PNG_CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = pngCrc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

interface ColorEntry {
  r: number;
  g: number;
  b: number;
  a: number;
  count: number;
}

function encodeIndexedPng8(
  canvas: HTMLCanvasElement,
  maxColors: number,
  zlibLevel: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = 6
): Blob {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create 2D canvas");

  const width = canvas.width;
  const height = canvas.height;
  const imgData = ctx.getImageData(0, 0, width, height);
  const rgba = imgData.data;
  const totalPixels = width * height;
  const paletteLimit = Math.max(2, Math.min(256, Math.round(maxColors)));

  // Uniformly sample pixels (up to ~24k samples) into weighted unique RGBA buckets
  const stride = Math.max(1, Math.floor(totalPixels / 24000));
  const colorMap = new Map<number, ColorEntry>();
  let hasAlpha = false;

  for (let p = 0; p < totalPixels; p += stride) {
    const idx = p * 4;
    const a = rgba[idx + 3];
    if (a < 255) hasAlpha = true;
    const r = a === 0 ? 0 : rgba[idx];
    const g = a === 0 ? 0 : rgba[idx + 1];
    const b = a === 0 ? 0 : rgba[idx + 2];
    const key = ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
    const existing = colorMap.get(key);
    if (existing) {
      existing.count++;
    } else {
      colorMap.set(key, { r, g, b, a, count: 1 });
    }
  }

  // Also check full alpha presence cheaply if sampled image looked opaque
  if (!hasAlpha) {
    for (let i = 3; i < rgba.length; i += 4) {
      if (rgba[i] < 255) {
        hasAlpha = true;
        break;
      }
    }
  }

  let palette: Array<{ r: number; g: number; b: number; a: number }>;
  const entries = Array.from(colorMap.values());

  if (entries.length <= paletteLimit) {
    palette = entries.map((e) => ({ r: e.r, g: e.g, b: e.b, a: e.a }));
  } else {
    type Box = { items: ColorEntry[]; score: number; splitAxis: "r" | "g" | "b" | "a" };
    const computeBoxStats = (items: ColorEntry[]): Box => {
      let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0, minA = 255, maxA = 0;
      let totalWeight = 0;
      for (const it of items) {
        if (it.r < minR) minR = it.r;
        if (it.r > maxR) maxR = it.r;
        if (it.g < minG) minG = it.g;
        if (it.g > maxG) maxG = it.g;
        if (it.b < minB) minB = it.b;
        if (it.b > maxB) maxB = it.b;
        if (it.a < minA) minA = it.a;
        if (it.a > maxA) maxA = it.a;
        totalWeight += it.count;
      }
      const rr = maxR - minR;
      const gg = maxG - minG;
      const bb = maxB - minB;
      const aa = hasAlpha ? (maxA - minA) * 1.4 : 0;
      const maxRange = Math.max(rr, gg, bb, aa);
      let splitAxis: "r" | "g" | "b" | "a" = "r";
      if (aa >= rr && aa >= gg && aa >= bb && maxA > minA) splitAxis = "a";
      else if (gg >= rr && gg >= bb) splitAxis = "g";
      else if (bb >= rr && bb >= gg) splitAxis = "b";
      return {
        items,
        score: items.length > 1 ? maxRange * Math.sqrt(totalWeight) : -1,
        splitAxis,
      };
    };

    const boxes: Box[] = [computeBoxStats(entries)];
    while (boxes.length < paletteLimit) {
      let bestIdx = -1;
      let bestScore = 0;
      for (let i = 0; i < boxes.length; i++) {
        if (boxes[i].score > bestScore && boxes[i].items.length > 1) {
          bestScore = boxes[i].score;
          bestIdx = i;
        }
      }
      if (bestIdx === -1) break;

      const target = boxes[bestIdx];
      const axis = target.splitAxis;
      target.items.sort((x, y) => x[axis] - y[axis]);

      let totalWeight = 0;
      for (const it of target.items) totalWeight += it.count;
      let accum = 0;
      let splitAt = 1;
      for (let i = 0; i < target.items.length - 1; i++) {
        accum += target.items[i].count;
        if (accum * 2 >= totalWeight) {
          splitAt = Math.max(1, i + 1);
          break;
        }
      }

      const left = target.items.slice(0, splitAt);
      const right = target.items.slice(splitAt);
      boxes.splice(bestIdx, 1, computeBoxStats(left), computeBoxStats(right));
    }

    palette = boxes.map((box) => {
      let sr = 0, sg = 0, sb = 0, sa = 0, w = 0;
      for (const it of box.items) {
        sr += it.r * it.count;
        sg += it.g * it.count;
        sb += it.b * it.count;
        sa += it.a * it.count;
        w += it.count;
      }
      return {
        r: Math.round(sr / w),
        g: Math.round(sg / w),
        b: Math.round(sb / w),
        a: Math.round(sa / w),
      };
    });
  }

  // Sort palette by luminance to improve DEFLATE run correlations
  palette.sort((p1, p2) => (p1.r * 299 + p1.g * 587 + p1.b * 114) - (p2.r * 299 + p2.g * 587 + p2.b * 114));

  const palLen = palette.length;
  const palR = new Int16Array(palLen);
  const palG = new Int16Array(palLen);
  const palB = new Int16Array(palLen);
  const palA = new Int16Array(palLen);
  for (let i = 0; i < palLen; i++) {
    palR[i] = palette[i].r;
    palG[i] = palette[i].g;
    palB[i] = palette[i].b;
    palA[i] = palette[i].a;
  }

  // High-precision RGB LUT (6-bit per channel = 64 levels -> max ~3/255 rounding) for opaque lookup,
  // paired with Floyd-Steinberg error diffusion so dark/smooth gradients never band or turn blocky.
  const opaqueCache = hasAlpha ? null : new Int16Array(262144).fill(-1);
  const alphaCache = hasAlpha ? new Map<number, number>() : null;

  const findNearestIndex = (r: number, g: number, b: number, a: number): number => {
    if (!hasAlpha && opaqueCache) {
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      const cached = opaqueCache[key];
      if (cached !== -1) return cached;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let k = 0; k < palLen; k++) {
        const dr = r - palR[k];
        const dg = g - palG[k];
        const db = b - palB[k];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = k;
          if (dist === 0) break;
        }
      }
      opaqueCache[key] = bestIdx;
      return bestIdx;
    }

    const key = (((r >> 2) << 18) | ((g >> 2) << 12) | ((b >> 2) << 6) | (a >> 2)) >>> 0;
    const cached = alphaCache!.get(key);
    if (cached !== undefined) return cached;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let k = 0; k < palLen; k++) {
      const dr = r - palR[k];
      const dg = g - palG[k];
      const db = b - palB[k];
      const da = a - palA[k];
      const dist = dr * dr + dg * dg + db * db + da * da * 2;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = k;
        if (dist === 0) break;
      }
    }
    alphaCache!.set(key, bestIdx);
    return bestIdx;
  };

  // Two-row Floyd-Steinberg error buffers (RGB + optional A)
  let errCurr = new Float32Array(width * 4);
  let errNext = new Float32Array(width * 4);
  const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

  const rawScanlines = new Uint8Array(height * (1 + width));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width);
    rawScanlines[rowStart] = 0; // Filter type 0 (None)
    const pixelRowBase = y * width * 4;
    errNext.fill(0);

    for (let x = 0; x < width; x++) {
      const i = pixelRowBase + x * 4;
      const rawA = rgba[i + 3];
      const a = hasAlpha ? clampByte(rawA + errCurr[x * 4 + 3]) : 255;

      if (a === 0) {
        const bestIdx = findNearestIndex(0, 0, 0, 0);
        rawScanlines[rowStart + 1 + x] = bestIdx;
        continue;
      }

      const r = clampByte((rawA === 0 ? 0 : rgba[i]) + errCurr[x * 4]);
      const g = clampByte((rawA === 0 ? 0 : rgba[i + 1]) + errCurr[x * 4 + 1]);
      const b = clampByte((rawA === 0 ? 0 : rgba[i + 2]) + errCurr[x * 4 + 2]);

      const bestIdx = findNearestIndex(r, g, b, a);
      rawScanlines[rowStart + 1 + x] = bestIdx;

      // Attenuated Floyd-Steinberg diffusion (0.85 prevents speckle in clean areas)
      const er = (r - palR[bestIdx]) * 0.85;
      const eg = (g - palG[bestIdx]) * 0.85;
      const eb = (b - palB[bestIdx]) * 0.85;
      const ea = hasAlpha ? (a - palA[bestIdx]) * 0.75 : 0;

      if (Math.abs(er) > 1.5 || Math.abs(eg) > 1.5 || Math.abs(eb) > 1.5 || Math.abs(ea) > 1.5) {
        if (x + 1 < width) {
          const n = (x + 1) * 4;
          errCurr[n] += er * (7 / 16);
          errCurr[n + 1] += eg * (7 / 16);
          errCurr[n + 2] += eb * (7 / 16);
          if (hasAlpha) errCurr[n + 3] += ea * (7 / 16);
        }
        if (y + 1 < height) {
          if (x - 1 >= 0) {
            const bl = (x - 1) * 4;
            errNext[bl] += er * (3 / 16);
            errNext[bl + 1] += eg * (3 / 16);
            errNext[bl + 2] += eb * (3 / 16);
            if (hasAlpha) errNext[bl + 3] += ea * (3 / 16);
          }
          const bc = x * 4;
          errNext[bc] += er * (5 / 16);
          errNext[bc + 1] += eg * (5 / 16);
          errNext[bc + 2] += eb * (5 / 16);
          if (hasAlpha) errNext[bc + 3] += ea * (5 / 16);

          if (x + 1 < width) {
            const br = (x + 1) * 4;
            errNext[br] += er * (1 / 16);
            errNext[br + 1] += eg * (1 / 16);
            errNext[br + 2] += eb * (1 / 16);
            if (hasAlpha) errNext[br + 3] += ea * (1 / 16);
          }
        }
      }
    }

    const tmp = errCurr;
    errCurr = errNext;
    errNext = tmp;
  }

  const ihdrData = new Uint8Array(13);
  const ihdrView = new DataView(ihdrData.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 3; // indexed color type
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // non-interlaced

  const plteData = new Uint8Array(palLen * 3);
  for (let i = 0; i < palLen; i++) {
    plteData[i * 3] = palette[i].r;
    plteData[i * 3 + 1] = palette[i].g;
    plteData[i * 3 + 2] = palette[i].b;
  }

  const chunks: Uint8Array[] = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    makePngChunk("IHDR", ihdrData),
    makePngChunk("PLTE", plteData),
  ];

  if (hasAlpha) {
    const trnsData = new Uint8Array(palLen);
    for (let i = 0; i < palLen; i++) {
      trnsData[i] = palette[i].a;
    }
    chunks.push(makePngChunk("tRNS", trnsData));
  }

  const compressedIdat = zlibSync(rawScanlines, { level: zlibLevel });
  chunks.push(makePngChunk("IDAT", compressedIdat));
  chunks.push(makePngChunk("IEND", new Uint8Array(0)));

  const totalBytes = chunks.reduce((acc, c) => acc + c.length, 0);
  const pngBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    pngBytes.set(chunk, offset);
    offset += chunk.length;
  }

  return new Blob([pngBytes], { type: "image/png" });
}

function drawForCompression(
  imgSource: HTMLImageElement | ImageBitmap,
  targetW: number,
  targetH: number,
  format: "image/jpeg" | "image/webp" | "image/png",
  fillBackground = "#ffffff"
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create 2D canvas");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (format === "image/jpeg") {
    ctx.fillStyle = fillBackground;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(imgSource, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
  format: "image/jpeg" | "image/webp" | "image/png",
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Canvas compression failed"))),
      format,
      format === "image/png" ? undefined : quality
    );
  });
}

export async function compressImage(
  imgSource: HTMLImageElement | ImageBitmap,
  options: CompressOptions
): Promise<CompressResult> {
  const srcW = imgSource.width;
  const srcH = imgSource.height;
  let baseScale = 1;
  if (options.maxDimension && options.maxDimension > 0) {
    const largest = Math.max(srcW, srcH);
    if (largest > options.maxDimension) {
      baseScale = options.maxDimension / largest;
    }
  }

  const baseW = Math.max(1, Math.round(srcW * baseScale));
  const baseH = Math.max(1, Math.round(srcH * baseScale));
  const requestedQuality = Math.max(0.05, Math.min(1, options.quality ?? 0.8));
  const originalBytes = options.originalBlob?.size;
  const sameFormatAndSize = Boolean(
    options.originalBlob &&
      options.originalType === options.format &&
      baseScale === 1
  );

  if (options.mode === "quality" || !options.targetSizeKB || options.targetSizeKB <= 0) {
    const canvas = drawForCompression(
      imgSource,
      baseW,
      baseH,
      options.format,
      options.fillBackground
    );

    let blob: Blob;
    if (options.format === "image/png") {
      if (requestedQuality >= 0.92) {
        blob = await encodeCanvasBlob(canvas, "image/png");
      } else {
        // Map 0.10..0.91 quality -> 64..256 dithered palette colors (PNG-8)
        const paletteColors = Math.max(
          64,
          Math.min(256, Math.round(64 + ((requestedQuality - 0.1) / 0.81) * 192))
        );
        blob = encodeIndexedPng8(canvas, paletteColors);
      }
    } else {
      blob = await encodeCanvasBlob(canvas, options.format, requestedQuality);
    }

    // Never inflate same-format unresized output above original bytes
    if (sameFormatAndSize && options.originalBlob && blob.size > options.originalBlob.size) {
      return {
        blob: options.originalBlob,
        width: baseW,
        height: baseH,
        usedQuality: requestedQuality,
        scaleApplied: baseScale,
        format: options.format,
        keptOriginal: true,
      };
    }

    return {
      blob,
      width: baseW,
      height: baseH,
      usedQuality: requestedQuality,
      scaleApplied: baseScale,
      format: options.format,
    };
  }

  const targetBytes = Math.max(1024, Math.round(options.targetSizeKB * 1024));

  // If the file is already smaller than or equal to target KB in the same format & size, keep it intact
  if (sameFormatAndSize && options.originalBlob && options.originalBlob.size <= targetBytes) {
    return {
      blob: options.originalBlob,
      width: baseW,
      height: baseH,
      usedQuality: 1,
      scaleApplied: baseScale,
      format: options.format,
      keptOriginal: true,
    };
  }

  // Two-pass adaptive target size search:
  // Pass 1 preserves crisp visual quality (JPEG/WebP q >= 0.58, PNG >= 128 colors) and uses
  // area-ratio scale jumping so large images reach tight targets in ~3-5 probes instead of freezing.
  const yieldFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const checkCancelled = () => {
    if (options.signal?.cancelled) throw new Error("Compression cancelled");
  };

  // Scale floor dynamically adapts so even 4K/8K images can reach tiny target KB sizes (~16px min side)
  // while tiny icons/thumbnails never break.
  const minScaleFactor = Math.max(
    0.004,
    Math.min(1, 16 / Math.max(1, Math.max(baseW, baseH)))
  );

  let smallestOverall: CompressResult | null = null;

  if (options.format === "image/png") {
    const passes = [
      { pngColors: [256, 192, 128] as const },
      { pngColors: [96, 48] as const },
    ];

    const totalBasePixels = baseW * baseH;
    // Avoid freezing/OOMing on massive >1.5MP PNGs when targetBytes is physically tiny
    const initialPngFactor =
      totalBasePixels > 1_500_000 && targetBytes < totalBasePixels * 0.003
        ? Math.max(
            minScaleFactor,
            Math.min(1, Number(Math.sqrt((targetBytes * 12) / totalBasePixels).toFixed(3)))
          )
        : 1;

    for (let passIdx = 0; passIdx < passes.length; passIdx++) {
      const passColors = passes[passIdx].pngColors;
      let factor = initialPngFactor;
      let bestFactorThisPass = factor;

      if (passIdx === 1 && smallestOverall && smallestOverall.scaleApplied > 0) {
        // Start Pass 2 near the smallest scale tested in Pass 1
        factor = Math.max(minScaleFactor, Math.min(1, smallestOverall.scaleApplied / baseScale));
      }

      for (let step = 0; step < 10; step++) {
        checkCancelled();
        if (step > 0) await yieldFrame();
        checkCancelled();

        const w = Math.max(1, Math.min(baseW, Math.round(baseW * factor)));
        const h = Math.max(1, Math.min(baseH, Math.round(baseH * factor)));
        const totalScale = baseScale * factor;
        bestFactorThisPass = factor;

        const canvas = drawForCompression(imgSource, w, h, "image/png");
        const colorCounts =
          factor === 1 && originalBytes && targetBytes > originalBytes
            ? [256]
            : [...passColors];

        // Probe the leanest color count first to decide quickly if this scale can meet goal/target
        const minColorProbe = colorCounts[colorCounts.length - 1];
        const goalBytes =
          factor === 1 && originalBytes && targetBytes > originalBytes
            ? originalBytes
            : targetBytes;

        const probeBlob = encodeIndexedPng8(
          canvas,
          minColorProbe,
          colorCounts.length === 1 ? 6 : 4
        );
        const probeCandidate: CompressResult = {
          blob: probeBlob,
          width: w,
          height: h,
          usedQuality: Number((minColorProbe / 256).toFixed(2)),
          scaleApplied: totalScale,
          format: "image/png",
        };
        if (!smallestOverall || probeBlob.size < smallestOverall.blob.size) {
          smallestOverall = probeCandidate;
        }

        if (probeBlob.size <= targetBytes) {
          // Fits under targetBytes! Try higher color fidelity in this pass from richest downward.
          let bestOverGoal: CompressResult | null = probeCandidate;
          for (const colors of colorCounts) {
            if (colors === minColorProbe && colorCounts.length === 1) {
              return probeCandidate;
            }
            const blob = encodeIndexedPng8(canvas, colors, 6);
            const candidate: CompressResult = {
              blob,
              width: w,
              height: h,
              usedQuality: Number((colors / 256).toFixed(2)),
              scaleApplied: totalScale,
              format: "image/png",
            };
            if (!smallestOverall || blob.size < smallestOverall.blob.size) {
              smallestOverall = candidate;
            }
            if (blob.size <= goalBytes) {
              return candidate;
            }
            if (blob.size <= targetBytes) {
              bestOverGoal = candidate;
              break;
            }
          }
          if (bestOverGoal) return bestOverGoal;
        }

        if (factor <= minScaleFactor) break;

        // Jump scale proportionally to sqrt(target / actual)
        const ratio = Math.sqrt((targetBytes * 0.88) / Math.max(1, probeBlob.size));
        const clampedStep = Math.min(0.84, Math.max(0.18, ratio));
        const nextFactor = Math.max(minScaleFactor, Number((factor * clampedStep).toFixed(3)));
        if (nextFactor >= bestFactorThisPass - 0.003) break;
        factor = nextFactor;
      }
    }

    if (smallestOverall) return smallestOverall;
    throw new Error("Unable to compress image");
  }

  // JPEG / WebP two-pass search with quality floor + adaptive scale jump
  const qualityPasses = [
    { minQuality: 0.58 },
    { minQuality: 0.28 },
  ];

  for (let passIdx = 0; passIdx < qualityPasses.length; passIdx++) {
    const passMinQ = qualityPasses[passIdx].minQuality;
    let factor = 1;
    if (passIdx === 1 && smallestOverall && smallestOverall.scaleApplied > 0) {
      factor = Math.max(minScaleFactor, Math.min(1, smallestOverall.scaleApplied / baseScale));
    }

    for (let step = 0; step < 10; step++) {
      checkCancelled();
      if (step > 0) await yieldFrame();
      checkCancelled();

      const w = Math.max(1, Math.min(baseW, Math.round(baseW * factor)));
      const h = Math.max(1, Math.min(baseH, Math.round(baseH * factor)));
      const totalScale = baseScale * factor;

      const canvas = drawForCompression(
        imgSource,
        w,
        h,
        options.format,
        options.fillBackground
      );

      const goalBytes =
        factor === 1 && originalBytes && targetBytes > originalBytes
          ? Math.max(1024, Math.floor(originalBytes * 0.98))
          : targetBytes;

      const highBlob = await encodeCanvasBlob(canvas, options.format, 0.94);
      if (!smallestOverall || highBlob.size < smallestOverall.blob.size) {
        smallestOverall = {
          blob: highBlob,
          width: w,
          height: h,
          usedQuality: 0.94,
          scaleApplied: totalScale,
          format: options.format,
        };
      }

      if (highBlob.size <= goalBytes) {
        return {
          blob: highBlob,
          width: w,
          height: h,
          usedQuality: 0.94,
          scaleApplied: totalScale,
          format: options.format,
        };
      }

      const minSearchQ =
        factor === 1 && originalBytes && targetBytes > originalBytes
          ? 0.72
          : passMinQ;
      const minBlob = await encodeCanvasBlob(canvas, options.format, minSearchQ);
      if (!smallestOverall || minBlob.size < smallestOverall.blob.size) {
        smallestOverall = {
          blob: minBlob,
          width: w,
          height: h,
          usedQuality: minSearchQ,
          scaleApplied: totalScale,
          format: options.format,
        };
      }

      if (minBlob.size > goalBytes) {
        if (factor === 1 && originalBytes && targetBytes > originalBytes && highBlob.size <= targetBytes) {
          return {
            blob: highBlob,
            width: w,
            height: h,
            usedQuality: 0.94,
            scaleApplied: totalScale,
            format: options.format,
          };
        }
        if (factor <= minScaleFactor) {
          if (passIdx === 1) {
            const emergencyBlob = await encodeCanvasBlob(canvas, options.format, 0.12);
            if (emergencyBlob.size < smallestOverall.blob.size) {
              smallestOverall = {
                blob: emergencyBlob,
                width: w,
                height: h,
                usedQuality: 0.12,
                scaleApplied: totalScale,
                format: options.format,
              };
            }
          }
          break;
        }
        const ratio = Math.sqrt((goalBytes * 0.9) / Math.max(1, minBlob.size));
        const clampedStep = Math.min(0.84, Math.max(0.18, ratio));
        const nextFactor = Math.max(minScaleFactor, Number((factor * clampedStep).toFixed(3)));
        if (nextFactor >= factor - 0.003) break;
        factor = nextFactor;
        continue;
      }

      let minQ = minSearchQ;
      let maxQ = 0.94;
      let bestUnder: { blob: Blob; q: number } = { blob: minBlob, q: minSearchQ };

      for (let iter = 0; iter < 7; iter++) {
        checkCancelled();
        const midQ = (minQ + maxQ) / 2;
        const b = await encodeCanvasBlob(canvas, options.format, midQ);
        if (!smallestOverall || b.size < smallestOverall.blob.size) {
          smallestOverall = {
            blob: b,
            width: w,
            height: h,
            usedQuality: midQ,
            scaleApplied: totalScale,
            format: options.format,
          };
        }
        if (b.size <= goalBytes) {
          bestUnder = { blob: b, q: midQ };
          minQ = midQ;
        } else {
          maxQ = midQ;
        }
      }

      return {
        blob: bestUnder.blob,
        width: w,
        height: h,
        usedQuality: bestUnder.q,
        scaleApplied: totalScale,
        format: options.format,
      };
    }
  }

  if (smallestOverall) return smallestOverall;
  throw new Error("Unable to compress image");
}

// High-Fidelity Continuous Radial Ray Inpainting with Boundary Relaxation
export function inpaintCanvasRegion(
  sourceCanvas: HTMLCanvasElement,
  maskCanvas: HTMLCanvasElement
): HTMLCanvasElement {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const total = width * height;

  const resultCanvas = document.createElement("canvas");
  resultCanvas.width = width;
  resultCanvas.height = height;
  const resCtx = resultCanvas.getContext("2d")!;
  resCtx.drawImage(sourceCanvas, 0, 0);

  const imgData = resCtx.getImageData(0, 0, width, height);
  const maskCtx = maskCanvas.getContext("2d")!;
  const maskData = maskCtx.getImageData(0, 0, width, height);

  const pixels = imgData.data;
  const maskPixels = maskData.data;

  // Step 1: Detect bounding box of masked pixels
  let minX = width, minY = height, maxX = 0, maxY = 0;
  let maskCount = 0;
  const initialMask = new Uint8Array(total);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const pIdx = idx * 4;
      if (maskPixels[pIdx + 3] > 15 || maskPixels[pIdx] > 40) {
        initialMask[idx] = 1;
        maskCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maskCount === 0) return resultCanvas;

  // Step 2: Dilate mask by 2px to ensure anti-aliased watermark borders are fully covered
  const mask = new Uint8Array(total);
  const dilationR = 2;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = y * width + x;
      if (initialMask[idx] === 1) {
        for (let dy = -dilationR; dy <= dilationR; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -dilationR; dx <= dilationR; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            if (dx * dx + dy * dy <= dilationR * dilationR + 1) {
              mask[ny * width + nx] = 1;
            }
          }
        }
      }
    }
  }

  minX = Math.max(0, minX - dilationR);
  maxX = Math.min(width - 1, maxX + dilationR);
  minY = Math.max(0, minY - dilationR);
  maxY = Math.min(height - 1, maxY + dilationR);

  // Step 3: Direction-Aligned Isophote Inpainting (Material-Preserving Streamlines)
  // Fixes the "blurry smudge" bug:
  // 1. Never mix colors across material borders (green silk vs brown wood).
  // 2. Transverse rays that cross borders are strictly discarded (weight = 0).
  // 3. Structural streamlines (along the wood armrest or saree folds) receive maximum fidelity.
  const numAngles = 48;
  const cosA = new Float32Array(numAngles);
  const sinA = new Float32Array(numAngles);
  for (let a = 0; a < numAngles; a++) {
    const theta = (a * Math.PI) / numAngles;
    cosA[a] = Math.cos(theta);
    sinA[a] = Math.sin(theta);
  }

  const maxRayDist = Math.max(90, Math.max(maxX - minX, maxY - minY) * 1.8);
  const filledPixels = new Uint8ClampedArray(pixels);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = y * width + x;
      if (mask[idx] === 1) {
        let bestRSum = 0, bestGSum = 0, bestBSum = 0, bestWSum = 0;
        let fallbackR = 0, fallbackG = 0, fallbackB = 0;
        let minBoundaryDist = Infinity;

        for (let a = 0; a < numAngles; a++) {
          const dx = cosA[a];
          const dy = sinA[a];

          // Forward ray along (dx, dy)
          let d1 = 1, hit1 = false, h1X = 0, h1Y = 0;
          while (d1 <= maxRayDist) {
            const rx = Math.round(x + dx * d1);
            const ry = Math.round(y + dy * d1);
            if (rx < 0 || rx >= width || ry < 0 || ry >= height) break;
            if (mask[ry * width + rx] === 0) {
              hit1 = true;
              h1X = rx;
              h1Y = ry;
              break;
            }
            d1++;
          }

          // Backward ray along (-dx, -dy)
          let d2 = 1, hit2 = false, h2X = 0, h2Y = 0;
          while (d2 <= maxRayDist) {
            const rx = Math.round(x - dx * d2);
            const ry = Math.round(y - dy * d2);
            if (rx < 0 || rx >= width || ry < 0 || ry >= height) break;
            if (mask[ry * width + rx] === 0) {
              hit2 = true;
              h2X = rx;
              h2Y = ry;
              break;
            }
            d2++;
          }

          // Track closest single boundary pixel for fallback
          if (hit1 && d1 < minBoundaryDist) {
            minBoundaryDist = d1;
            const p1 = (h1Y * width + h1X) * 4;
            fallbackR = pixels[p1];
            fallbackG = pixels[p1 + 1];
            fallbackB = pixels[p1 + 2];
          }
          if (hit2 && d2 < minBoundaryDist) {
            minBoundaryDist = d2;
            const p2 = (h2Y * width + h2X) * 4;
            fallbackR = pixels[p2];
            fallbackG = pixels[p2 + 1];
            fallbackB = pixels[p2 + 2];
          }

          if (hit1 && hit2) {
            const p1 = (h1Y * width + h1X) * 4;
            const p2 = (h2Y * width + h2X) * 4;

            const r1 = pixels[p1], g1 = pixels[p1 + 1], b1 = pixels[p1 + 2];
            const r2 = pixels[p2], g2 = pixels[p2 + 1], b2 = pixels[p2 + 2];

            const colorDiffSq = (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;

            // STRICT MATERIAL CONSISTENCY:
            // If color difference between opposite endpoints is large (>35 per channel),
            // this ray CROSSES a material boundary (e.g. green saree to brown wood).
            // It MUST NOT contribute ANY weight! Zero cross-material blending!
            if (colorDiffSq > 2400) continue; // ~28 color distance cutoff

            const totalDist = d1 + d2;
            // Photometric similarity: higher if endpoints have identical tone / highlight
            const simWeight = Math.exp(-colorDiffSq / (2 * 18 * 18));
            // Gentle distance falloff: doesn't penalize long streamlines along the wood railing
            const distWeight = 1.0 / (1.0 + 0.08 * totalDist);
            const w = simWeight * distWeight;

            // Smooth linear interpolation along the valid continuous streamline
            const rLine = (d2 * r1 + d1 * r2) / totalDist;
            const gLine = (d2 * g1 + d1 * g2) / totalDist;
            const bLine = (d2 * b1 + d1 * b2) / totalDist;

            bestRSum += rLine * w;
            bestGSum += gLine * w;
            bestBSum += bLine * w;
            bestWSum += w;
          }
        }

        const pT = idx * 4;
        if (bestWSum > 0.001) {
          filledPixels[pT] = Math.round(bestRSum / bestWSum);
          filledPixels[pT + 1] = Math.round(bestGSum / bestWSum);
          filledPixels[pT + 2] = Math.round(bestBSum / bestWSum);
        } else {
          // If no matching diametric streamline crossed this pixel (rare, e.g. acute corner),
          // copy the closest valid boundary pixel to prevent blur or color bleed
          filledPixels[pT] = fallbackR;
          filledPixels[pT + 1] = fallbackG;
          filledPixels[pT + 2] = fallbackB;
        }
      }
    }
  }

  // Step 4: Subtle Camera Noise Matching (Preserves photographic authenticity without blurring edges)
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = y * width + x;
      if (mask[idx] === 1) {
        const pT = idx * 4;
        const noise = (((x * 12.9898 + y * 78.233) % 1) - 0.5) * 3;
        filledPixels[pT] = Math.max(0, Math.min(255, Math.round(filledPixels[pT] + noise)));
        filledPixels[pT + 1] = Math.max(0, Math.min(255, Math.round(filledPixels[pT + 1] + noise)));
        filledPixels[pT + 2] = Math.max(0, Math.min(255, Math.round(filledPixels[pT + 2] + noise)));
      }
    }
  }

  // Step 5: Bilateral Micro-Seam Dissolve (Seamless transition without blurring sharp material boundaries)
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const idx = y * width + x;
      if (mask[idx] === 1) {
        const bordersClean =
          (x > 0 && mask[idx - 1] === 0) ||
          (x < width - 1 && mask[idx + 1] === 0) ||
          (y > 0 && mask[idx - width] === 0) ||
          (y < height - 1 && mask[idx + width] === 0);

        if (bordersClean) {
          const pT = idx * 4;
          const currR = filledPixels[pT];
          const currG = filledPixels[pT + 1];
          const currB = filledPixels[pT + 2];

          let rN = 0, gN = 0, bN = 0, count = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const ny = y + dy, nx = x + dx;
              if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                const nIdx = ny * width + nx;
                if (mask[nIdx] === 0) {
                  const nR = pixels[nIdx * 4];
                  const nG = pixels[nIdx * 4 + 1];
                  const nB = pixels[nIdx * 4 + 2];
                  // Only blend with neighbors of matching material (don't blur wood into silk)
                  const diffSq = (currR - nR) ** 2 + (currG - nG) ** 2 + (currB - nB) ** 2;
                  if (diffSq < 1800) {
                    rN += nR;
                    gN += nG;
                    bN += nB;
                    count++;
                  }
                }
              }
            }
          }
          if (count > 0) {
            filledPixels[pT] = Math.round(currR * 0.5 + (rN / count) * 0.5);
            filledPixels[pT + 1] = Math.round(currG * 0.5 + (gN / count) * 0.5);
            filledPixels[pT + 2] = Math.round(currB * 0.5 + (bN / count) * 0.5);
          }
        }
      }
    }
  }

  resCtx.putImageData(new ImageData(filledPixels, width, height), 0, 0);
  return resultCanvas;
}

// Intelligent Background Cutout with Enclosed Loop & Hole Detection
export function removeBackgroundCanvas(
  sourceCanvas: HTMLCanvasElement,
  tolerance = 35
): HTMLCanvasElement {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const total = width * height;

  const result = document.createElement("canvas");
  result.width = width;
  result.height = height;
  const ctx = result.getContext("2d")!;
  ctx.drawImage(sourceCanvas, 0, 0);

  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  // 1. Sample 4 outer corners to identify background palette
  const patch = Math.min(10, Math.max(2, Math.floor(Math.min(width, height) / 15)));
  const corners = [
    { x0: 0, y0: 0 },
    { x0: width - patch, y0: 0 },
    { x0: 0, y0: height - patch },
    { x0: width - patch, y0: height - patch },
  ];

  const cornerColors: Array<{ r: number; g: number; b: number; lum: number }> = [];
  for (const c of corners) {
    let rSum = 0, gSum = 0, bSum = 0, count = 0;
    for (let dy = 0; dy < patch; dy++) {
      for (let dx = 0; dx < patch; dx++) {
        const p = ((c.y0 + dy) * width + (c.x0 + dx)) * 4;
        if (d[p + 3] > 20) {
          rSum += d[p];
          gSum += d[p + 1];
          bSum += d[p + 2];
          count++;
        }
      }
    }
    if (count > 0) {
      const r = rSum / count;
      const g = gSum / count;
      const b = bSum / count;
      cornerColors.push({
        r,
        g,
        b,
        lum: 0.299 * r + 0.587 * g + 0.114 * b,
      });
    }
  }

  if (cornerColors.length === 0) {
    cornerColors.push({
      r: d[0],
      g: d[1],
      b: d[2],
      lum: 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2],
    });
  }

  let avgBgR = 0, avgBgG = 0, avgBgB = 0;
  for (const cc of cornerColors) {
    avgBgR += cc.r;
    avgBgG += cc.g;
    avgBgB += cc.b;
  }
  avgBgR /= cornerColors.length;
  avgBgG /= cornerColors.length;
  avgBgB /= cornerColors.length;
  const avgBgLum = 0.299 * avgBgR + 0.587 * avgBgG + 0.114 * avgBgB;

  // 2. Compute grayscale luminance
  const lum = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    lum[i] = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
  }

  // 3. Flood Fill from outer borders
  const mask = new Uint8Array(total); // 0 = foreground, 1 = background
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  function getMinCornerDist(r: number, g: number, b: number): number {
    let minD = 999999;
    for (let c = 0; c < cornerColors.length; c++) {
      const cc = cornerColors[c];
      const dr = r - cc.r;
      const dg = g - cc.g;
      const db = b - cc.b;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist < minD) minD = dist;
    }
    return minD;
  }

  // Sensitivity thresholds
  const colorThresh = tolerance * 2.8;
  const stepThresh = Math.max(16, tolerance * 0.9);

  function pushSeed(idx: number) {
    if (mask[idx] === 0) {
      mask[idx] = 1;
      queue[qTail++] = idx;
    }
  }

  // Seed outer perimeter borders
  for (let x = 0; x < width; x += 2) {
    pushSeed(x);
    pushSeed((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += 2) {
    pushSeed(y * width);
    pushSeed(y * width + (width - 1));
  }

  while (qHead < qTail) {
    const curr = queue[qHead++];
    const cx = curr % width;
    const cy = Math.floor(curr / width);
    const cLum = lum[curr];

    const neighbors = [
      cx > 0 ? curr - 1 : -1,
      cx < width - 1 ? curr + 1 : -1,
      cy > 0 ? curr - width : -1,
      cy < height - 1 ? curr + width : -1,
    ];

    for (let n = 0; n < 4; n++) {
      const next = neighbors[n];
      if (next === -1 || mask[next] !== 0) continue;

      const np = next * 4;
      const nLum = lum[next];

      // Stop at sharp contrast edge
      if (Math.abs(cLum - nLum) > stepThresh) {
        continue;
      }

      const nr = d[np];
      const ng = d[np + 1];
      const nb = d[np + 2];

      if (getMinCornerDist(nr, ng, nb) <= colorThresh) {
        mask[next] = 1;
        queue[qTail++] = next;
      }
    }
  }

  // 4. Enclosed Loop & Hole Background Detection
  // (Removes background trapped inside signature letters like 'A', 'k', 's', 'o', loops, handles)
  const isLightBg = avgBgLum > 130;
  const holeColorThresh = colorThresh * 1.2;

  for (let i = 0; i < total; i++) {
    if (mask[i] === 0) {
      const p = i * 4;
      const r = d[p];
      const g = d[p + 1];
      const b = d[p + 2];
      const pixelLum = lum[i];
      const dist = getMinCornerDist(r, g, b);

      if (isLightBg) {
        // Light paper / background: if pixel is light and matches background color, remove it
        if (dist <= holeColorThresh && pixelLum > avgBgLum - colorThresh * 0.9) {
          mask[i] = 1;
        }
      } else {
        // Dark / colored background
        if (dist <= colorThresh * 0.9) {
          mask[i] = 1;
        }
      }
    }
  }

  // 5. Apply transparency to background
  for (let i = 0; i < total; i++) {
    if (mask[i] === 1) {
      d[i * 4 + 3] = 0;
    }
  }

  // 6. Anti-Aliased Edge Feathering
  // Soften boundary pixels directly on the contour for clean, smooth borders
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      if (mask[idx] === 0) {
        const hasBgNeighbor =
          mask[idx - 1] === 1 ||
          mask[idx + 1] === 1 ||
          mask[idx - width] === 1 ||
          mask[idx + width] === 1;

        if (hasBgNeighbor) {
          const p = idx * 4;
          const dist = getMinCornerDist(d[p], d[p + 1], d[p + 2]);
          const edgeAlpha = Math.min(255, Math.max(90, Math.round((dist / (colorThresh * 1.5)) * 255)));
          d[p + 3] = edgeAlpha;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return result;
}

export type ShaderEffectId =
  | "retro"
  | "cyberpunk"
  | "glitch"
  | "vignette"
  | "blackwhite"
  | "warm";

// Creative Filters & Effects
export function applyShaderEffect(
  canvas: HTMLCanvasElement,
  effect: ShaderEffectId,
  intensity = 100
) {
  const factor = Math.max(0, Math.min(200, intensity)) / 100;
  if (factor === 0) return;

  const ctx = canvas.getContext("2d")!;
  const width = canvas.width;
  const height = canvas.height;
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;

  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

  if (effect === "glitch") {
    const shiftPx = Math.round(10 * factor);
    if (shiftPx > 0) {
      const src = new Uint8ClampedArray(d);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const dstIdx = (y * width + x) * 4;
          const rx = Math.min(width - 1, x + shiftPx);
          const bx = Math.max(0, x - shiftPx);
          d[dstIdx] = src[(y * width + rx) * 4];
          d[dstIdx + 2] = src[(y * width + bx) * 4 + 2];
        }
      }
      ctx.putImageData(imgData, 0, 0);

      // Deterministic horizontal glitch bands scaled smoothly by intensity
      const bands = [
        { yRatio: 0.26, hRatio: 0.06, offset: Math.round(16 * factor) },
        { yRatio: 0.62, hRatio: 0.05, offset: -Math.round(12 * factor) },
      ];
      for (const band of bands) {
        const sliceH = Math.max(1, Math.floor(height * band.hRatio));
        const sliceY = Math.max(0, Math.min(height - sliceH, Math.floor(height * band.yRatio)));
        const slice = ctx.getImageData(0, sliceY, width, sliceH);
        ctx.putImageData(slice, band.offset, sliceY);
      }
    }
    return;
  }

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];

    if (effect === "blackwhite") {
      const avg = 0.299 * r + 0.587 * g + 0.114 * b;
      const bwBlend = Math.min(1, factor);
      const contrastBoost = factor > 1 ? 1 + (factor - 1) * 0.55 : 1;
      const boostedAvg = clampByte((avg - 128) * contrastBoost + 128);
      d[i] = clampByte(r + (boostedAvg - r) * bwBlend);
      d[i + 1] = clampByte(g + (boostedAvg - g) * bwBlend);
      d[i + 2] = clampByte(b + (boostedAvg - b) * bwBlend);
    } else if (effect === "retro") {
      const tr = r * 1.2 + 20;
      const tg = g * 1.0 + 10;
      const tb = b * 0.8 - 10;
      d[i] = clampByte(r + (tr - r) * factor);
      d[i + 1] = clampByte(g + (tg - g) * factor);
      d[i + 2] = clampByte(b + (tb - b) * factor);
    } else if (effect === "cyberpunk") {
      const tr = r * 1.3;
      const tg = g * 0.7;
      const tb = b * 1.4 + 20;
      d[i] = clampByte(r + (tr - r) * factor);
      d[i + 1] = clampByte(g + (tg - g) * factor);
      d[i + 2] = clampByte(b + (tb - b) * factor);
    } else if (effect === "warm") {
      const tr = r * 1.15;
      const tg = g * 1.05;
      const tb = b * 0.85;
      d[i] = clampByte(r + (tr - r) * factor);
      d[i + 1] = clampByte(g + (tg - g) * factor);
      d[i + 2] = clampByte(b + (tb - b) * factor);
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (effect === "vignette") {
    const innerRadius = width * Math.max(0.14, 0.3 / Math.max(1, factor * 0.85));
    const gradient = ctx.createRadialGradient(
      width / 2,
      height / 2,
      innerRadius,
      width / 2,
      height / 2,
      width * 0.7
    );
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(1, `rgba(0,0,0,${Math.min(0.95, 0.65 * factor)})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }
}

export interface PortraitRetouchOptions {
  smoothing: number;
  blemishReduction: number;
  eyeBrightness: number;
  teethBrightening: number;
  warmth: number;
}

function fastSeparableBoxBlurRGB(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
): Uint8ClampedArray {
  const len = width * height;
  const temp = new Float32Array(len * 3);
  const out = new Uint8ClampedArray(len * 3);
  const windowSize = radius * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    const rowStart = y * width;

    for (let k = -radius; k <= radius; k++) {
      const cx = Math.max(0, Math.min(width - 1, k));
      const idx = (rowStart + cx) * 4;
      sumR += src[idx];
      sumG += src[idx + 1];
      sumB += src[idx + 2];
    }

    for (let x = 0; x < width; x++) {
      const tIdx = (rowStart + x) * 3;
      temp[tIdx] = sumR / windowSize;
      temp[tIdx + 1] = sumG / windowSize;
      temp[tIdx + 2] = sumB / windowSize;

      const remX = Math.max(0, x - radius);
      const addX = Math.min(width - 1, x + radius + 1);
      const remIdx = (rowStart + remX) * 4;
      const addIdx = (rowStart + addX) * 4;
      sumR += src[addIdx] - src[remIdx];
      sumG += src[addIdx + 1] - src[remIdx + 1];
      sumB += src[addIdx + 2] - src[remIdx + 2];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;

    for (let k = -radius; k <= radius; k++) {
      const cy = Math.max(0, Math.min(height - 1, k));
      const tIdx = (cy * width + x) * 3;
      sumR += temp[tIdx];
      sumG += temp[tIdx + 1];
      sumB += temp[tIdx + 2];
    }

    for (let y = 0; y < height; y++) {
      const oIdx = (y * width + x) * 3;
      out[oIdx] = Math.round(sumR / windowSize);
      out[oIdx + 1] = Math.round(sumG / windowSize);
      out[oIdx + 2] = Math.round(sumB / windowSize);

      const remY = Math.max(0, y - radius);
      const addY = Math.min(height - 1, y + radius + 1);
      const remIdx = (remY * width + x) * 3;
      const addIdx = (addY * width + x) * 3;
      sumR += temp[addIdx] - temp[remIdx];
      sumG += temp[addIdx + 1] - temp[remIdx + 1];
      sumB += temp[addIdx + 2] - temp[remIdx + 2];
    }
  }

  return out;
}

/**
 * Applies visible, pixel-level portrait retouch adjustments (edge-preserving skin
 * smoothing, local blemish/redness healing, crisp eye clarity, teeth whitening,
 * and golden warmth glow) onto a copy of `sourceData`.
 */
export function applyPortraitRetouch(
  sourceData: ImageData,
  options: PortraitRetouchOptions
): ImageData {
  const { width, height, data: src } = sourceData;
  const out = new ImageData(new Uint8ClampedArray(src), width, height);
  const dst = out.data;

  const smoothF = Math.max(0, Math.min(100, options.smoothing)) / 100;
  const blemishF = Math.max(0, Math.min(100, options.blemishReduction)) / 100;
  const eyeF = Math.max(0, Math.min(100, options.eyeBrightness)) / 100;
  const teethF = Math.max(0, Math.min(100, options.teethBrightening)) / 100;
  const warmF = Math.max(0, Math.min(100, options.warmth)) / 100;

  if (smoothF === 0 && blemishF === 0 && eyeF === 0 && teethF === 0 && warmF === 0) {
    return out;
  }

  const blurRadius = Math.max(3, Math.min(10, Math.round(Math.min(width, height) * 0.008)));
  const blurred = fastSeparableBoxBlurRGB(src, width, height, blurRadius);

  const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

  for (let i = 0, p = 0; i < src.length; i += 4, p += 3) {
    let r = src[i];
    let g = src[i + 1];
    let b = src[i + 2];

    const br = blurred[p];
    const bg = blurred[p + 1];
    const bb = blurred[p + 2];

    // Skin-likelihood weighting (favors warm human skin hues without ruining background)
    const isSkinLike = r > 55 && r > g && g > b * 0.85 && r - Math.min(g, b) > 10;
    const skinWeight = isSkinLike ? 1.0 : 0.42;

    const edgeDiff = (Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb)) / 3;
    const edgePreserve = Math.max(0, 1 - edgeDiff / 36);

    // 1. Skin Smoothing: edge-preserving frequency separation toward soft blur
    if (smoothF > 0) {
      const mix = Math.min(0.88, smoothF * 0.88 * edgePreserve * skinWeight);
      r = r + (br - r) * mix;
      g = g + (bg - g) * mix;
      b = b + (bb - b) * mix;
    }

    // 2. Blemish Reduction: heal local dark spots & redness spikes toward neighborhood
    if (blemishF > 0) {
      const pixLum = 0.299 * r + 0.587 * g + 0.114 * b;
      const blurLum = 0.299 * br + 0.587 * bg + 0.114 * bb;
      const darkSpot = Math.max(0, (blurLum - pixLum) / 22);
      const rednessSpike = Math.max(0, ((r - g) - (br - bg)) / 18);
      const spotMask = Math.min(1, darkSpot * 0.85 + rednessSpike * 0.75 + 0.28 * edgePreserve);
      const healMix = Math.min(0.9, blemishF * spotMask * (isSkinLike ? 1.0 : 0.55));
      r = r + (br - r) * healMix;
      g = g + (bg - g) * healMix;
      b = b + (bb - b) * healMix;
      // Gentle tone evenness lift on darker spots
      if (darkSpot > 0.1) {
        const lift = blemishF * 10 * Math.min(1, darkSpot);
        r += lift;
        g += lift;
        b += lift;
      }
    }

    // 3. Brighten Eyes: crisp micro-detail pop + catchlight/sclera lift
    if (eyeF > 0) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const detailStrength = eyeF * 0.55;
      r += (r - br) * detailStrength;
      g += (g - bg) * detailStrength;
      b += (b - bb) * detailStrength;
      // Clean highlight/midtone sparkle without washing out shadows
      const highlightWeight = Math.max(0, Math.min(1, (lum - 45) / 160));
      const pop = eyeF * 20 * highlightWeight;
      r += pop;
      g += pop;
      b += pop * 1.05;
    }

    // 4. Smile & Teeth Whitening: neutralize yellow warmth on bright whites and boost luminance
    if (teethF > 0) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const rgAvg = (r + g) * 0.5;
      const warmthExcess = Math.max(0, rgAvg - b);
      const brightNeutralMask =
        Math.max(0, Math.min(1, (lum - 105) / 95)) *
        Math.max(0.2, 1 - Math.abs(r - g) / 70);
      if (brightNeutralMask > 0) {
        const blueLift = Math.min(36, warmthExcess * 0.75) * teethF * brightNeutralMask;
        const whiteBoost = 24 * teethF * brightNeutralMask;
        r += whiteBoost * 0.75;
        g += whiteBoost * 0.85;
        b += whiteBoost + blueLift;
      }
    }

    // 5. Warm Tone Glow: golden-peach studio warmth + midtone radiance
    if (warmF > 0) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const midtoneMask = Math.sin(Math.min(1, Math.max(0, lum / 255)) * Math.PI);
      const glow = 0.45 + 0.55 * midtoneMask;
      r += 24 * warmF * glow;
      g += 10 * warmF * glow;
      b -= 15 * warmF * glow;
    }

    dst[i] = clampByte(r);
    dst[i + 1] = clampByte(g);
    dst[i + 2] = clampByte(b);
    dst[i + 3] = src[i + 3];
  }

  return out;
}

