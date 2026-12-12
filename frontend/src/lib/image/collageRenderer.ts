import type {
  CollageTemplatePreset,
  TemplateAttachment,
  TemplateSlotFrameStyle,
} from "./collagePresets";

export interface CollageSlotState {
  url: string | null;
  zoom: number; // 1.0 .. 2.5
  panX: number; // -1 .. 1
  panY: number; // -1 .. 1
  rotateDeg: number; // 0, 90, 180, 270
  flipX: boolean;
}

export interface ComputedSlotDraw {
  index: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotateDeg: number;
  frameStyle: TemplateSlotFrameStyle;
  attachment?: TemplateAttachment;
  label?: string;
}

let cachedNoisePattern: CanvasPattern | null = null;

function getPaperGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (cachedNoisePattern) return cachedNoisePattern;
  if (typeof document === "undefined") return null;

  const tile = document.createElement("canvas");
  tile.width = 128;
  tile.height = 128;
  const tctx = tile.getContext("2d");
  if (!tctx) return null;

  const imgData = tctx.createImageData(128, 128);
  const data = imgData.data;
  let seed = 4219;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const v = seed & 255;
    const light = v > 128;
    data[i] = light ? 255 : 22;
    data[i + 1] = light ? 252 : 20;
    data[i + 2] = light ? 245 : 18;
    data[i + 3] = (v % 13) + 2;
  }
  tctx.putImageData(imgData, 0, 0);
  cachedNoisePattern = ctx.createPattern(tile, "repeat");
  return cachedNoisePattern;
}

function traceHeartPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(0, h * 0.44);
  ctx.bezierCurveTo(-w * 0.62, h * 0.08, -w * 0.56, -h * 0.46, 0, -h * 0.16);
  ctx.bezierCurveTo(w * 0.56, -h * 0.46, w * 0.62, h * 0.08, 0, h * 0.44);
  ctx.closePath();
}

function traceStarPath(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const outer = Math.min(w, h) * 0.48;
  const inner = outer * 0.44;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function traceRoundedOrArchedPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  arched: boolean
) {
  ctx.beginPath();
  if (arched) {
    const r = Math.min(w / 2, h * 0.48);
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arc(x + w / 2, y + r, w / 2, Math.PI, 0, false);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    return;
  }
  ctx.roundRect(x, y, w, h, Math.min(radius, Math.min(w, h) / 2));
}

function drawTicketStub(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angleDeg: number,
  bgColor: string,
  perforationSide: "left" | "right"
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((angleDeg * Math.PI) / 180);

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.12)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = bgColor;

  const rCorner = 4;
  const notchR = Math.max(8, h * 0.14);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + rCorner, -h / 2);
  ctx.lineTo(w / 2 - rCorner, -h / 2);
  ctx.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + rCorner);
  ctx.lineTo(w / 2, -notchR);
  ctx.arc(w / 2, 0, notchR, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(w / 2, h / 2 - rCorner);
  ctx.quadraticCurveTo(w / 2, h / 2, w / 2 - rCorner, h / 2);
  ctx.lineTo(-w / 2 + rCorner, h / 2);
  ctx.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - rCorner);
  ctx.lineTo(-w / 2, notchR);
  ctx.arc(-w / 2, 0, notchR, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(-w / 2, -h / 2 + rCorner);
  ctx.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + rCorner, -h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Perforated vertical line
  const px = perforationSide === "left" ? -w * 0.34 : w * 0.34;
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  for (let y = -h * 0.42; y <= h * 0.42; y += h * 0.14) {
    ctx.beginPath();
    ctx.arc(px, y, Math.max(2, h * 0.025), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPressedFlower(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = "rgba(0,0,0,0.18)";
  ctx.shadowBlur = 10;
  const petals = 18;
  for (let i = 0; i < petals; i++) {
    ctx.save();
    ctx.rotate((i / petals) * Math.PI * 2);
    const grad = ctx.createLinearGradient(0, 0, radius, 0);
    grad.addColorStop(0, "#f472b6");
    grad.addColorStop(0.5, "#fbcfe8");
    grad.addColorStop(1, "#fdf2f8");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(radius * 0.56, 0, radius * 0.46, radius * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ca8a04";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fef08a";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * radius * 0.14, Math.sin(a) * radius * 0.14, radius * 0.035, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawTemplateBackdrop(
  ctx: CanvasRenderingContext2D,
  template: CollageTemplatePreset | null,
  bgColor: string,
  w: number,
  h: number
) {
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, w, h);

  if (!template) return;

  if (template.texture === "peach-kraft") {
    // Upper peach paper + torn soft cream & corrugated lower layer (Before/After style)
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#e59270");
    grad.addColorStop(0.55, bgColor);
    grad.addColorStop(1, "#f3d5c8");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Torn corrugated bottom half swatch
    ctx.save();
    ctx.fillStyle = "#f4ddd2";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    for (let x = 0; x <= w; x += w * 0.06) {
      const jag = Math.sin(x * 0.09) * h * 0.015;
      ctx.lineTo(x, h * 0.56 + jag);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Subtle horizontal corrugated ribbing on left & right wings
    ctx.strokeStyle = "rgba(194, 114, 82, 0.22)";
    ctx.lineWidth = Math.max(2, h * 0.004);
    for (let y = h * 0.44; y < h * 0.92; y += h * 0.022) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w * 0.20, y + 3);
      ctx.moveTo(w * 0.80, y - 2);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  } else if (template.texture === "chalkboard") {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    grad.addColorStop(0, "#24262b");
    grad.addColorStop(1, "#121316");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (template.texture === "gradient-warm" || template.texture === "midnight" || template.texture === "silk") {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    if (template.texture === "midnight") {
      grad.addColorStop(0, "rgba(56, 189, 248, 0.12)");
      grad.addColorStop(1, "rgba(2, 6, 23, 0.5)");
    } else {
      grad.addColorStop(0, "rgba(255, 255, 255, 0.35)");
      grad.addColorStop(1, "rgba(180, 145, 110, 0.12)");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (template.texture === "linen") {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1;
    const step = 10;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(0, 0, 0, 0.035)";
    for (let y = 0; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (
    template.texture === "paper" ||
    template.texture === "kraft" ||
    template.texture === "peach-kraft" ||
    template.texture === "chalkboard" ||
    template.texture === "linen" ||
    template.texture === "silk"
  ) {
    const pattern = getPaperGrainPattern(ctx);
    if (pattern) {
      ctx.save();
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}

export function drawTemplateUnderlayMotif(
  ctx: CanvasRenderingContext2D,
  template: CollageTemplatePreset,
  caption: string,
  subCaption: string,
  w: number,
  h: number
) {
  ctx.save();
  const margin = Math.round(w * 0.045);

  if (template.motif === "chalkboard-party") {
    // Hand-drawn white chalk sparkles, hearts & swirls behind Polaroids
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = Math.max(1.5, w * 0.0022);
    ctx.lineCap = "round";

    const chalkCoords = [
      [0.33, 0.28], [0.68, 0.29], [0.32, 0.62], [0.71, 0.64], [0.46, 0.34], [0.58, 0.70],
    ];
    for (const [nx, ny] of chalkCoords) {
      const cx = nx * w;
      const cy = ny * h;
      const s = w * 0.025;
      ctx.beginPath();
      ctx.moveTo(cx - s, cy);
      ctx.lineTo(cx + s, cy);
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx, cy + s);
      ctx.stroke();
    }
    // Chalk squiggle arcs
    ctx.beginPath();
    ctx.arc(w * 0.36, h * 0.60, w * 0.032, 0, Math.PI * 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.68, h * 0.35, w * 0.028, 0.5, Math.PI * 1.9);
    ctx.stroke();
  } else if (template.motif === "style-sidebar") {
    // Right pitch-black editorial panel for Style Made Simple
    ctx.fillStyle = "#09090b";
    ctx.fillRect(w * 0.49, 0, w * 0.51, h);

    ctx.fillStyle = "rgba(244, 244, 245, 0.85)";
    ctx.font = `600 ${Math.round(w * 0.028)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText(subCaption, w * 0.56, h * 0.16, w * 0.38);

    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${Math.round(w * 0.056)}px Inter, system-ui, sans-serif`;
    const words = (caption || "STYLE MADE SIMPLE").toUpperCase().split(/\s+/);
    words.slice(0, 3).forEach((word, i) => {
      ctx.fillText(word, w * 0.56, h * (0.58 + i * 0.065), w * 0.38);
    });

    // Clean continuous white chalk loop doodle at bottom right
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = Math.max(2, w * 0.0028);
    ctx.beginPath();
    ctx.moveTo(w * 0.68, h * 0.84);
    ctx.bezierCurveTo(w * 0.61, h * 0.78, w * 0.78, h * 0.77, w * 0.73, h * 0.86);
    ctx.bezierCurveTo(w * 0.67, h * 0.91, w * 0.82, h * 0.83, w * 0.78, h * 0.89);
    ctx.stroke();
  } else if (template.motif === "memories-scrapbook") {
    const barY = h * 0.725;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.fillRect(0, barY - h * 0.018, w, h * 0.036);
    ctx.fillStyle = "rgba(28, 25, 23, 0.55)";
    ctx.font = `600 ${Math.max(9, Math.round(w * 0.012))}px ui-monospace, monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("COLLAGE", w * 0.04, barY);
    ctx.textAlign = "right";
    ctx.fillText((subCaption || "STUDIO ARCHIVE").toUpperCase(), w * 0.96, barY);
  } else if (template.motif === "film-sprockets") {
    const holeW = Math.max(10, Math.round(w * 0.024));
    const holeH = Math.max(15, Math.round(h * 0.02));
    const leftX = Math.max(10, Math.round(w * 0.032));
    const rightX = w - leftX - holeW;
    ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
    for (let hy = Math.round(h * 0.04); hy < h * 0.89; hy += Math.round(holeH * 2.15)) {
      ctx.beginPath();
      ctx.roundRect(leftX, hy, holeW, holeH, 3);
      ctx.roundRect(rightX, hy, holeW, holeH, 3);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(245, 158, 11, 0.78)";
    ctx.font = `700 ${Math.max(9, Math.round(w * 0.013))}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ["1A", "2A", "3A"].forEach((code, idx) => {
      const y = h * (0.205 + idx * 0.28);
      ctx.fillText(code, leftX + holeW + w * 0.032, y);
      if (subCaption.trim()) {
        ctx.fillText(subCaption.toUpperCase(), rightX - w * 0.042, y, w * 0.11);
      }
    });
  } else if (template.motif === "airmail-postcard") {
    const stripe = Math.max(12, Math.round(w * 0.02));
    ctx.lineWidth = Math.max(4, Math.round(w * 0.008));
    for (let pos = 0; pos < w + h; pos += stripe * 2) {
      ctx.strokeStyle = (Math.floor(pos / (stripe * 2)) % 2 === 0)
        ? "rgba(185, 28, 28, 0.65)"
        : "rgba(30, 58, 138, 0.65)";
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos - 10, 10);
      ctx.moveTo(pos, h);
      ctx.lineTo(pos + 10, h - 10);
      ctx.stroke();
    }
    const stampW = w * 0.11;
    const stampH = w * 0.135;
    const sx = w - margin - stampW;
    const sy = margin;
    ctx.fillStyle = "#fffdf8";
    ctx.strokeStyle = "rgba(120, 53, 15, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.fillRect(sx, sy, stampW, stampH);
    ctx.strokeRect(sx, sy, stampW, stampH);
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(180, 83, 9, 0.35)";
    ctx.fillRect(sx + 6, sy + 6, stampW - 12, stampH - 22);
    ctx.strokeStyle = "rgba(28, 25, 23, 0.38)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx - w * 0.02, sy + stampH * 0.55, w * 0.045, 0, Math.PI * 2);
    ctx.stroke();
    if (subCaption.trim()) {
      ctx.fillStyle = "rgba(120, 53, 15, 0.72)";
      ctx.font = `700 ${Math.max(10, Math.round(w * 0.016))}px ui-monospace, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(subCaption.toUpperCase(), margin, sy + stampH * 0.25, w * 0.56);
    }
  } else if (template.motif === "gold-filigree") {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#d4af37");
    grad.addColorStop(0.5, "#926218");
    grad.addColorStop(1, "#e5c158");
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(1.8, w * 0.0028);
    ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);
    ctx.lineWidth = Math.max(1, w * 0.0014);
    ctx.strokeRect(margin + 7, margin + 7, w - (margin + 7) * 2, h - (margin + 7) * 2);
  } else if (template.motif === "museum-border") {
    ctx.strokeStyle = template.texture === "midnight"
      ? "rgba(226, 232, 240, 0.22)"
      : "rgba(20, 22, 31, 0.14)";
    ctx.lineWidth = Math.max(1.5, w * 0.002);
    ctx.strokeRect(margin, margin, w - margin * 2, h - margin * 2);
  } else if (template.motif === "travel-stamp") {
    const cx = w * 0.78;
    const cy = h * 0.16;
    const rad = w * 0.085;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.22);
    ctx.strokeStyle = "rgba(153, 27, 27, 0.42)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(153, 27, 27, 0.52)";
    ctx.font = `700 ${Math.max(8, Math.round(w * 0.014))}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("PASSPORT", 0, -rad * 0.18);
    ctx.fillText("MEMORIES", 0, rad * 0.18);
    ctx.restore();
  }

  ctx.restore();
}

export function drawTemplateOverlayMotif(
  ctx: CanvasRenderingContext2D,
  template: CollageTemplatePreset,
  caption: string,
  subCaption: string,
  w: number,
  h: number
) {
  ctx.save();

  if (template.motif === "before-after") {
    // Hand-drawn black ink curved arrow from top-left "Before" toward top of "After"
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = Math.max(4, w * 0.0075);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(w * 0.30, h * 0.20);
    ctx.bezierCurveTo(w * 0.33, h * 0.08, w * 0.43, h * 0.19, w * 0.50, h * 0.16);
    ctx.stroke();
    // Arrowhead
    ctx.beginPath();
    ctx.moveTo(w * 0.47, h * 0.11);
    ctx.lineTo(w * 0.51, h * 0.16);
    ctx.lineTo(w * 0.46, h * 0.21);
    ctx.stroke();
  } else if (template.motif === "ticket-scrapbook") {
    // Black marker squiggle near top right
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = Math.max(3.5, w * 0.006);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(w * 0.62, h * 0.17);
    ctx.quadraticCurveTo(w * 0.67, h * 0.06, w * 0.68, h * 0.16);
    ctx.quadraticCurveTo(w * 0.72, h * 0.08, w * 0.76, h * 0.15);
    ctx.stroke();

    // Pressed pink daisy right top corner behind ticket edge
    drawPressedFlower(ctx, w * 0.90, h * 0.16, w * 0.095);

    // Top-left Periwinkle Ticket ("PicCollage")
    drawTicketStub(ctx, w * 0.19, h * 0.29, w * 0.26, h * 0.13, -11, "#9cc2ff", "right");
    ctx.save();
    ctx.translate(w * 0.19, h * 0.29);
    ctx.rotate((-11 * Math.PI) / 180);
    // Coral strip tape on top of blue ticket
    ctx.fillStyle = "rgba(251, 146, 152, 0.72)";
    ctx.fillRect(-w * 0.07, -h * 0.085, w * 0.14, h * 0.036);
    ctx.fillStyle = "#1e3a8a";
    ctx.font = `700 ${Math.round(w * 0.032)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Studio", 0, 2);
    ctx.restore();

    // Right Pink Perforated Ticket
    drawTicketStub(ctx, w * 0.77, h * 0.36, w * 0.36, h * 0.25, -10, "#fbcfe8", "left");
    ctx.save();
    ctx.translate(w * 0.77, h * 0.36);
    ctx.rotate((-10 * Math.PI) / 180);
    ctx.fillStyle = "#1c1917";
    ctx.font = `600 ${Math.round(w * 0.024)}px Georgia, serif`;
    ctx.textAlign = "left";
    if (subCaption.trim()) {
      ctx.fillText(subCaption, -w * 0.08, -h * 0.042, w * 0.22);
    }
    ctx.font = `italic 700 ${Math.round(w * 0.034)}px Georgia, serif`;
    ctx.fillText(caption, -w * 0.055, h * 0.042, w * 0.22);
    ctx.restore();

    // Bottom Mint Perforated Ticket ("Create • Decorate • Share")
    drawTicketStub(ctx, w * 0.51, h * 0.84, w * 0.34, h * 0.14, -9, "#a7f3d0", "right");
    ctx.save();
    ctx.translate(w * 0.51, h * 0.84);
    ctx.rotate((-9 * Math.PI) / 180);
    ctx.fillStyle = "#134e4a";
    ctx.font = `600 ${Math.round(w * 0.025)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.fillText("Create  •  Decorate  •  Share", 0, 2, w * 0.30);
    ctx.restore();
  } else if (template.motif === "gingham-picnic") {
    // Checkered coral/white gingham scalloped top & bottom trim
    const bandH = Math.round(h * 0.075);
    const sq = Math.max(12, Math.round(w * 0.026));
    const drawGinghamStrip = (startY: number, isTop: boolean) => {
      ctx.save();
      ctx.beginPath();
      if (isTop) {
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, bandH);
        for (let x = w; x >= 0; x -= sq * 1.6) {
          ctx.arc(x - sq * 0.8, bandH, sq * 0.8, 0, Math.PI, false);
        }
      } else {
        ctx.moveTo(0, h);
        ctx.lineTo(w, h);
        ctx.lineTo(w, startY);
        for (let x = w; x >= 0; x -= sq * 1.6) {
          ctx.arc(x - sq * 0.8, startY, sq * 0.8, 0, Math.PI, true);
        }
      }
      ctx.closePath();
      ctx.clip();

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, isTop ? 0 : startY - sq, w, bandH + sq);
      for (let gx = 0; gx < w; gx += sq * 2) {
        ctx.fillStyle = "rgba(235, 114, 108, 0.45)";
        ctx.fillRect(gx, isTop ? 0 : startY - sq, sq, bandH + sq);
      }
      for (let gy = isTop ? 0 : startY - sq; gy < (isTop ? bandH + sq : h); gy += sq * 2) {
        ctx.fillStyle = "rgba(235, 114, 108, 0.45)";
        ctx.fillRect(0, gy, w, sq);
      }
      ctx.restore();
    };
    drawGinghamStrip(0, true);
    drawGinghamStrip(h - bandH, false);
  } else if (template.motif === "camcorder-rec") {
    // Red REC indicator + Timecode + Battery top right + Yellow focus box
    const padX = w * 0.11;
    const topY = h * 0.13;
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(padX, topY, Math.max(5, w * 0.009), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f4f4f5";
    ctx.font = `700 ${Math.round(w * 0.025)}px ui-monospace, monospace`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`REC  ${subCaption || "1:06:00"}`, padX + w * 0.025, topY);

    // Battery icon right top
    const bx = w - padX - w * 0.055;
    const by = topY - h * 0.015;
    ctx.strokeStyle = "#f4f4f5";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, w * 0.048, h * 0.03);
    ctx.fillStyle = "#f4f4f5";
    ctx.fillRect(bx + w * 0.05, by + h * 0.008, w * 0.007, h * 0.014);
    ctx.fillRect(bx + 4, by + 4, w * 0.032, h * 0.03 - 8);

    // Yellow viewfocus reticle around center portrait
    ctx.strokeStyle = "rgba(250, 204, 21, 0.72)";
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.25, h * 0.34, w * 0.50, h * 0.36);
  }

  ctx.restore();
}

export function drawSlotAttachment(
  ctx: CanvasRenderingContext2D,
  attachment: TemplateAttachment | undefined,
  boxW: number,
  boxH: number,
  canvasW: number,
  tapeOverrides?: { before?: string; after?: string }
) {
  if (!attachment || attachment === "none") return;
  ctx.save();

  if (attachment === "washi-cream" || attachment === "washi-kraft" || attachment === "washi-gingham") {
    const tapeW = Math.max(44, Math.round(boxW * 0.34));
    const tapeH = Math.max(14, Math.round(canvasW * 0.022));
    ctx.translate(0, -boxH / 2 + 2);
    ctx.rotate(-0.08);
    ctx.fillStyle =
      attachment === "washi-kraft"
        ? "rgba(205, 174, 128, 0.8)"
        : attachment === "washi-gingham"
          ? "#bfdbfe"
          : "rgba(244, 236, 218, 0.86)";
    ctx.shadowColor = "rgba(0,0,0,0.12)";
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.moveTo(-tapeW / 2, -tapeH / 2);
    ctx.lineTo(tapeW / 2, -tapeH / 2);
    ctx.lineTo(tapeW / 2 - 4, 0);
    ctx.lineTo(tapeW / 2, tapeH / 2);
    ctx.lineTo(-tapeW / 2, tapeH / 2);
    ctx.lineTo(-tapeW / 2 + 4, 0);
    ctx.closePath();
    ctx.fill();

    if (attachment === "washi-gingham") {
      ctx.clip();
      ctx.fillStyle = "rgba(59, 130, 246, 0.42)";
      const cell = Math.max(5, Math.round(tapeH * 0.35));
      for (let gx = -tapeW / 2; gx < tapeW / 2; gx += cell * 2) {
        ctx.fillRect(gx, -tapeH / 2, cell, tapeH);
      }
      ctx.fillRect(-tapeW / 2, -cell / 2, tapeW, cell);
    }
  } else if (attachment === "tape-before" || attachment === "tape-after") {
    const label =
      attachment === "tape-before"
        ? (tapeOverrides?.before?.trim() || "Before")
        : (tapeOverrides?.after?.trim() || "After");
    const tapeW = Math.max(76, Math.round(boxW * 0.56));
    const tapeH = Math.max(24, Math.round(canvasW * 0.042));
    const py = attachment === "tape-before" ? -boxH * 0.42 : boxH * 0.38;
    const px = attachment === "tape-before" ? -boxW * 0.12 : boxW * 0.14;
    ctx.translate(px, py);
    ctx.rotate(attachment === "tape-before" ? -0.14 : 0.08);
    ctx.fillStyle = "rgba(255, 244, 237, 0.84)";
    ctx.shadowColor = "rgba(0,0,0,0.1)";
    ctx.shadowBlur = 6;
    ctx.fillRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#18181b";
    ctx.font = `italic 600 ${Math.round(tapeH * 0.62)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 0, 1);
  } else if (attachment === "pin-gold" || attachment === "pin-coral") {
    const pinR = Math.max(7, Math.round(canvasW * 0.011));
    const py = -boxH / 2 + pinR * 1.4;
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.beginPath();
    ctx.arc(pinR * 0.35, py + pinR * 0.45, pinR, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createRadialGradient(-pinR * 0.3, py - pinR * 0.3, 1, 0, py, pinR);
    if (attachment === "pin-gold") {
      grad.addColorStop(0, "#fef9c3");
      grad.addColorStop(0.5, "#eab308");
      grad.addColorStop(1, "#854d0e");
    } else {
      grad.addColorStop(0, "#fecdd3");
      grad.addColorStop(0.45, "#fb6b6a");
      grad.addColorStop(1, "#9f1239");
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, py, pinR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawTemplateCaption(
  ctx: CanvasRenderingContext2D,
  template: CollageTemplatePreset,
  caption: string,
  subCaption: string,
  canvasW: number,
  canvasH: number
) {
  if (!template.captionBox || (!caption.trim() && !subCaption.trim())) return;
  const { cx, cy, w, h, variant } = template.captionBox;
  const x = cx * canvasW;
  const y = cy * canvasH;
  const bw = w * canvasW;
  const bh = h * canvasH;

  ctx.save();
  ctx.translate(x, y);

  if (variant === "sunburst") {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = Math.max(1.8, canvasW * 0.0024);
    ctx.lineCap = "round";
    if (template.texture !== "linen") {
      ctx.strokeStyle = "rgba(30, 27, 24, 0.32)";
    }
    const rayCount = 14;
    for (let i = 0; i < rayCount; i++) {
      const ang = (i / rayCount) * Math.PI * 2;
      const rInner = Math.min(bw, bh) * 0.40;
      const rOuter = Math.max(bw, bh) * 0.56;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * rInner, Math.sin(ang) * rInner * 0.62);
      ctx.lineTo(Math.cos(ang) * rOuter, Math.sin(ang) * rOuter * 0.62);
      ctx.stroke();
    }
    ctx.fillStyle = template.accentColor;
    ctx.shadowColor = "rgba(0,0,0,0.28)";
    ctx.shadowBlur = 4;
    ctx.font = `italic 600 ${Math.round(canvasW * 0.044)}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const hasSub = Boolean(subCaption.trim());
    if (caption.trim()) {
      ctx.fillText(caption, 0, hasSub ? -bh * 0.14 : 0, bw * 0.92);
    }
    if (hasSub) {
      ctx.font = `600 ${Math.max(10, Math.round(canvasW * 0.015))}px ui-monospace, monospace`;
      ctx.fillText(subCaption.toUpperCase(), 0, caption.trim() ? bh * 0.24 : 0, bw * 0.9);
    }
  } else if (variant === "search-pill") {
    if (subCaption.trim()) {
      ctx.save();
      ctx.fillStyle = "rgba(24, 24, 27, 0.78)";
      ctx.beginPath();
      ctx.roundRect(-bw * 0.26, -bh * 1.15, bw * 0.52, bh * 0.52, bh * 0.26);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `600 ${Math.round(bh * 0.24)}px ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(subCaption.toUpperCase(), 0, -bh * 0.89, bw * 0.46);
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#18181b";
    ctx.font = `600 ${Math.round(bh * 0.42)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, -bw / 2 + bh * 0.45, 0, bw * 0.74);

    const mx = bw / 2 - bh * 0.48;
    const mr = bh * 0.18;
    ctx.strokeStyle = "#3f3f46";
    ctx.lineWidth = Math.max(2, bh * 0.06);
    ctx.beginPath();
    ctx.arc(mx - mr * 0.2, -mr * 0.2, mr, 0, Math.PI * 2);
    ctx.moveTo(mx + mr * 0.45, mr * 0.45);
    ctx.lineTo(mx + mr * 1.15, mr * 1.15);
    ctx.stroke();
  } else if (variant === "outfit-pill") {
    ctx.fillStyle = "rgba(250, 248, 245, 0.95)";
    ctx.strokeStyle = "rgba(63, 63, 70, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#3f3f46";
    ctx.font = `600 ${Math.round(bh * 0.45)}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption.toUpperCase(), 0, 1, bw * 0.88);
    if (subCaption.trim()) {
      ctx.fillStyle = "rgba(63, 63, 70, 0.85)";
      ctx.font = `600 ${Math.round(bh * 0.28)}px ui-monospace, monospace`;
      ctx.fillText(subCaption.toUpperCase(), 0, bh * 0.88, bw * 0.88);
    }
  } else if (variant === "recap-stack") {
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = template.accentColor;
    const lines = caption.trim().split(/\s+/);
    const l1 = lines[0] || "";
    const l2 = lines.slice(1).join(" ");
    ctx.font = `900 ${Math.round(canvasW * 0.13)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (l2) {
      ctx.fillText(l1.toUpperCase(), 0, -bh * 0.24, bw);
      ctx.fillText(l2.toUpperCase(), 0, bh * 0.08, bw);
    } else if (l1) {
      ctx.fillText(l1.toUpperCase(), 0, -bh * 0.06, bw);
    }
    if (subCaption.trim()) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `italic 600 ${Math.round(canvasW * 0.055)}px Georgia, serif`;
      ctx.fillText(subCaption, 0, bh * 0.36, bw);
    }
  } else if (variant === "day-in-life") {
    ctx.shadowColor = "rgba(0,0,0,0.4)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = template.accentColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const words = caption.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 3) {
      const row1 = words.slice(0, 2).join(" ");
      const row2 = words[2];
      const row3 = words.slice(3).join(" ");
      ctx.font = `800 ${Math.round(canvasW * 0.105)}px Inter, system-ui, sans-serif`;
      ctx.fillText(row1, 0, -bh * 0.24, bw);
      ctx.font = `italic 500 ${Math.round(canvasW * 0.105)}px Georgia, serif`;
      ctx.fillText(row2, 0, 0, bw);
      if (row3) {
        ctx.font = `800 ${Math.round(canvasW * 0.105)}px Inter, system-ui, sans-serif`;
        ctx.fillText(row3, 0, bh * 0.24, bw);
      }
    } else if (words.length > 0) {
      ctx.font = `800 ${Math.round(canvasW * 0.105)}px Inter, system-ui, sans-serif`;
      ctx.fillText(caption, 0, -bh * 0.04, bw);
    }
    if (subCaption.trim()) {
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.font = `600 ${Math.round(canvasW * 0.025)}px ui-monospace, monospace`;
      ctx.fillText(subCaption, 0, bh * 0.44, bw);
    }
  } else if (variant === "birthday-script") {
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#ffffff";
    ctx.font = `italic 700 ${Math.round(canvasW * 0.082)}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (caption.trim()) {
      ctx.fillText(caption, 0, -bh * 0.12, bw);
    }
    if (subCaption.trim()) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#f4f4f5";
      ctx.fillRect(-bw * 0.36, bh * 0.18, bw * 0.72, bh * 0.24);
      ctx.fillStyle = "#18181b";
      ctx.font = `700 ${Math.round(canvasW * 0.025)}px ui-monospace, monospace`;
      ctx.fillText(subCaption, 0, bh * 0.30, bw * 0.68);
    }
  } else if (variant === "summer-serif") {
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#ffffff";
    ctx.font = `500 ${Math.round(canvasW * 0.085)}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (caption.trim()) {
      ctx.fillText(caption.toUpperCase(), 0, -bh * 0.08, bw);
    }
    if (subCaption.trim()) {
      ctx.font = `italic 500 ${Math.round(canvasW * 0.07)}px Georgia, serif`;
      ctx.fillText(subCaption, 0, bh * 0.25, bw);
    }
  } else if (variant === "ribbon") {
    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
    ctx.shadowColor = "rgba(0, 0, 0, 0.16)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 6);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#18181b";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const hasSub = Boolean(subCaption.trim());
    if (caption.trim()) {
      ctx.font = `700 ${Math.round(canvasW * 0.032)}px Georgia, serif`;
      ctx.fillText(caption, 0, hasSub ? -bh * 0.16 : 0, bw * 0.88);
    }
    if (hasSub) {
      ctx.fillStyle = "rgba(63, 63, 70, 0.78)";
      ctx.font = `600 ${Math.max(9, Math.round(canvasW * 0.013))}px ui-monospace, monospace`;
      ctx.fillText(subCaption.toUpperCase(), 0, caption.trim() ? bh * 0.24 : 0, bw * 0.88);
    }
  } else if (variant === "editorial") {
    ctx.fillStyle = template.accentColor;
    ctx.font = `700 ${Math.round(canvasW * 0.04)}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (caption.trim()) {
      ctx.fillText(caption, 0, -bh * 0.08, bw * 0.94);
    }
    if (subCaption.trim()) {
      ctx.fillStyle = "rgba(100, 116, 139, 0.88)";
      ctx.font = `600 ${Math.max(9, Math.round(canvasW * 0.012))}px ui-monospace, monospace`;
      ctx.fillText(subCaption.toUpperCase(), 0, bh * 0.30, bw * 0.9);
    }
  } else if (variant === "plaque") {
    ctx.fillStyle = template.texture === "midnight" ? "#0f172a" : "#1e293b";
    ctx.beginPath();
    ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 4);
    ctx.fill();
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, bh - 6);
    ctx.fillStyle = "#fef3c7";
    ctx.font = `600 ${Math.round(canvasW * 0.022)}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption.toUpperCase(), 0, 0, bw * 0.9);
  } else {
    ctx.fillStyle = template.accentColor;
    ctx.font = `italic 700 ${Math.round(canvasW * 0.045)}px Georgia, serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, -bw / 2, 0, bw * 0.94);
  }

  ctx.restore();
}

function drawCoverPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxW: number,
  boxH: number,
  slot: CollageSlotState
) {
  const rotated90 = slot.rotateDeg % 180 !== 0;
  const srcW = rotated90 ? img.height : img.width;
  const srcH = rotated90 ? img.width : img.height;

  const baseScale = Math.max(boxW / Math.max(1, srcW), boxH / Math.max(1, srcH));
  const finalScale = baseScale * slot.zoom;

  const drawW = img.width * finalScale;
  const drawH = img.height * finalScale;

  const renderedW = rotated90 ? drawH : drawW;
  const renderedH = rotated90 ? drawW : drawH;
  const maxPanX = Math.max(0, (renderedW - boxW) / 2);
  const maxPanY = Math.max(0, (renderedH - boxH) / 2);

  const offsetX = slot.panX * maxPanX;
  const offsetY = slot.panY * maxPanY;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  if (slot.rotateDeg !== 0) {
    ctx.rotate((slot.rotateDeg * Math.PI) / 180);
  }
  if (slot.flipX) {
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

export function drawSlotBox(
  ctx: CanvasRenderingContext2D,
  spec: ComputedSlotDraw,
  slot: CollageSlotState,
  loadedImg: HTMLImageElement | null,
  cornerRadius: number,
  isSelected: boolean,
  isSwapSource: boolean,
  forExport: boolean,
  canvasW: number,
  tapeOverrides?: { before?: string; after?: string }
) {
  ctx.save();
  ctx.translate(spec.cx, spec.cy);
  if (spec.rotateDeg !== 0) {
    ctx.rotate((spec.rotateDeg * Math.PI) / 180);
  }

  const fs = spec.frameStyle;
  const isBleed = fs === "bleed";
  const isPolaroid =
    fs === "polaroid-light" || fs === "polaroid-dark" || fs === "polaroid-cream";
  const isGalleryMat = fs === "gallery-mat";
  const isOrnate = fs === "ornate-lilac" || fs === "ornate-crimson";
  const isTornHeart = fs === "torn-heart";
  const isTornStar = fs === "torn-star";
  const isGoldHairline = fs === "gold-hairline";
  const isArched = fs === "arched";

  let photoW = spec.w;
  let photoH = spec.h;
  let photoOffsetY = 0;

  if (isPolaroid) {
    const padSide = Math.max(8, Math.round(spec.w * 0.055));
    const padTop = padSide + (spec.label ? 12 : 0);
    const padBottom = Math.max(14, Math.round(spec.h * 0.135));

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
    ctx.shadowBlur = Math.max(12, canvasW * 0.02);
    ctx.shadowOffsetY = Math.max(4, canvasW * 0.007);
    ctx.fillStyle =
      fs === "polaroid-dark"
        ? "#18181c"
        : fs === "polaroid-cream"
          ? "#fbf7ee"
          : "#ffffff";
    ctx.beginPath();
    ctx.roundRect(-spec.w / 2, -spec.h / 2, spec.w, spec.h, Math.min(4, cornerRadius));
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle =
      fs === "polaroid-dark" ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)";
    ctx.lineWidth = 1;
    ctx.strokeRect(-spec.w / 2 + 0.5, -spec.h / 2 + 0.5, spec.w - 1, spec.h - 1);

    if (spec.label) {
      ctx.fillStyle =
        fs === "polaroid-dark" ? "rgba(255,255,255,0.72)" : "rgba(39,39,42,0.64)";
      ctx.font = `600 ${Math.max(8, Math.round(spec.w * 0.032))}px ui-monospace, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(spec.label, -spec.w / 2 + padSide, -spec.h / 2 + 5);
    }

    photoW = Math.max(16, spec.w - padSide * 2);
    photoH = Math.max(16, spec.h - padTop - padBottom);
    photoOffsetY = (padTop - padBottom) / 2;
  } else if (isGalleryMat) {
    const matPad = Math.max(10, Math.round(Math.min(spec.w, spec.h) * 0.065));
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.16)";
    ctx.shadowBlur = Math.max(8, canvasW * 0.012);
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-spec.w / 2, -spec.h / 2, spec.w, spec.h);
    ctx.restore();

    photoW = Math.max(16, spec.w - matPad * 2);
    photoH = Math.max(16, spec.h - matPad * 2);
  } else if (isOrnate) {
    const framePad = Math.max(12, Math.round(Math.min(spec.w, spec.h) * 0.085));
    const baseHex = fs === "ornate-lilac" ? "#c084ac" : "#88293b";
    const trimHex = "#e7c979";
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = baseHex;
    ctx.fillRect(-spec.w / 2, -spec.h / 2, spec.w, spec.h);
    ctx.restore();
    ctx.strokeStyle = trimHex;
    ctx.lineWidth = Math.max(2, framePad * 0.2);
    ctx.strokeRect(-spec.w / 2 + 4, -spec.h / 2 + 4, spec.w - 8, spec.h - 8);
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 2;
    ctx.strokeRect(-spec.w / 2 + framePad - 2, -spec.h / 2 + framePad - 2, spec.w - (framePad - 2) * 2, spec.h - (framePad - 2) * 2);

    photoW = Math.max(16, spec.w - framePad * 2);
    photoH = Math.max(16, spec.h - framePad * 2);
  } else if (isTornHeart || isTornStar) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.24)";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#faf8f5";
    if (isTornHeart) traceHeartPath(ctx, spec.w * 1.06, spec.h * 1.06);
    else traceStarPath(ctx, spec.w * 1.08, spec.h * 1.08);
    ctx.fill();
    ctx.restore();
    photoW = spec.w * 0.88;
    photoH = spec.h * 0.88;
  }

  ctx.save();
  ctx.translate(0, photoOffsetY);
  const effectiveRadius = isBleed ? 0 : isPolaroid || isGalleryMat || isOrnate ? 2 : cornerRadius;
  if (isTornHeart) {
    traceHeartPath(ctx, photoW, photoH);
  } else if (isTornStar) {
    traceStarPath(ctx, photoW, photoH);
  } else {
    traceRoundedOrArchedPath(ctx, -photoW / 2, -photoH / 2, photoW, photoH, effectiveRadius, isArched);
  }
  ctx.clip();

  if (loadedImg && loadedImg.complete && loadedImg.naturalWidth > 0) {
    drawCoverPhoto(ctx, loadedImg, photoW, photoH, slot);
  } else {
    ctx.fillStyle = fs === "polaroid-dark" ? "#27272a" : "rgba(148, 163, 184, 0.22)";
    ctx.fillRect(-photoW / 2, -photoH / 2, photoW, photoH);

    if (!forExport) {
      const iconSize = Math.max(14, Math.min(30, Math.min(photoW, photoH) * 0.14));
      ctx.strokeStyle = fs === "polaroid-dark" ? "rgba(244,244,245,0.45)" : "rgba(71,85,105,0.55)";
      ctx.lineWidth = Math.max(1.5, iconSize * 0.1);
      ctx.beginPath();
      ctx.arc(0, -iconSize * 0.35, iconSize * 0.85, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-iconSize * 0.35, -iconSize * 0.35);
      ctx.lineTo(iconSize * 0.35, -iconSize * 0.35);
      ctx.moveTo(0, -iconSize * 0.7);
      ctx.lineTo(0, 0);
      ctx.stroke();

      ctx.fillStyle = fs === "polaroid-dark" ? "rgba(244,244,245,0.68)" : "rgba(71,85,105,0.78)";
      ctx.font = `600 ${Math.max(10, Math.round(canvasW * 0.012))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`+ Photo ${spec.index + 1}`, 0, iconSize * 0.95);
    }
  }
  ctx.restore();

  if (isGalleryMat) {
    ctx.strokeStyle = "rgba(15, 23, 42, 0.24)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-photoW / 2, -photoH / 2 + photoOffsetY, photoW, photoH);
  } else if (isGoldHairline || isArched) {
    ctx.save();
    ctx.translate(0, photoOffsetY);
    ctx.strokeStyle = "rgba(202, 162, 74, 0.78)";
    ctx.lineWidth = Math.max(2, canvasW * 0.0025);
    traceRoundedOrArchedPath(ctx, -photoW / 2, -photoH / 2, photoW, photoH, effectiveRadius, isArched);
    ctx.stroke();
    ctx.restore();
  }

  drawSlotAttachment(ctx, spec.attachment, spec.w, spec.h, canvasW, tapeOverrides);

  if (!forExport && (isSelected || isSwapSource)) {
    ctx.strokeStyle = isSwapSource ? "#38bdf8" : "#fb6b6a";
    ctx.lineWidth = Math.max(2.5, canvasW * 0.004);
    ctx.setLineDash(isSwapSource ? [8, 5] : []);
    if (isTornHeart) traceHeartPath(ctx, spec.w, spec.h);
    else if (isTornStar) traceStarPath(ctx, spec.w, spec.h);
    else {
      traceRoundedOrArchedPath(
        ctx,
        -spec.w / 2,
        -spec.h / 2,
        spec.w,
        spec.h,
        isBleed ? 0 : isPolaroid ? 4 : cornerRadius,
        isArched && !isPolaroid
      );
    }
    ctx.stroke();
  }

  ctx.restore();
}
