// Video Watermark & Object Remover Engine: Client-Side Real-Time Frame Processing
// 100% Zero-Blur Engine:
// - Clean BG ("clone"): Multi-offset perimeter-SSD match + 2D harmonic gradient lighting heal (preserves 100% native pixel sharpness & grain).
// - Smart Inpaint ("inpaint"): Isophote edge-guided reconstruction + real 2D high-frequency texture/grain synthesis (zero flat smudge).
// - Texture Weave ("texture"): Crisp fine-grained exemplar patch synthesis from the clean background ring.

export interface WatermarkBox {
  id: string;
  name: string;
  x: number; // percentage (0 to 100%)
  y: number; // percentage (0 to 100%)
  width: number; // percentage (2 to 60%)
  height: number; // percentage (2 to 60%)
  shape?: "circle" | "rect";
  mode: "clone" | "inpaint" | "texture" | "blur" | "mosaic";
  cloneDirection?: "auto" | "above" | "below" | "left" | "right";
  feather: number; // 0 = crisp pixel edge (0 to 6)
  blurIntensity: number; // kept only for backwards state compatibility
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
        feather: 0,
        blurIntensity: 0,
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
        feather: 0,
        blurIntensity: 0,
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
        feather: 0,
        blurIntensity: 0,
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
        feather: 0,
        blurIntensity: 0,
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
        feather: 0,
        blurIntensity: 0,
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
        feather: 0,
        blurIntensity: 0,
        mosaicSize: 12,
        enabled: true,
      },
    ],
  },
];

/**
 * Computes normalized ellipse inclusion & boundary distance in pixels for `(lx, ly)`
 * inside `[0..bw, 0..bh]`. Returns `-1` when outside the mask.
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
 * Applies zero-blur real-time watermark removal to a video frame on a 2D canvas context.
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
        applyHarmonicPatchClone(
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

      case "texture": {
        applyCrispTextureWeave(ctx, bx, by, bw, bh, width, height, isCircle);
        break;
      }

      case "mosaic": {
        applyMosaicCensor(ctx, bx, by, bw, bh, box.mosaicSize, isCircle);
        break;
      }

      case "inpaint":
      case "blur":
      default: {
        // Legacy "blur" states also route through 0%-blur edge-guided inpaint so blur never appears
        applyEdgeGuidedGrainInpaint(ctx, bx, by, bw, bh, width, height, isCircle);
        break;
      }
    }
  }
}

/**
 * Reads a clean pixel cleanly inside `[0..sw, 0..sh]`.
 */
function sampleClampedRGB(
  buf: Uint8ClampedArray,
  sw: number,
  sh: number,
  px: number,
  py: number
): [number, number, number] {
  const cx = px < 0 ? 0 : px >= sw ? sw - 1 : px;
  const cy = py < 0 ? 0 : py >= sh ? sh - 1 : py;
  const idx = (cy * sw + cx) * 4;
  return [buf[idx], buf[idx + 1], buf[idx + 2]];
}

/**
 * Mode 1 ("Clean BG"): Multi-Offset Perimeter-SSD Match + 2D Harmonic Gradient Healing.
 * - Reads ONE padded window via getImageData for zero GC churn.
 * - Evaluates up to 24 non-overlapping candidate patches around the watermark, scoring
 *   full 16-point perimeter continuity (top, bottom, left, right) rather than scalar averages.
 * - Computes a smooth 2D lighting/color offset field across the mask (9x9 bilinear IDW grid)
 *   so every interior pixel keeps 100% sharp texture & camera grain directly from srcPixel
 *   while all 4 boundary edges blend cleanly without any blurry halo.
 */
function applyHarmonicPatchClone(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  canvasW: number,
  canvasH: number,
  direction: "auto" | "above" | "below" | "left" | "right" = "auto",
  feather: number = 0,
  isCircle: boolean = true
) {
  const padGap = 3;
  const reachX = bw + Math.max(24, Math.round(bw * 0.75));
  const reachY = bh + Math.max(24, Math.round(bh * 0.75));

  const winX = Math.max(0, bx - reachX);
  const winY = Math.max(0, by - reachY);
  const winR = Math.min(canvasW, bx + bw + reachX);
  const winB = Math.min(canvasH, by + bh + reachY);
  const winW = winR - winX;
  const winH = winB - winY;
  if (winW < bw || winH < bh) return;

  const imgData = ctx.getImageData(winX, winY, winW, winH);
  const data = imgData.data;
  const orig = new Uint8ClampedArray(data);

  const localBx = bx - winX;
  const localBy = by - winY;

  // Build 16 perimeter anchors located 2px outside the mask edge
  const ANCHOR_COUNT = 16;
  const anchors: {
    lx: number;
    ly: number;
    outX: number;
    outY: number;
    destR: number;
    destG: number;
    destB: number;
  }[] = [];

  const rx = bw * 0.5;
  const ry = bh * 0.5;
  for (let k = 0; k < ANCHOR_COUNT; k++) {
    const theta = (k * Math.PI * 2) / ANCHOR_COUNT;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    let lx: number;
    let ly: number;
    let outX: number;
    let outY: number;

    if (isCircle) {
      lx = Math.max(0, Math.min(bw - 1, Math.round(rx + cosT * (rx - 1))));
      ly = Math.max(0, Math.min(bh - 1, Math.round(ry + sinT * (ry - 1))));
      outX = localBx + Math.round(rx + cosT * (rx + 2));
      outY = localBy + Math.round(ry + sinT * (ry + 2));
    } else {
      const sideX = cosT / Math.max(Math.abs(cosT), Math.abs(sinT), 1e-4);
      const sideY = sinT / Math.max(Math.abs(cosT), Math.abs(sinT), 1e-4);
      lx = Math.max(0, Math.min(bw - 1, Math.round(rx + sideX * (rx - 1))));
      ly = Math.max(0, Math.min(bh - 1, Math.round(ry + sideY * (ry - 1))));
      outX = localBx + Math.round(rx + sideX * (rx + 2));
      outY = localBy + Math.round(ry + sideY * (ry + 2));
    }

    if (outX >= 0 && outX < winW && outY >= 0 && outY < winH) {
      const [r, g, b] = sampleClampedRGB(orig, winW, winH, outX, outY);
      anchors.push({ lx, ly, outX, outY, destR: r, destG: g, destB: b });
    }
  }

  if (anchors.length === 0) {
    applyEdgeGuidedGrainInpaint(ctx, bx, by, bw, bh, canvasW, canvasH, isCircle);
    return;
  }

  // Generate non-overlapping candidate source boxes in win coords
  interface CandidateBox {
    x: number;
    y: number;
    dir: "above" | "below" | "left" | "right";
  }
  const rawCandidates: CandidateBox[] = [];
  const hShifts = [-0.6, -0.3, 0, 0.3, 0.6];
  const vDepths = [padGap, Math.max(8, Math.round(bh * 0.35))];
  for (const d of vDepths) {
    for (const hs of hShifts) {
      const cx = Math.round(localBx + hs * bw);
      rawCandidates.push({ dir: "above", x: cx, y: localBy - bh - d });
      rawCandidates.push({ dir: "below", x: cx, y: localBy + bh + d });
    }
  }
  const hDepths = [padGap, Math.max(8, Math.round(bw * 0.35))];
  for (const d of hDepths) {
    for (const vs of hShifts) {
      const cy = Math.round(localBy + vs * bh);
      rawCandidates.push({ dir: "left", x: localBx - bw - d, y: cy });
      rawCandidates.push({ dir: "right", x: localBx + bw + d, y: cy });
    }
  }

  const validCandidates = rawCandidates.filter((c) => {
    if (c.x < 0 || c.y < 0 || c.x + bw > winW || c.y + bh > winH) return false;
    // Must NOT overlap watermark box (avoid cloning watermark edges!)
    const noOverlap =
      c.x + bw <= localBx - 1 ||
      c.x >= localBx + bw + 1 ||
      c.y + bh <= localBy - 1 ||
      c.y >= localBy + bh + 1;
    if (!noOverlap) return false;
    if (direction !== "auto" && c.dir !== direction) return false;
    return true;
  });

  // Fallback if user forced a clipped direction near canvas edge
  const candidatePool =
    validCandidates.length > 0
      ? validCandidates
      : rawCandidates.filter((c) => {
          if (c.x < 0 || c.y < 0 || c.x + bw > winW || c.y + bh > winH) return false;
          return (
            c.x + bw <= localBx - 1 ||
            c.x >= localBx + bw + 1 ||
            c.y + bh <= localBy - 1 ||
            c.y >= localBy + bh + 1
          );
        });

  if (candidatePool.length === 0) {
    applyEdgeGuidedGrainInpaint(ctx, bx, by, bw, bh, canvasW, canvasH, isCircle);
    return;
  }

  // Score candidates using perimeter edge alignment + gradient consistency (low offset variance)
  let chosen = candidatePool[0];
  let bestScore = Infinity;

  for (const cand of candidatePool) {
    let ssd = 0;
    let sumDr = 0;
    let sumDg = 0;
    let sumDb = 0;
    const drs: number[] = [];
    const dgs: number[] = [];
    const dbs: number[] = [];

    for (const a of anchors) {
      const [sr, sg, sb] = sampleClampedRGB(orig, winW, winH, cand.x + a.lx, cand.y + a.ly);
      const dr = a.destR - sr;
      const dg = a.destG - sg;
      const db = a.destB - sb;
      ssd += dr * dr + dg * dg + db * db;
      sumDr += dr;
      sumDg += dg;
      sumDb += db;
      drs.push(dr);
      dgs.push(dg);
      dbs.push(db);
    }

    const n = anchors.length;
    const mDr = sumDr / n;
    const mDg = sumDg / n;
    const mDb = sumDb / n;
    let gradVariance = 0;
    for (let i = 0; i < n; i++) {
      gradVariance += (drs[i] - mDr) ** 2 + (dgs[i] - mDg) ** 2 + (dbs[i] - mDb) ** 2;
    }

    // Penalize gradient mismatches more strongly than uniform brightness shifts (which harmonic heal fixes)
    const distFromTarget = Math.hypot(cand.x - localBx, cand.y - localBy);
    const totalScore = gradVariance * 2.2 + ssd * 0.25 + distFromTarget * 1.5;
    if (totalScore < bestScore) {
      bestScore = totalScore;
      chosen = cand;
    }
  }

  // Compute clamped perimeter lighting delta per anchor for smooth 2D gradient transfer
  const anchorDeltas = anchors.map((a) => {
    const [sr, sg, sb] = sampleClampedRGB(orig, winW, winH, chosen.x + a.lx, chosen.y + a.ly);
    return {
      lx: a.lx,
      ly: a.ly,
      dr: Math.max(-56, Math.min(56, a.destR - sr)),
      dg: Math.max(-56, Math.min(56, a.destG - sg)),
      db: Math.max(-56, Math.min(56, a.destB - sb)),
    };
  });

  // Precompute IDW delta field on a fast 9x9 control grid, then bilinearly interpolate per pixel
  const GRID = 9;
  const gridDr = new Float32Array(GRID * GRID);
  const gridDg = new Float32Array(GRID * GRID);
  const gridDb = new Float32Array(GRID * GRID);

  for (let gy = 0; gy < GRID; gy++) {
    const fy = (gy / (GRID - 1)) * (bw > 0 ? bh - 1 : 0);
    for (let gx = 0; gx < GRID; gx++) {
      const fx = (gx / (GRID - 1)) * (bw - 1);
      let wSum = 0;
      let sDr = 0;
      let sDg = 0;
      let sDb = 0;
      for (const ad of anchorDeltas) {
        const d2 = (fx - ad.lx) ** 2 + (fy - ad.ly) ** 2 + 12;
        const w = 1 / d2;
        wSum += w;
        sDr += ad.dr * w;
        sDg += ad.dg * w;
        sDb += ad.db * w;
      }
      const gIdx = gy * GRID + gx;
      gridDr[gIdx] = wSum > 0 ? sDr / wSum : 0;
      gridDg[gIdx] = wSum > 0 ? sDg / wSum : 0;
      gridDb[gIdx] = wSum > 0 ? sDb / wSum : 0;
    }
  }

  // Sub-pixel edge AA (or user's subtle optional feather, 0px default = ultra sharp)
  const edgeAaDist = feather > 0 ? Math.min(3.0, 0.8 + feather * 0.4) : 0.85;

  for (let y = 0; y < bh; y++) {
    const gyPos = ((y / Math.max(1, bh - 1)) * (GRID - 1));
    const gy0 = Math.min(GRID - 2, Math.floor(gyPos));
    const ty = gyPos - gy0;

    for (let x = 0; x < bw; x++) {
      const edgeDist = getMaskEdgeDistance(x, y, bw, bh, isCircle);
      if (edgeDist < 0) continue;

      const gxPos = ((x / Math.max(1, bw - 1)) * (GRID - 1));
      const gx0 = Math.min(GRID - 2, Math.floor(gxPos));
      const tx = gxPos - gx0;

      const g00 = gy0 * GRID + gx0;
      const g10 = g00 + 1;
      const g01 = g00 + GRID;
      const g11 = g01 + 1;

      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;

      const dr = gridDr[g00] * w00 + gridDr[g10] * w10 + gridDr[g01] * w01 + gridDr[g11] * w11;
      const dg = gridDg[g00] * w00 + gridDg[g10] * w10 + gridDg[g01] * w01 + gridDg[g11] * w11;
      const db = gridDb[g00] * w00 + gridDb[g10] * w10 + gridDb[g01] * w01 + gridDb[g11] * w11;

      const srcIdx = ((chosen.y + y) * winW + (chosen.x + x)) * 4;
      const destIdx = ((localBy + y) * winW + (localBx + x)) * 4;

      // 100% pure unblurred pixel texture from chosen source + seamless lighting gradient
      const outR = Math.max(0, Math.min(255, Math.round(orig[srcIdx] + dr)));
      const outG = Math.max(0, Math.min(255, Math.round(orig[srcIdx + 1] + dg)));
      const outB = Math.max(0, Math.min(255, Math.round(orig[srcIdx + 2] + db)));

      if (edgeDist < edgeAaDist) {
        const alpha = Math.max(0, Math.min(1, edgeDist / edgeAaDist));
        data[destIdx] = Math.round(orig[destIdx] * (1 - alpha) + outR * alpha);
        data[destIdx + 1] = Math.round(orig[destIdx + 1] * (1 - alpha) + outG * alpha);
        data[destIdx + 2] = Math.round(orig[destIdx + 2] * (1 - alpha) + outB * alpha);
      } else {
        data[destIdx] = outR;
        data[destIdx + 1] = outG;
        data[destIdx + 2] = outB;
      }
    }
  }

  ctx.putImageData(imgData, winX, winY);
}

/**
 * Mode 2 ("Smart Inpaint"): Zero-Blur Isophote Edge-Guided Interpolation + Real 2D Grain Synthesis.
 * 1. Traces clean top/bottom & left/right edge pixels across every row/col of the mask.
 * 2. Carries continuous sharp structure straight through via boundary variance weighting.
 * 3. Transfers real high-pass camera grain & surface micro-texture from the surrounding clean ring
 *    using mirrored non-repeating coordinates so there is ZERO soft smudge or blurry stain.
 */
function applyEdgeGuidedGrainInpaint(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  canvasW: number,
  canvasH: number,
  isCircle: boolean
) {
  const ring = Math.min(24, Math.max(12, Math.round(Math.min(bw, bh) * 0.25)));
  const sx = Math.max(0, bx - ring);
  const sy = Math.max(0, by - ring);
  const sw = Math.min(canvasW - sx, bw + ring * 2);
  const sh = Math.min(canvasH - sy, bh + ring * 2);

  const imgData = ctx.getImageData(sx, sy, sw, sh);
  const data = imgData.data;
  const orig = new Uint8ClampedArray(data);

  const localBx = bx - sx;
  const localBy = by - sy;

  // Compute inside mask & build high-pass detail buffer from clean surrounding background
  const inside = new Uint8Array(bw * bh);
  for (let ly = 0; ly < bh; ly++) {
    for (let lx = 0; lx < bw; lx++) {
      if (getMaskEdgeDistance(lx, ly, bw, bh, isCircle) >= 0) {
        inside[ly * bw + lx] = 1;
      }
    }
  }

  // Row bounds (first & last masked pixel per row) and Col bounds (first & last per col)
  const rowFirst = new Int16Array(bh).fill(-1);
  const rowLast = new Int16Array(bh).fill(-1);
  const colFirst = new Int16Array(bw).fill(-1);
  const colLast = new Int16Array(bw).fill(-1);

  for (let ly = 0; ly < bh; ly++) {
    for (let lx = 0; lx < bw; lx++) {
      if (inside[ly * bw + lx]) {
        if (rowFirst[ly] < 0) rowFirst[ly] = lx;
        rowLast[ly] = lx;
        if (colFirst[lx] < 0) colFirst[lx] = ly;
        colLast[lx] = ly;
      }
    }
  }

  // Collect clean high-pass grain samples directly outside the mask for crisp micro-texture transfer
  const cleanGrainR: number[] = [];
  const cleanGrainG: number[] = [];
  const cleanGrainB: number[] = [];

  for (let py = 1; py < sh - 1; py += 2) {
    for (let px = 1; px < sw - 1; px += 2) {
      const mx = px - localBx;
      const my = py - localBy;
      const inHole = mx >= 0 && mx < bw && my >= 0 && my < bh && inside[my * bw + mx] === 1;
      if (inHole) continue;

      // Skip immediate 2px edge next to hole to avoid picking up watermark fringe
      if (
        mx >= -2 &&
        mx < bw + 2 &&
        my >= -2 &&
        my < bh + 2 &&
        getMaskEdgeDistance(
          Math.max(0, Math.min(bw - 1, mx)),
          Math.max(0, Math.min(bh - 1, my)),
          bw,
          bh,
          isCircle
        ) >= 0
      ) {
        continue;
      }

      const idx = (py * sw + px) * 4;
      const idxL = idx - 4;
      const idxR = idx + 4;
      const idxU = idx - sw * 4;
      const idxD = idx + sw * 4;

      const meanR = (orig[idx] + orig[idxL] + orig[idxR] + orig[idxU] + orig[idxD]) * 0.2;
      const meanG = (orig[idx + 1] + orig[idxL + 1] + orig[idxR + 1] + orig[idxU + 1] + orig[idxD + 1]) * 0.2;
      const meanB = (orig[idx + 2] + orig[idxL + 2] + orig[idxR + 2] + orig[idxU + 2] + orig[idxD + 2]) * 0.2;

      cleanGrainR.push(orig[idx] - meanR);
      cleanGrainG.push(orig[idx + 1] - meanG);
      cleanGrainB.push(orig[idx + 2] - meanB);
    }
  }

  const grainLen = cleanGrainR.length;
  const hasTopRing = by > 1;
  const hasBottomRing = by + bh < canvasH - 1;
  const hasLeftRing = bx > 1;
  const hasRightRing = bx + bw < canvasW - 1;

  for (let ly = 0; ly < bh; ly++) {
    const x0 = rowFirst[ly];
    const x1 = rowLast[ly];
    if (x0 < 0) continue;

    const py = localBy + ly;
    const sampleLeftX = hasLeftRing ? Math.max(0, localBx + x0 - 2) : -1;
    const sampleRightX = hasRightRing ? Math.min(sw - 1, localBx + x1 + 2) : -1;

    for (let lx = x0; lx <= x1; lx++) {
      if (!inside[ly * bw + lx]) continue;

      const y0 = colFirst[lx];
      const y1 = colLast[lx];
      const sampleTopY = hasTopRing && y0 >= 0 ? Math.max(0, localBy + y0 - 2) : -1;
      const sampleBottomY = hasBottomRing && y1 >= 0 ? Math.min(sh - 1, localBy + y1 + 2) : -1;

      const px = localBx + lx;

      // Horizontal interpolation & boundary continuity
      let hR = 0, hG = 0, hB = 0, wH = 0;
      if (sampleLeftX >= 0 && sampleRightX >= 0 && x1 > x0) {
        const lIdx = (py * sw + sampleLeftX) * 4;
        const rIdx = (py * sw + sampleRightX) * 4;
        const t = (lx - x0) / (x1 - x0);
        hR = orig[lIdx] * (1 - t) + orig[rIdx] * t;
        hG = orig[lIdx + 1] * (1 - t) + orig[rIdx + 1] * t;
        hB = orig[lIdx + 2] * (1 - t) + orig[rIdx + 2] * t;
        const diffH =
          Math.abs(orig[lIdx] - orig[rIdx]) +
          Math.abs(orig[lIdx + 1] - orig[rIdx + 1]) +
          Math.abs(orig[lIdx + 2] - orig[rIdx + 2]);
        wH = 1 / Math.pow(diffH + 6, 1.6);
      } else if (sampleLeftX >= 0 || sampleRightX >= 0) {
        const sxEdge = sampleLeftX >= 0 ? sampleLeftX : sampleRightX;
        const eIdx = (py * sw + sxEdge) * 4;
        hR = orig[eIdx];
        hG = orig[eIdx + 1];
        hB = orig[eIdx + 2];
        wH = 0.02;
      }

      // Vertical interpolation & boundary continuity
      let vR = 0, vG = 0, vB = 0, wV = 0;
      if (sampleTopY >= 0 && sampleBottomY >= 0 && y1 > y0) {
        const tIdx = (sampleTopY * sw + px) * 4;
        const bIdx = (sampleBottomY * sw + px) * 4;
        const t = (ly - y0) / (y1 - y0);
        vR = orig[tIdx] * (1 - t) + orig[bIdx] * t;
        vG = orig[tIdx + 1] * (1 - t) + orig[bIdx + 1] * t;
        vB = orig[tIdx + 2] * (1 - t) + orig[bIdx + 2] * t;
        const diffV =
          Math.abs(orig[tIdx] - orig[bIdx]) +
          Math.abs(orig[tIdx + 1] - orig[bIdx + 1]) +
          Math.abs(orig[tIdx + 2] - orig[bIdx + 2]);
        wV = 1 / Math.pow(diffV + 6, 1.6);
      } else if (sampleTopY >= 0 || sampleBottomY >= 0) {
        const syEdge = sampleTopY >= 0 ? sampleTopY : sampleBottomY;
        const eIdx = (syEdge * sw + px) * 4;
        vR = orig[eIdx];
        vG = orig[eIdx + 1];
        vB = orig[eIdx + 2];
        wV = 0.02;
      }

      const wSum = wH + wV;
      let baseR = wSum > 0 ? (hR * wH + vR * wV) / wSum : 128;
      let baseG = wSum > 0 ? (hG * wH + vG * wV) / wSum : 128;
      let baseB = wSum > 0 ? (hB * wH + vB * wV) / wSum : 128;

      // Inject crisp real high-pass texture/grain detail from clean ring pixels
      if (grainLen > 0) {
        // Deterministic spatial hash avoiding grid tiling artifacts
        const hash = ((lx * 73856093) ^ (ly * 19349663)) >>> 0;
        const gi = hash % grainLen;
        baseR += cleanGrainR[gi];
        baseG += cleanGrainG[gi];
        baseB += cleanGrainB[gi];
      }

      const dIdx = (py * sw + px) * 4;
      data[dIdx] = Math.max(0, Math.min(255, Math.round(baseR)));
      data[dIdx + 1] = Math.max(0, Math.min(255, Math.round(baseG)));
      data[dIdx + 2] = Math.max(0, Math.min(255, Math.round(baseB)));
    }
  }

  ctx.putImageData(imgData, sx, sy);
}

/**
 * Mode 3 ("Texture Weave"): Fine-Grained Crisp Micro-Patch Synthesis.
 * Reconstructs complex textured regions (fabric, grass, brick, hair, gravel) from clean 8x8
 * neighboring blocks matched by border SSD + harmonic brightness shift (zero blur).
 */
function applyCrispTextureWeave(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  canvasW: number,
  canvasH: number,
  isCircle: boolean
) {
  const TILE = 8;
  const ringDepth = Math.min(32, Math.max(16, Math.round(Math.min(bw, bh) * 0.3)));
  const sx = Math.max(0, bx - ringDepth);
  const sy = Math.max(0, by - ringDepth);
  const sw = Math.min(canvasW - sx, bw + ringDepth * 2);
  const sh = Math.min(canvasH - sy, bh + ringDepth * 2);

  const imgData = ctx.getImageData(sx, sy, sw, sh);
  const data = imgData.data;
  const orig = new Uint8ClampedArray(data);

  const localBx = bx - sx;
  const localBy = by - sy;

  const known = new Uint8Array(sw * sh);
  known.fill(1);
  for (let ly = 0; ly < bh; ly++) {
    for (let lx = 0; lx < bw; lx++) {
      if (getMaskEdgeDistance(lx, ly, bw, bh, isCircle) >= 0) {
        known[(localBy + ly) * sw + (localBx + lx)] = 0;
      }
    }
  }

  const candidates: { x: number; y: number; r: number; g: number; b: number }[] = [];
  const step = 4;
  for (let py = 1; py <= sh - TILE - 1; py += step) {
    for (let px = 1; px <= sw - TILE - 1; px += step) {
      let clean = true;
      let sR = 0, sG = 0, sB = 0;
      for (let ty = 0; ty < TILE && clean; ty++) {
        for (let tx = 0; tx < TILE; tx++) {
          const pIdx = (py + ty) * sw + (px + tx);
          if (known[pIdx] === 0) {
            clean = false;
            break;
          }
          const dIdx = pIdx * 4;
          sR += orig[dIdx];
          sG += orig[dIdx + 1];
          sB += orig[dIdx + 2];
        }
      }
      if (clean) {
        const cnt = TILE * TILE;
        candidates.push({ x: px, y: py, r: sR / cnt, g: sG / cnt, b: sB / cnt });
      }
    }
  }

  if (candidates.length === 0) {
    applyEdgeGuidedGrainInpaint(ctx, bx, by, bw, bh, canvasW, canvasH, isCircle);
    return;
  }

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

  for (const tile of tiles) {
    const pxBase = localBx + tile.lx;
    const pyBase = localBy + tile.ly;

    let nbR = 0, nbG = 0, nbB = 0, nbCnt = 0;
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
          nbCnt++;
        }
      }
    }

    const avgNbR = nbCnt > 0 ? nbR / nbCnt : 128;
    const avgNbG = nbCnt > 0 ? nbG / nbCnt : 128;
    const avgNbB = nbCnt > 0 ? nbB / nbCnt : 128;

    let bestCand = candidates[0];
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const colorDiff =
        (c.r - avgNbR) ** 2 + (c.g - avgNbG) ** 2 + (c.b - avgNbB) ** 2;
      const spatialDist =
        ((c.x - pxBase) ** 2 + (c.y - pyBase) ** 2) * 0.04;
      const score = colorDiff + spatialDist;
      if (score < bestScore) {
        bestScore = score;
        bestCand = c;
      }
    }

    const adjR = Math.max(-24, Math.min(24, (avgNbR - bestCand.r) * 0.65));
    const adjG = Math.max(-24, Math.min(24, (avgNbG - bestCand.g) * 0.65));
    const adjB = Math.max(-24, Math.min(24, (avgNbB - bestCand.b) * 0.65));

    for (let ty = 0; ty < TILE; ty++) {
      const ly = tile.ly + ty;
      if (ly >= bh) continue;
      for (let tx = 0; tx < TILE; tx++) {
        const lx = tile.lx + tx;
        if (lx >= bw) continue;
        if (getMaskEdgeDistance(lx, ly, bw, bh, isCircle) < 0) continue;

        const px = localBx + lx;
        const py = localBy + ly;
        const pIdx = py * sw + px;
        const sIdx = ((bestCand.y + ty) * sw + (bestCand.x + tx)) * 4;
        const dIdx = pIdx * 4;

        data[dIdx] = Math.max(0, Math.min(255, Math.round(orig[sIdx] + adjR)));
        data[dIdx + 1] = Math.max(0, Math.min(255, Math.round(orig[sIdx + 1] + adjG)));
        data[dIdx + 2] = Math.max(0, Math.min(255, Math.round(orig[sIdx + 2] + adjB)));
        known[pIdx] = 1;
      }
    }
  }

  ctx.putImageData(imgData, sx, sy);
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
