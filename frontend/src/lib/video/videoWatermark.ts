// Video Watermark & Object Remover Engine: Client-Side Real-Time Frame Processing
// Supports circular/elliptical & rectangular masks with sharp texture cloning and zero-blur ring texture synthesis.

export interface WatermarkBox {
  id: string;
  name: string;
  x: number; // percentage (0 to 100%)
  y: number; // percentage (0 to 100%)
  width: number; // percentage (2 to 60%)
  height: number; // percentage (2 to 60%)
  shape?: "circle" | "rect";
  mode: "clone" | "inpaint" | "blur" | "mosaic";
  cloneDirection?: "auto" | "above" | "below" | "left" | "right";
  feather: number; // border blend in pixels (1 to 16)
  blurIntensity: number; // in pixels (4 to 28)
  mosaicSize: number; // pixel size (6 to 24)
  enabled: boolean;
}

export const WATERMARK_PRESETS: { name: string; boxes: Omit<WatermarkBox, "id">[] }[] = [
  {
    name: "TikTok / Reels (Dual Corner)",
    boxes: [
      {
        name: "Top-Left Logo",
        x: 3,
        y: 4,
        width: 22,
        height: 10,
        shape: "circle",
        mode: "clone",
        cloneDirection: "auto",
        feather: 3,
        blurIntensity: 14,
        mosaicSize: 10,
        enabled: true,
      },
      {
        name: "Bottom-Right Logo",
        x: 74,
        y: 84,
        width: 23,
        height: 11,
        shape: "circle",
        mode: "clone",
        cloneDirection: "auto",
        feather: 3,
        blurIntensity: 14,
        mosaicSize: 10,
        enabled: true,
      },
    ],
  },
  {
    name: "Top-Right Corner (CapCut / Kinemaster)",
    boxes: [
      {
        name: "Top-Right Watermark",
        x: 72,
        y: 3,
        width: 25,
        height: 11,
        shape: "circle",
        mode: "clone",
        cloneDirection: "auto",
        feather: 3,
        blurIntensity: 16,
        mosaicSize: 12,
        enabled: true,
      },
    ],
  },
  {
    name: "Bottom-Right Corner (Logo / Channel)",
    boxes: [
      {
        name: "Bottom-Right Watermark",
        x: 72,
        y: 83,
        width: 25,
        height: 12,
        shape: "circle",
        mode: "clone",
        cloneDirection: "auto",
        feather: 3,
        blurIntensity: 16,
        mosaicSize: 12,
        enabled: true,
      },
    ],
  },
  {
    name: "Bottom-Left Corner (Timestamp / Date)",
    boxes: [
      {
        name: "Bottom-Left Timestamp",
        x: 3,
        y: 85,
        width: 26,
        height: 10,
        shape: "circle",
        mode: "clone",
        cloneDirection: "auto",
        feather: 3,
        blurIntensity: 14,
        mosaicSize: 10,
        enabled: true,
      },
    ],
  },
  {
    name: "Center Watermark (Proof / Demo Stamp)",
    boxes: [
      {
        name: "Center Stamp",
        x: 30,
        y: 42,
        width: 40,
        height: 16,
        shape: "circle",
        mode: "clone",
        cloneDirection: "auto",
        feather: 3,
        blurIntensity: 18,
        mosaicSize: 12,
        enabled: true,
      },
    ],
  },
];

/**
 * Computes normalized ellipse inclusion & boundary distance for a local coordinate `(lx, ly)`
 * within a `[0..bw, 0..bh]` bounding box. Returns `-1` when outside the mask.
 */
function getMaskEdgeDistance(
  lx: number,
  ly: number,
  bw: number,
  bh: number,
  isCircle: boolean
): number {
  if (!isCircle) {
    return Math.min(lx, bw - 1 - lx, ly, bh - 1 - ly);
  }
  const rx = Math.max(1, bw * 0.5);
  const ry = Math.max(1, bh * 0.5);
  const nx = (lx + 0.5 - rx) / rx;
  const ny = (ly + 0.5 - ry) / ry;
  const r = Math.hypot(nx, ny);
  if (r > 1.0) return -1;
  return (1.0 - r) * Math.min(rx, ry);
}

/**
 * Apply real-time watermark removal to a video frame on a 2D canvas context.
 */
export function applyWatermarkRemovalToFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  boxes: WatermarkBox[]
): void {
  for (const box of boxes) {
    if (!box.enabled) continue;

    const bx = Math.max(0, Math.round((box.x / 100) * width));
    const by = Math.max(0, Math.round((box.y / 100) * height));
    const bw = Math.min(width - bx, Math.round((box.width / 100) * width));
    const bh = Math.min(height - by, Math.round((box.height / 100) * height));
    const isCircle = box.shape !== "rect";

    if (bw <= 2 || bh <= 2) continue;

    switch (box.mode) {
      case "clone": {
        applyAdjacentPatchClone(
          ctx,
          bx,
          by,
          bw,
          bh,
          width,
          height,
          box.cloneDirection || "auto",
          box.feather,
          isCircle
        );
        break;
      }

      case "inpaint": {
        applySharpTextureInpaint(ctx, bx, by, bw, bh, width, height, box.feather, isCircle);
        break;
      }

      case "blur": {
        applySoftCamouflage(ctx, bx, by, bw, bh, box.blurIntensity, isCircle);
        break;
      }

      case "mosaic": {
        applyMosaicCensor(ctx, bx, by, bw, bh, box.mosaicSize, isCircle);
        break;
      }
    }
  }
}

/**
 * Zero-Blur 4x4 Onion-Peel Texture Synthesis Inpainting:
 * Builds interior pixels from outermost ring inward using real crisp 4x4 clean texture patches
 * sampled from the surrounding background ring — ZERO linear interpolation, ZERO radial smear,
 * ZERO flat color wash. Keeps native pixel sharpness and sensor grain intact.
 */
function applySharpTextureInpaint(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  canvasW: number,
  canvasH: number,
  feather: number,
  isCircle: boolean
) {
  const TILE = 4;
  const ringDepth = Math.min(28, Math.max(12, Math.round(Math.min(bw, bh) * 0.25)));
  const sx = Math.max(0, bx - ringDepth);
  const sy = Math.max(0, by - ringDepth);
  const sw = Math.min(canvasW - sx, bw + ringDepth * 2);
  const sh = Math.min(canvasH - sy, bh + ringDepth * 2);

  const imgData = ctx.getImageData(sx, sy, sw, sh);
  const data = imgData.data;
  const orig = new Uint8ClampedArray(data);

  const localBx = bx - sx;
  const localBy = by - sy;

  // Track which pixels inside [0..sw, 0..sh] are already known/clean (1) vs masked (0)
  const known = new Uint8Array(sw * sh);
  known.fill(1);
  for (let ly = 0; ly < bh; ly++) {
    for (let lx = 0; lx < bw; lx++) {
      if (getMaskEdgeDistance(lx, ly, bw, bh, isCircle) >= 0) {
        known[(localBy + ly) * sw + (localBx + lx)] = 0;
      }
    }
  }

  // Collect clean candidate 4x4 texture anchors strictly from the outer background ring
  const candidates: { x: number; y: number; r: number; g: number; b: number }[] = [];
  const step = Math.max(3, Math.floor(ringDepth / 4));
  for (let py = 1; py <= sh - TILE - 1; py += step) {
    for (let px = 1; px <= sw - TILE - 1; px += step) {
      let clean = true;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      for (let ty = 0; ty < TILE && clean; ty++) {
        for (let tx = 0; tx < TILE; tx++) {
          const pIdx = (py + ty) * sw + (px + tx);
          if (known[pIdx] === 0) {
            clean = false;
            break;
          }
          const dIdx = pIdx * 4;
          sumR += orig[dIdx];
          sumG += orig[dIdx + 1];
          sumB += orig[dIdx + 2];
        }
      }
      if (clean) {
        const count = TILE * TILE;
        candidates.push({
          x: px,
          y: py,
          r: sumR / count,
          g: sumG / count,
          b: sumB / count,
        });
      }
    }
  }

  // Fallback anchor if region touches edge
  if (candidates.length === 0) {
    candidates.push({ x: 0, y: 0, r: orig[0], g: orig[1], b: orig[2] });
  }

  // Order all masked 4x4 blocks inside [bx..bx+bw, by..by+bh] from outer rim inward (onion-peel)
  const tiles: { lx: number; ly: number; edgeDist: number }[] = [];
  for (let ly = 0; ly < bh; ly += TILE) {
    for (let lx = 0; lx < bw; lx += TILE) {
      const cx = Math.min(bw - 1, lx + (TILE >> 1));
      const cy = Math.min(bh - 1, ly + (TILE >> 1));
      let dist = getMaskEdgeDistance(cx, cy, bw, bh, isCircle);
      if (dist < 0) {
        let touches = false;
        for (let ty = 0; ty < TILE && !touches; ty++) {
          for (let tx = 0; tx < TILE; tx++) {
            if (lx + tx < bw && ly + ty < bh && getMaskEdgeDistance(lx + tx, ly + ty, bw, bh, isCircle) >= 0) {
              touches = true;
              break;
            }
          }
        }
        if (!touches) continue;
        dist = 0;
      }
      tiles.push({ lx, ly, edgeDist: dist });
    }
  }
  tiles.sort((a, b) => a.edgeDist - b.edgeDist);

  // Fill tiles from rim inward by copying closest matching real crisp 4x4 texture block + gentle luma alignment
  for (const tile of tiles) {
    const pxBase = localBx + tile.lx;
    const pyBase = localBy + tile.ly;

    let nbR = 0;
    let nbG = 0;
    let nbB = 0;
    let nbCount = 0;
    const yMin = Math.max(0, pyBase - 2);
    const yMax = Math.min(sh - 1, pyBase + TILE + 1);
    const xMin = Math.max(0, pxBase - 2);
    const xMax = Math.min(sw - 1, pxBase + TILE + 1);

    for (let ny = yMin; ny <= yMax; ny++) {
      for (let nx = xMin; nx <= xMax; nx++) {
        const kIdx = ny * sw + nx;
        if (known[kIdx] === 1) {
          const dIdx = kIdx * 4;
          nbR += data[dIdx];
          nbG += data[dIdx + 1];
          nbB += data[dIdx + 2];
          nbCount++;
        }
      }
    }

    const avgNbR = nbCount > 0 ? nbR / nbCount : 128;
    const avgNbG = nbCount > 0 ? nbG / nbCount : 128;
    const avgNbB = nbCount > 0 ? nbB / nbCount : 128;

    let bestCand = candidates[0];
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const colorDiff =
        (c.r - avgNbR) * (c.r - avgNbR) +
        (c.g - avgNbG) * (c.g - avgNbG) +
        (c.b - avgNbB) * (c.b - avgNbB);
      const spatialDist =
        ((c.x - pxBase) * (c.x - pxBase) + (c.y - pyBase) * (c.y - pyBase)) * 0.08;
      const score = colorDiff + spatialDist;
      if (score < bestScore) {
        bestScore = score;
        bestCand = c;
      }
    }

    const adjR = Math.max(-16, Math.min(16, (avgNbR - bestCand.r) * 0.45));
    const adjG = Math.max(-16, Math.min(16, (avgNbG - bestCand.g) * 0.45));
    const adjB = Math.max(-16, Math.min(16, (avgNbB - bestCand.b) * 0.45));

    for (let ty = 0; ty < TILE; ty++) {
      const ly = tile.ly + ty;
      if (ly >= bh) continue;
      for (let tx = 0; tx < TILE; tx++) {
        const lx = tile.lx + tx;
        if (lx >= bw) continue;
        const edgeDist = getMaskEdgeDistance(lx, ly, bw, bh, isCircle);
        if (edgeDist < 0) continue;

        const px = localBx + lx;
        const py = localBy + ly;
        const pIdx = py * sw + px;
        const sIdx = ((bestCand.y + ty) * sw + (bestCand.x + tx)) * 4;
        const dIdx = pIdx * 4;

        const texR = Math.max(0, Math.min(255, orig[sIdx] + adjR));
        const texG = Math.max(0, Math.min(255, orig[sIdx + 1] + adjG));
        const texB = Math.max(0, Math.min(255, orig[sIdx + 2] + adjB));

        const rimBlend = Math.min(1.5, Math.max(0.5, feather * 0.4));
        if (edgeDist < rimBlend && nbCount > 0) {
          const alpha = edgeDist / rimBlend;
          data[dIdx] = Math.round(avgNbR * (1 - alpha) + texR * alpha);
          data[dIdx + 1] = Math.round(avgNbG * (1 - alpha) + texG * alpha);
          data[dIdx + 2] = Math.round(avgNbB * (1 - alpha) + texB * alpha);
        } else {
          data[dIdx] = Math.round(texR);
          data[dIdx + 1] = Math.round(texG);
          data[dIdx + 2] = Math.round(texB);
        }
        known[pIdx] = 1;
      }
    }
  }

  ctx.putImageData(imgData, sx, sy);
}

/**
 * Soft Camouflage: Clips to watermark circle/rectangle and applies Gaussian blur.
 */
function applySoftCamouflage(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  blurIntensity: number,
  isCircle: boolean
) {
  ctx.save();
  ctx.beginPath();
  if (isCircle) {
    ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2);
  } else {
    ctx.rect(bx, by, bw, bh);
  }
  ctx.clip();

  ctx.filter = `blur(${Math.max(4, blurIntensity)}px)`;
  ctx.drawImage(
    ctx.canvas,
    Math.max(0, bx - 6),
    Math.max(0, by - 6),
    bw + 12,
    bh + 12,
    Math.max(0, bx - 6),
    Math.max(0, by - 6),
    bw + 12,
    bh + 12
  );
  ctx.restore();
}

/**
 * Seamless Color-Healed Video Patch Clone (Zero Blur):
 * Samples candidate clean patches around the object/watermark, scores background color continuity,
 * transfers local brightness/color cleanly, and composites strictly inside the circle/ellipse mask.
 */
function applyAdjacentPatchClone(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  canvasW: number,
  canvasH: number,
  direction: "auto" | "above" | "below" | "left" | "right" = "auto",
  feather: number = 3,
  isCircle: boolean = true
) {
  const gap = 4;

  const candidates: { dir: "above" | "below" | "left" | "right"; x: number; y: number; valid: boolean }[] = [
    { dir: "above", x: bx, y: by - bh - gap, valid: by - bh - gap >= 0 },
    { dir: "below", x: bx, y: by + bh + gap, valid: by + bh + gap + bh <= canvasH },
    { dir: "left", x: bx - bw - gap, y: by, valid: bx - bw - gap >= 0 },
    { dir: "right", x: bx + bw + gap, y: by, valid: bx + bw + gap + bw <= canvasW },
  ];

  let chosen = direction !== "auto" ? candidates.find((c) => c.dir === direction && c.valid) : null;

  const pad = 4;
  const areaSx = Math.max(0, bx - pad);
  const areaSy = Math.max(0, by - pad);
  const areaSw = Math.min(canvasW - areaSx, bw + pad * 2);
  const areaSh = Math.min(canvasH - areaSy, bh + pad * 2);

  const destImgData = ctx.getImageData(areaSx, areaSy, areaSw, areaSh);
  const destData = destImgData.data;

  let destR = 0, destG = 0, destB = 0, destCount = 0;
  for (let py = 0; py < areaSh; py++) {
    for (let px = 0; px < areaSw; px++) {
      const realX = areaSx + px;
      const realY = areaSy + py;
      const lx = realX - bx;
      const ly = realY - by;
      const inside =
        lx >= 0 && lx < bw && ly >= 0 && ly < bh && getMaskEdgeDistance(lx, ly, bw, bh, isCircle) >= 0;
      if (!inside) {
        const idx = (py * areaSw + px) * 4;
        destR += destData[idx];
        destG += destData[idx + 1];
        destB += destData[idx + 2];
        destCount++;
      }
    }
  }

  const avgDestR = destCount > 0 ? destR / destCount : 128;
  const avgDestG = destCount > 0 ? destG / destCount : 128;
  const avgDestB = destCount > 0 ? destB / destCount : 128;

  if (!chosen) {
    let bestScore = Infinity;
    let bestCand = candidates.find((c) => c.valid) || candidates[0];

    for (const cand of candidates) {
      if (!cand.valid) continue;
      const candData = ctx.getImageData(cand.x, cand.y, bw, bh).data;
      let cR = 0, cG = 0, cB = 0, cCount = 0;
      for (let i = 0; i < candData.length; i += 16) {
        cR += candData[i];
        cG += candData[i + 1];
        cB += candData[i + 2];
        cCount++;
      }
      const aR = cCount > 0 ? cR / cCount : 128;
      const aG = cCount > 0 ? cG / cCount : 128;
      const aB = cCount > 0 ? cB / cCount : 128;

      const diff = (avgDestR - aR) ** 2 + (avgDestG - aG) ** 2 + (avgDestB - aB) ** 2;
      if (diff < bestScore) {
        bestScore = diff;
        bestCand = cand;
      }
    }
    chosen = bestCand;
  }

  const srcX = Math.max(0, Math.min(canvasW - bw, chosen.x));
  const srcY = Math.max(0, Math.min(canvasH - bh, chosen.y));

  const srcImgData = ctx.getImageData(srcX, srcY, bw, bh);
  const srcData = srcImgData.data;

  let srcR = 0, srcG = 0, srcB = 0, srcCount = 0;
  for (let i = 0; i < srcData.length; i += 16) {
    srcR += srcData[i];
    srcG += srcData[i + 1];
    srcB += srcData[i + 2];
    srcCount++;
  }
  const avgSrcR = srcCount > 0 ? srcR / srcCount : 128;
  const avgSrcG = srcCount > 0 ? srcG / srcCount : 128;
  const avgSrcB = srcCount > 0 ? srcB / srcCount : 128;

  const shiftR = avgDestR - avgSrcR;
  const shiftG = avgDestG - avgSrcG;
  const shiftB = avgDestB - avgSrcB;

  const blendDist = Math.min(2, Math.max(1, feather * 0.5));
  const rx = Math.max(1, bw * 0.5);
  const ry = Math.max(1, bh * 0.5);

  for (let y = 0; y < bh; y++) {
    const destLocalY = by - areaSy + y;
    for (let x = 0; x < bw; x++) {
      const edgeDist = getMaskEdgeDistance(x, y, bw, bh, isCircle);
      if (edgeDist < 0) continue;

      const destLocalX = bx - areaSx + x;
      const srcIdx = (y * bw + x) * 4;
      const destIdx = (destLocalY * areaSw + destLocalX) * 4;

      const healedR = Math.max(0, Math.min(255, srcData[srcIdx] + shiftR));
      const healedG = Math.max(0, Math.min(255, srcData[srcIdx + 1] + shiftG));
      const healedB = Math.max(0, Math.min(255, srcData[srcIdx + 2] + shiftB));

      if (edgeDist < blendDist) {
        const t = edgeDist / blendDist;
        const alpha = t * t * (3 - 2 * t);

        let cleanOuterX: number;
        let cleanOuterY: number;
        if (isCircle) {
          const nx = (x + 0.5 - rx) / rx;
          const ny = (y + 0.5 - ry) / ry;
          const r = Math.max(1e-4, Math.hypot(nx, ny));
          cleanOuterX = Math.max(0, Math.min(areaSw - 1, Math.round(bx - areaSx + rx + (nx / r) * (rx + 2))));
          cleanOuterY = Math.max(0, Math.min(areaSh - 1, Math.round(by - areaSy + ry + (ny / r) * (ry + 2))));
        } else {
          cleanOuterX = x < blendDist ? Math.max(0, bx - areaSx - 1) : x >= bw - blendDist ? Math.min(areaSw - 1, bx - areaSx + bw) : destLocalX;
          cleanOuterY = y < blendDist ? Math.max(0, by - areaSy - 1) : y >= bh - blendDist ? Math.min(areaSh - 1, by - areaSy + bh) : destLocalY;
        }
        const cleanIdx = (cleanOuterY * areaSw + cleanOuterX) * 4;

        const baseR = destData[cleanIdx];
        const baseG = destData[cleanIdx + 1];
        const baseB = destData[cleanIdx + 2];

        destData[destIdx] = Math.round(baseR * (1 - alpha) + healedR * alpha);
        destData[destIdx + 1] = Math.round(baseG * (1 - alpha) + healedG * alpha);
        destData[destIdx + 2] = Math.round(baseB * (1 - alpha) + healedB * alpha);
      } else {
        destData[destIdx] = Math.round(healedR);
        destData[destIdx + 1] = Math.round(healedG);
        destData[destIdx + 2] = Math.round(healedB);
      }
    }
  }

  ctx.putImageData(destImgData, areaSx, areaSy);
}

/**
 * Crisp Mosaic Censoring: Downscales then upscales nearest-neighbor within circle or rect.
 */
function applyMosaicCensor(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  mosaicSize: number,
  isCircle: boolean
) {
  const mSize = Math.max(4, mosaicSize);
  const cols = Math.max(1, Math.round(bw / mSize));
  const rows = Math.max(1, Math.round(bh / mSize));

  const off = document.createElement("canvas");
  off.width = cols;
  off.height = rows;
  const oCtx = off.getContext("2d");
  if (!oCtx) return;

  oCtx.drawImage(ctx.canvas, bx, by, bw, bh, 0, 0, cols, rows);

  ctx.save();
  ctx.beginPath();
  if (isCircle) {
    ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2);
  } else {
    ctx.rect(bx, by, bw, bh);
  }
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, 0, 0, cols, rows, bx, by, bw, bh);
  ctx.restore();
}
