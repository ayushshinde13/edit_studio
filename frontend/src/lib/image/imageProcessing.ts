// Image manipulation utilities: Resize, Inpaint Watermark, Effects, Background Cutout, and Collage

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
}

export interface CompressResult {
  blob: Blob;
  width: number;
  height: number;
  usedQuality: number;
  scaleApplied: number;
  format: "image/jpeg" | "image/webp" | "image/png";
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

function quantizeCanvasColors(canvas: HTMLCanvasElement, levels: number): HTMLCanvasElement {
  if (levels >= 256) return canvas;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  const step = Math.max(1, Math.round(255 / Math.max(2, levels - 1)));
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.min(255, Math.round(data[i] / step) * step);
    data[i + 1] = Math.min(255, Math.round(data[i + 1] / step) * step);
    data[i + 2] = Math.min(255, Math.round(data[i + 2] / step) * step);
  }
  ctx.putImageData(imgData, 0, 0);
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

  if (options.mode === "quality" || !options.targetSizeKB || options.targetSizeKB <= 0) {
    const canvas = drawForCompression(
      imgSource,
      baseW,
      baseH,
      options.format,
      options.fillBackground
    );
    if (options.format === "image/png" && requestedQuality < 0.96) {
      // Map 0.1..0.95 quality -> 8..160 color levels per channel to shrink PNG meaningfully
      const levels = Math.max(8, Math.round(8 + requestedQuality * 150));
      quantizeCanvasColors(canvas, levels);
    }
    const blob = await encodeCanvasBlob(canvas, options.format, requestedQuality);
    return {
      blob,
      width: baseW,
      height: baseH,
      usedQuality: requestedQuality,
      scaleApplied: baseScale,
      format: options.format,
    };
  }

  const targetBytes = options.targetSizeKB * 1024;
  const scaleFactors = [1, 0.85, 0.72, 0.58, 0.45, 0.34, 0.24];

  let smallestOverall: CompressResult | null = null;

  for (const factor of scaleFactors) {
    const w = Math.max(16, Math.round(baseW * factor));
    const h = Math.max(16, Math.round(baseH * factor));
    const totalScale = baseScale * factor;

    if (options.format === "image/png") {
      for (const levels of [256, 96, 48, 24, 12]) {
        const c = drawForCompression(imgSource, w, h, "image/png");
        if (levels < 256) quantizeCanvasColors(c, levels);
        const blob = await encodeCanvasBlob(c, "image/png");
        const candidate: CompressResult = {
          blob,
          width: w,
          height: h,
          usedQuality: levels / 256,
          scaleApplied: totalScale,
          format: "image/png",
        };
        if (!smallestOverall || blob.size < smallestOverall.blob.size) {
          smallestOverall = candidate;
        }
        if (blob.size <= targetBytes) {
          return candidate;
        }
      }
      continue;
    }

    const canvas = drawForCompression(
      imgSource,
      w,
      h,
      options.format,
      options.fillBackground
    );

    // Quick upper check at high quality
    const highBlob = await encodeCanvasBlob(canvas, options.format, 0.94);
    if (highBlob.size <= targetBytes) {
      return {
        blob: highBlob,
        width: w,
        height: h,
        usedQuality: 0.94,
        scaleApplied: totalScale,
        format: options.format,
      };
    }

    // Binary search for highest quality that stays <= targetBytes
    let minQ = 0.08;
    let maxQ = 0.94;
    let bestUnder: { blob: Blob; q: number } | null = null;

    for (let iter = 0; iter < 8; iter++) {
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
      if (b.size <= targetBytes) {
        bestUnder = { blob: b, q: midQ };
        minQ = midQ;
      } else {
        maxQ = midQ;
      }
    }

    if (bestUnder) {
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

