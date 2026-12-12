export type FrameStyleId =
  | "none"
  | "classic"
  | "polaroid"
  | "cinema"
  | "gold"
  | "neon"
  | "film"
  | "vintage"
  | "rose"
  | "ivory"
  | "pastel"
  | "cyber"
  | "wood"
  | "royal"
  | "dotted"
  | "museum"
  | "rose-garden"
  | "sapphire-bevel"
  | "sunburst-gold"
  | "gold-baroque"
  | "royal-oval"
  | "royal-arch"
  | "mahogany-carved"
  | "lavender-pop";

export interface FrameInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const FRAME_STYLES: ReadonlyArray<{
  id: FrameStyleId;
  name: string;
  desc: string;
  swatch: string;
}> = [
  { id: "none", name: "No Frame", desc: "Borderless canvas", swatch: "transparent" },
  { id: "rose-garden", name: "Rose Floral Wreath", desc: "Lush pink roses & leaves", swatch: "linear-gradient(135deg,#fbcfe8,#86efac)" },
  { id: "gold-baroque", name: "Baroque Carved Gold", desc: "3D sculpted gold scrolls", swatch: "linear-gradient(135deg,#fef08a,#b45309)" },
  { id: "royal-oval", name: "Gold Oval Medallion", desc: "Heirloom cameo gold frame", swatch: "radial-gradient(circle,#fffbeb 35%,#ca8a04 100%)" },
  { id: "royal-arch", name: "Ornate Crest Mirror", desc: "Carved baroque mirror rim", swatch: "linear-gradient(135deg,#fde047,#a16207)" },
  { id: "sapphire-bevel", name: "Sapphire Metallic", desc: "Brushed steel-blue bevel", swatch: "linear-gradient(135deg,#e0f2fe,#3b82f6)" },
  { id: "sunburst-gold", name: "Amber Sunburst", desc: "Radiant carved gold leaf", swatch: "linear-gradient(135deg,#fef9c3,#ea580c)" },
  { id: "mahogany-carved", name: "Carved Mahogany", desc: "Embossed antique wood", swatch: "linear-gradient(135deg,#7c2d12,#2a0e05)" },
  { id: "lavender-pop", name: "Lavender 3D Bevel", desc: "Architectural pastel trim", swatch: "linear-gradient(135deg,#e9d5ff,#a855f7)" },
  { id: "classic", name: "Classic White", desc: "Clean gallery border", swatch: "#ffffff" },
  { id: "polaroid", name: "Polaroid", desc: "Wide bottom caption", swatch: "#faf8f3" },
  { id: "cinema", name: "Cinema Matte", desc: "Dark studio border", swatch: "#14161f" },
  { id: "gold", name: "Gold Luxury", desc: "Double metallic gold", swatch: "#d4af37" },
  { id: "neon", name: "Coral Glow", desc: "Glowing coral frame", swatch: "#fb6b6a" },
  { id: "film", name: "Film Strip", desc: "35mm sprocket trim", swatch: "#18181c" },
  { id: "vintage", name: "Vintage Cream", desc: "Sepia antique border", swatch: "#ede3d2" },
  { id: "rose", name: "Rose Romance", desc: "Soft blush love frame", swatch: "#fbe4e8" },
  { id: "ivory", name: "Luxury Ivory", desc: "Champagne gold mat", swatch: "#f7f1e3" },
  { id: "pastel", name: "Pastel Dream", desc: "Soft rainbow gradient", swatch: "linear-gradient(135deg,#fbcfe8,#bfdbfe)" },
  { id: "cyber", name: "Cyber Neon", desc: "Cyan-magenta glow", swatch: "linear-gradient(135deg,#06b6d4,#ec4899)" },
  { id: "wood", name: "Studio Oak", desc: "Warm walnut wood trim", swatch: "#6b4423" },
  { id: "royal", name: "Royal Velvet", desc: "Burgundy & gold corners", swatch: "#4c1224" },
  { id: "dotted", name: "Sticker Stitch", desc: "Dashed coral craft rim", swatch: "#fff5f5" },
  { id: "museum", name: "Museum Mat", desc: "Wide shadow gallery", swatch: "#f3f4f6" },
];

export function getFrameInsets(frame: FrameStyleId, photoW: number, photoH: number): FrameInsets {
  const unit = Math.max(14, Math.round(Math.min(photoW, photoH) * 0.048));
  switch (frame) {
    case "classic":
    case "neon":
    case "pastel":
    case "cyber":
    case "dotted":
    case "lavender-pop":
      return { top: unit, right: unit, bottom: unit, left: unit };
    case "polaroid":
      return { top: unit, right: unit, bottom: Math.round(unit * 3.1), left: unit };
    case "cinema":
    case "vintage":
    case "rose":
    case "sapphire-bevel":
    case "sunburst-gold":
      return { top: Math.round(unit * 1.3), right: Math.round(unit * 1.3), bottom: Math.round(unit * 1.3), left: Math.round(unit * 1.3) };
    case "gold":
    case "ivory":
    case "wood":
    case "royal":
    case "mahogany-carved":
      return { top: Math.round(unit * 1.55), right: Math.round(unit * 1.55), bottom: Math.round(unit * 1.55), left: Math.round(unit * 1.55) };
    case "rose-garden":
    case "gold-baroque":
    case "royal-oval":
    case "royal-arch":
    case "museum":
      return { top: Math.round(unit * 2.0), right: Math.round(unit * 2.0), bottom: Math.round(unit * 2.0), left: Math.round(unit * 2.0) };
    case "film":
      return { top: Math.round(unit * 1.65), right: Math.round(unit * 0.65), bottom: Math.round(unit * 1.65), left: Math.round(unit * 0.65) };
    default:
      return { top: 0, right: 0, bottom: 0, left: 0 };
  }
}

export function clipPhotoViewport(
  ctx: CanvasRenderingContext2D,
  frame: FrameStyleId,
  insets: FrameInsets,
  photoW: number,
  photoH: number
) {
  ctx.beginPath();
  if (frame === "royal-oval") {
    ctx.ellipse(
      insets.left + photoW / 2,
      insets.top + photoH / 2,
      photoW / 2,
      photoH / 2,
      0,
      0,
      Math.PI * 2
    );
  } else if (frame === "royal-arch") {
    const r = Math.min(photoW, photoH) * 0.14;
    ctx.roundRect(insets.left, insets.top, photoW, photoH, r);
  } else {
    ctx.rect(insets.left, insets.top, photoW, photoH);
  }
  ctx.clip();
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function drawMiteredBevel(
  ctx: CanvasRenderingContext2D,
  totalW: number,
  totalH: number,
  insets: FrameInsets,
  topFill: string | CanvasGradient,
  leftFill: string | CanvasGradient,
  rightFill: string | CanvasGradient,
  bottomFill: string | CanvasGradient
) {
  ctx.fillStyle = topFill;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(totalW, 0);
  ctx.lineTo(totalW - insets.right, insets.top);
  ctx.lineTo(insets.left, insets.top);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = leftFill;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(insets.left, insets.top);
  ctx.lineTo(insets.left, totalH - insets.bottom);
  ctx.lineTo(0, totalH);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = rightFill;
  ctx.beginPath();
  ctx.moveTo(totalW, 0);
  ctx.lineTo(totalW, totalH);
  ctx.lineTo(totalW - insets.right, totalH - insets.bottom);
  ctx.lineTo(totalW - insets.right, insets.top);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = bottomFill;
  ctx.beginPath();
  ctx.moveTo(0, totalH);
  ctx.lineTo(insets.left, totalH - insets.bottom);
  ctx.lineTo(totalW - insets.right, totalH - insets.bottom);
  ctx.lineTo(totalW, totalH);
  ctx.closePath();
  ctx.fill();
}

// Botanical serrated leaf with center midrib vein
function drawBotanicalLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  tone: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, -length * 0.25, length, length * 0.25);
  if (tone % 3 === 0) {
    grad.addColorStop(0, "#3f6212");
    grad.addColorStop(0.55, "#65a30d");
    grad.addColorStop(1, "#bef264");
  } else if (tone % 3 === 1) {
    grad.addColorStop(0, "#166534");
    grad.addColorStop(0.55, "#22c55e");
    grad.addColorStop(1, "#bbf7d0");
  } else {
    grad.addColorStop(0, "#14532d");
    grad.addColorStop(0.5, "#4d7c0f");
    grad.addColorStop(1, "#a3e635");
  }

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(length * 0.3, -length * 0.44, length * 0.72, -length * 0.34, length, 0);
  ctx.bezierCurveTo(length * 0.72, length * 0.34, length * 0.3, length * 0.44, 0, 0);
  ctx.fill();

  // Midrib vein
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = Math.max(0.8, length * 0.045);
  ctx.beginPath();
  ctx.moveTo(length * 0.08, 0);
  ctx.lineTo(length * 0.85, 0);
  ctx.stroke();

  ctx.restore();
}

// Soft baby's-breath / tiny blossom filler cluster
function drawBabyBreathCluster(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number) {
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const a = seededRand(seed + i) * Math.PI * 2;
    const dist = r * (0.4 + seededRand(seed + i + 9) * 0.75);
    const bx = x + Math.cos(a) * dist;
    const by = y + Math.sin(a) * dist;
    const br = r * (0.24 + seededRand(seed + i + 3) * 0.14);
    ctx.fillStyle = i % 2 === 0 ? "#ffffff" : "#fff1f2";
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(bx, by, br * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Multi-petal watercolor botanical rose (soft petal gradients, zero rigid rings or "C" strokes)
function drawWatercolorRose(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  seed: number
) {
  const paletteIndex = Math.floor(seededRand(seed * 3.1) * 3);
  const palettes = [
    { deep: "#be185d", mid: "#f472b6", light: "#fbcfe8", rim: "#fff1f2" },
    { deep: "#e11d48", mid: "#fb7185", light: "#fecdd3", rim: "#fff5f7" },
    { deep: "#db2777", mid: "#f9a8d4", light: "#fce7f3", rim: "#ffffff" },
  ];
  const pal = palettes[paletteIndex];

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(seededRand(seed * 7.3) * Math.PI * 2);

  // Soft cast shadow under bloom
  ctx.shadowColor = "rgba(88, 28, 56, 0.24)";
  ctx.shadowBlur = Math.max(4, radius * 0.35);
  ctx.shadowOffsetY = Math.max(1, radius * 0.1);

  // Outer ring of 6 broad overlapping petals
  for (let p = 0; p < 6; p++) {
    const a = (p / 6) * Math.PI * 2 + seededRand(seed + p) * 0.25;
    const px = Math.cos(a) * radius * 0.38;
    const py = Math.sin(a) * radius * 0.38;
    const pr = radius * (0.56 + seededRand(seed + p + 4) * 0.12);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    const pg = ctx.createRadialGradient(pr * 0.2, 0, pr * 0.1, 0, 0, pr);
    pg.addColorStop(0, pal.rim);
    pg.addColorStop(0.55, pal.light);
    pg.addColorStop(1, pal.mid);
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(0, 0, pr * 0.92, pr * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.shadowColor = "transparent";

  // Middle cupped petal whorl (5 petals)
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2 + 0.4;
    const px = Math.cos(a) * radius * 0.22;
    const py = Math.sin(a) * radius * 0.22;
    const pr = radius * 0.42;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a + 0.35);
    const mg = ctx.createRadialGradient(-pr * 0.15, 0, pr * 0.08, 0, 0, pr);
    mg.addColorStop(0, pal.light);
    mg.addColorStop(0.55, pal.mid);
    mg.addColorStop(1, pal.deep);
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(0, 0, pr * 0.88, pr * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Deep velvety center bud with layered soft overlapping cups
  const cg = ctx.createRadialGradient(0, 0, radius * 0.04, 0, 0, radius * 0.36);
  cg.addColorStop(0, pal.deep);
  cg.addColorStop(0.65, pal.mid);
  cg.addColorStop(1, pal.light);
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
  ctx.fill();

  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2 + 0.2;
    ctx.fillStyle = c === 0 ? pal.rim : pal.light;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(
      Math.cos(a) * radius * 0.12,
      Math.sin(a) * radius * 0.12,
      radius * 0.17,
      radius * 0.09,
      a + Math.PI / 2,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  ctx.restore();
}

// Sculpted gold acanthus corner & scroll filigree
function drawBaroqueCornerFiligree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  scale: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(sx, sy);
  ctx.shadowColor = "rgba(69, 26, 3, 0.65)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 1.5;
  ctx.shadowOffsetY = 1.5;

  const goldLeaf = ctx.createLinearGradient(0, 0, scale * 1.8, scale * 1.8);
  goldLeaf.addColorStop(0, "#fef9c3");
  goldLeaf.addColorStop(0.5, "#eab308");
  goldLeaf.addColorStop(1, "#92400e");

  ctx.fillStyle = goldLeaf;
  ctx.strokeStyle = "#78350f";
  ctx.lineWidth = Math.max(1, scale * 0.05);

  // Corner shell fan
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(scale * 1.4, scale * 0.08, scale * 1.7, scale * 0.55);
  ctx.quadraticCurveTo(scale * 0.95, scale * 0.72, scale * 0.68, scale * 0.68);
  ctx.quadraticCurveTo(scale * 0.72, scale * 0.95, scale * 0.55, scale * 1.7);
  ctx.quadraticCurveTo(scale * 0.08, scale * 1.4, 0, 0);
  ctx.fill();
  ctx.stroke();

  // Inner raised scroll pearls
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "#fef08a";
  ctx.beginPath();
  ctx.arc(scale * 0.36, scale * 0.36, scale * 0.16, 0, Math.PI * 2);
  ctx.arc(scale * 0.92, scale * 0.32, scale * 0.11, 0, Math.PI * 2);
  ctx.arc(scale * 0.32, scale * 0.92, scale * 0.11, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawGoldBeadRim(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  w: number,
  h: number,
  beadR: number
) {
  const step = beadR * 2.55;
  const drawBead = (bx: number, by: number) => {
    const g = ctx.createRadialGradient(bx - beadR * 0.3, by - beadR * 0.3, beadR * 0.1, bx, by, beadR);
    g.addColorStop(0, "#fef9c3");
    g.addColorStop(0.6, "#eab308");
    g.addColorStop(1, "#78350f");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, beadR, 0, Math.PI * 2);
    ctx.fill();
  };

  for (let x = left; x <= left + w; x += step) {
    drawBead(x, top);
    drawBead(x, top + h);
  }
  for (let y = top + step; y < top + h; y += step) {
    drawBead(left, y);
    drawBead(left + w, y);
  }
}

export function drawFrameBackdrop(
  ctx: CanvasRenderingContext2D,
  frame: FrameStyleId,
  totalW: number,
  totalH: number,
  insets: FrameInsets
) {
  if (frame === "none") return;

  if (frame === "classic" || frame === "dotted") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "rose-garden") {
    // Soft warm ivory gallery mat under botanical roses
    ctx.fillStyle = "#fcfaf7";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "polaroid") {
    ctx.fillStyle = "#faf8f3";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "vintage") {
    ctx.fillStyle = "#ede3d2";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "rose") {
    ctx.fillStyle = "#fbe4e8";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "ivory") {
    ctx.fillStyle = "#f7f1e3";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "museum") {
    ctx.fillStyle = "#f4f4f6";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "wood") {
    ctx.fillStyle = "#5c3a21";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "royal") {
    ctx.fillStyle = "#4c1224";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "sapphire-bevel") {
    const topG = ctx.createLinearGradient(0, 0, 0, insets.top);
    topG.addColorStop(0, "#eff6ff");
    topG.addColorStop(0.35, "#93c5fd");
    topG.addColorStop(0.8, "#3b82f6");
    topG.addColorStop(1, "#1e40af");

    const leftG = ctx.createLinearGradient(0, 0, insets.left, 0);
    leftG.addColorStop(0, "#dbeafe");
    leftG.addColorStop(0.5, "#60a5fa");
    leftG.addColorStop(1, "#1d4ed8");

    const rightG = ctx.createLinearGradient(totalW - insets.right, 0, totalW, 0);
    rightG.addColorStop(0, "#1e3a8a");
    rightG.addColorStop(0.5, "#3b82f6");
    rightG.addColorStop(1, "#bfdbfe");

    const botG = ctx.createLinearGradient(0, totalH - insets.bottom, 0, totalH);
    botG.addColorStop(0, "#1e3a8a");
    botG.addColorStop(0.45, "#2563eb");
    botG.addColorStop(1, "#93c5fd");

    drawMiteredBevel(ctx, totalW, totalH, insets, topG, leftG, rightG, botG);
  } else if (frame === "lavender-pop") {
    drawMiteredBevel(ctx, totalW, totalH, insets, "#f3e8ff", "#d8b4fe", "#c084fc", "#a855f7");
  } else if (frame === "sunburst-gold") {
    const topG = ctx.createLinearGradient(0, 0, totalW, insets.top * 2);
    topG.addColorStop(0, "#fef9c3");
    topG.addColorStop(0.45, "#facc15");
    topG.addColorStop(1, "#d97706");

    const sideG = ctx.createLinearGradient(0, 0, 0, totalH);
    sideG.addColorStop(0, "#fef08a");
    sideG.addColorStop(0.5, "#eab308");
    sideG.addColorStop(1, "#b45309");

    drawMiteredBevel(ctx, totalW, totalH, insets, topG, sideG, "#b45309", "#92400e");
  } else if (frame === "gold-baroque" || frame === "royal-oval" || frame === "royal-arch") {
    const gTop = ctx.createLinearGradient(0, 0, 0, insets.top);
    gTop.addColorStop(0, "#92400e");
    gTop.addColorStop(0.28, "#fef08a");
    gTop.addColorStop(0.6, "#eab308");
    gTop.addColorStop(1, "#713f12");

    const gLeft = ctx.createLinearGradient(0, 0, insets.left, 0);
    gLeft.addColorStop(0, "#78350f");
    gLeft.addColorStop(0.32, "#fde047");
    gLeft.addColorStop(0.7, "#ca8a04");
    gLeft.addColorStop(1, "#713f12");

    const gRight = ctx.createLinearGradient(totalW - insets.right, 0, totalW, 0);
    gRight.addColorStop(0, "#713f12");
    gRight.addColorStop(0.45, "#b45309");
    gRight.addColorStop(0.8, "#facc15");
    gRight.addColorStop(1, "#78350f");

    const gBot = ctx.createLinearGradient(0, totalH - insets.bottom, 0, totalH);
    gBot.addColorStop(0, "#713f12");
    gBot.addColorStop(0.45, "#a16207");
    gBot.addColorStop(0.8, "#eab308");
    gBot.addColorStop(1, "#78350f");

    drawMiteredBevel(ctx, totalW, totalH, insets, gTop, gLeft, gRight, gBot);

    if (frame === "royal-oval" || frame === "royal-arch") {
      const spandrel = ctx.createRadialGradient(
        totalW / 2,
        totalH / 2,
        Math.min(totalW, totalH) * 0.25,
        totalW / 2,
        totalH / 2,
        Math.max(totalW, totalH) * 0.65
      );
      spandrel.addColorStop(0, "#29221c");
      spandrel.addColorStop(1, "#120e0b");
      ctx.fillStyle = spandrel;
      ctx.fillRect(insets.left * 0.42, insets.top * 0.42, totalW - insets.left * 0.84, totalH - insets.top * 0.84);
    }
  } else if (frame === "mahogany-carved") {
    const mTop = ctx.createLinearGradient(0, 0, 0, insets.top);
    mTop.addColorStop(0, "#431407");
    mTop.addColorStop(0.4, "#9a3412");
    mTop.addColorStop(1, "#2a0c04");

    const mSide = ctx.createLinearGradient(0, 0, insets.left, 0);
    mSide.addColorStop(0, "#2a0c04");
    mSide.addColorStop(0.45, "#7c2d12");
    mSide.addColorStop(1, "#1f0802");

    drawMiteredBevel(ctx, totalW, totalH, insets, mTop, mSide, "#3b1106", "#250a03");
  } else if (frame === "pastel") {
    const grad = ctx.createLinearGradient(0, 0, totalW, totalH);
    grad.addColorStop(0, "#fbcfe8");
    grad.addColorStop(0.5, "#fde68a");
    grad.addColorStop(1, "#bae6fd");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "cyber") {
    const grad = ctx.createLinearGradient(0, 0, totalW, totalH);
    grad.addColorStop(0, "#06b6d4");
    grad.addColorStop(0.5, "#6366f1");
    grad.addColorStop(1, "#ec4899");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "cinema" || frame === "gold" || frame === "film") {
    ctx.fillStyle = "#14161f";
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (frame === "neon") {
    ctx.fillStyle = "#09090b";
    ctx.fillRect(0, 0, totalW, totalH);
  }
}

export function drawFrameDecoration(
  ctx: CanvasRenderingContext2D,
  frame: FrameStyleId,
  totalW: number,
  totalH: number,
  insets: FrameInsets,
  photoW: number,
  photoH: number
) {
  if (frame === "none") return;

  if (frame === "classic" || frame === "polaroid") {
    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = Math.max(2, Math.round(Math.min(totalW, totalH) * 0.003));
    ctx.strokeRect(
      insets.left - ctx.lineWidth / 2,
      insets.top - ctx.lineWidth / 2,
      photoW + ctx.lineWidth,
      photoH + ctx.lineWidth
    );
  } else if (frame === "cinema") {
    ctx.strokeStyle = "#3f3f46";
    ctx.lineWidth = 2;
    ctx.strokeRect(insets.left - 1, insets.top - 1, photoW + 2, photoH + 2);
  } else if (frame === "gold" || frame === "ivory") {
    const outerPad = Math.max(4, Math.round(insets.left * 0.35));
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = Math.max(3, Math.round(insets.left * 0.2));
    ctx.strokeRect(outerPad, outerPad, totalW - outerPad * 2, totalH - outerPad * 2);
    ctx.strokeStyle = frame === "ivory" ? "#b48b26" : "#f3d573";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(insets.left - 2, insets.top - 2, photoW + 4, photoH + 4);
  } else if (frame === "vintage") {
    const pad = Math.max(4, Math.round(insets.left * 0.38));
    ctx.strokeStyle = "#8c6d46";
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, totalW - pad * 2, totalH - pad * 2);
    ctx.strokeStyle = "#b59b78";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(insets.left - 2, insets.top - 2, photoW + 4, photoH + 4);
  } else if (frame === "rose") {
    const pad = Math.max(4, Math.round(insets.left * 0.36));
    ctx.strokeStyle = "#e11d48";
    ctx.lineWidth = 2;
    ctx.strokeRect(pad, pad, totalW - pad * 2, totalH - pad * 2);
    ctx.strokeStyle = "#fda4af";
    ctx.lineWidth = 2;
    ctx.strokeRect(insets.left - 2, insets.top - 2, photoW + 4, photoH + 4);
  } else if (frame === "wood") {
    const outerPad = Math.max(4, Math.round(insets.left * 0.32));
    ctx.strokeStyle = "#8b5a2b";
    ctx.lineWidth = Math.max(3, Math.round(insets.left * 0.22));
    ctx.strokeRect(outerPad, outerPad, totalW - outerPad * 2, totalH - outerPad * 2);
    ctx.strokeStyle = "#d6b287";
    ctx.lineWidth = 2;
    ctx.strokeRect(insets.left - 2, insets.top - 2, photoW + 4, photoH + 4);
  } else if (frame === "royal") {
    const pad = Math.max(5, Math.round(insets.left * 0.38));
    ctx.strokeStyle = "#e5c158";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(pad, pad, totalW - pad * 2, totalH - pad * 2);
    ctx.strokeRect(insets.left - 2, insets.top - 2, photoW + 4, photoH + 4);
    const arm = Math.max(12, Math.round(insets.left * 0.9));
    ctx.fillStyle = "#e5c158";
    ctx.fillRect(pad - 2, pad - 2, arm, 4);
    ctx.fillRect(pad - 2, pad - 2, 4, arm);
    ctx.fillRect(totalW - pad - arm + 2, pad - 2, arm, 4);
    ctx.fillRect(totalW - pad - 2, pad - 2, 4, arm);
    ctx.fillRect(pad - 2, totalH - pad - 2, arm, 4);
    ctx.fillRect(pad - 2, totalH - pad - arm + 2, 4, arm);
    ctx.fillRect(totalW - pad - arm + 2, totalH - pad - 2, arm, 4);
    ctx.fillRect(totalW - pad - 2, totalH - pad - arm + 2, 4, arm);
  } else if (frame === "dotted") {
    ctx.save();
    ctx.strokeStyle = "#fb6b6a";
    ctx.lineWidth = Math.max(2, Math.round(insets.left * 0.14));
    ctx.setLineDash([6, 6]);
    const mid = Math.round(insets.left * 0.5);
    ctx.strokeRect(mid, mid, totalW - mid * 2, totalH - mid * 2);
    ctx.restore();
  } else if (frame === "museum") {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = "#d1d5db";
    ctx.lineWidth = 2;
    ctx.strokeRect(insets.left - 1, insets.top - 1, photoW + 2, photoH + 2);
    ctx.restore();
  } else if (frame === "pastel" || frame === "cyber") {
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 2;
    ctx.strokeRect(insets.left - 1, insets.top - 1, photoW + 2, photoH + 2);
  } else if (frame === "neon") {
    ctx.save();
    ctx.strokeStyle = "#fb6b6a";
    ctx.lineWidth = Math.max(3, Math.round(insets.left * 0.25));
    ctx.shadowColor = "rgba(251, 107, 106, 0.7)";
    ctx.shadowBlur = 14;
    ctx.strokeRect(insets.left / 2, insets.top / 2, totalW - insets.left, totalH - insets.top);
    ctx.restore();
  } else if (frame === "film") {
    const holeW = Math.max(8, Math.round(insets.top * 0.42));
    const holeH = Math.max(6, Math.round(insets.top * 0.48));
    const gap = Math.max(14, Math.round(holeW * 1.9));
    ctx.fillStyle = "#f4f4f5";
    for (let x = Math.round(gap * 0.5); x < totalW - holeW; x += gap) {
      const topY = Math.round((insets.top - holeH) / 2);
      const botY = totalH - insets.bottom + Math.round((insets.bottom - holeH) / 2);
      ctx.beginPath();
      ctx.roundRect(x, topY, holeW, holeH, 2);
      ctx.roundRect(x, botY, holeW, holeH, 2);
      ctx.fill();
    }
  } else if (frame === "sapphire-bevel" || frame === "lavender-pop") {
    const isSapphire = frame === "sapphire-bevel";
    ctx.strokeStyle = isSapphire ? "#f8fafc" : "#faf5ff";
    ctx.lineWidth = 2;
    ctx.strokeRect(insets.left * 0.28, insets.top * 0.28, totalW - insets.left * 0.56, totalH - insets.top * 0.56);
    ctx.strokeStyle = isSapphire ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.7)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(insets.left * 0.65, insets.top * 0.65, totalW - insets.left * 1.3, totalH - insets.top * 1.3);
    ctx.strokeStyle = isSapphire ? "#1e3a8a" : "#6b21a8";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(insets.left - 1, insets.top - 1, photoW + 2, photoH + 2);
  } else if (frame === "sunburst-gold") {
    // Embossed gold sunburst notches around rim
    const step = Math.max(14, Math.round(insets.left * 0.48));
    ctx.strokeStyle = "rgba(180, 83, 9, 0.32)";
    ctx.lineWidth = 1.5;
    for (let x = step; x < totalW - step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 3);
      ctx.lineTo(x + step * 0.25, insets.top - 4);
      ctx.moveTo(x, totalH - 3);
      ctx.lineTo(x - step * 0.25, totalH - insets.bottom + 4);
      ctx.stroke();
    }
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 3;
    ctx.strokeRect(insets.left * 0.25, insets.top * 0.25, totalW - insets.left * 0.5, totalH - insets.top * 0.5);
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(insets.left - 2, insets.top - 2, photoW + 4, photoH + 4);
  } else if (frame === "mahogany-carved") {
    const step = Math.max(14, Math.round(insets.left * 0.56));
    const drawRosette = (rx: number, ry: number, rr: number) => {
      const rg = ctx.createRadialGradient(rx - rr * 0.2, ry - rr * 0.2, rr * 0.1, rx, ry, rr);
      rg.addColorStop(0, "#c2410c");
      rg.addColorStop(0.65, "#7c2d12");
      rg.addColorStop(1, "#1f0802");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(253, 186, 116, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    const r = Math.max(4, Math.round(insets.left * 0.22));
    for (let x = insets.left * 0.5; x <= totalW - insets.left * 0.5; x += step) {
      drawRosette(x, insets.top * 0.5, r);
      drawRosette(x, totalH - insets.bottom * 0.5, r);
    }
    for (let y = insets.top + step * 0.6; y <= totalH - insets.bottom - step * 0.6; y += step) {
      drawRosette(insets.left * 0.5, y, r);
      drawRosette(totalW - insets.right * 0.5, y, r);
    }
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.strokeRect(insets.left - 2, insets.top - 2, photoW + 4, photoH + 4);
  } else if (frame === "gold-baroque") {
    const sc = insets.left * 0.68;
    drawBaroqueCornerFiligree(ctx, 4, 4, 1, 1, sc);
    drawBaroqueCornerFiligree(ctx, totalW - 4, 4, -1, 1, sc);
    drawBaroqueCornerFiligree(ctx, 4, totalH - 4, 1, -1, sc);
    drawBaroqueCornerFiligree(ctx, totalW - 4, totalH - 4, -1, -1, sc);

    // Mid-edge baroque crest flourishes
    const midCrest = (x: number, y: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = "#fef08a";
      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, sc * 0.48, sc * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    midCrest(totalW / 2, insets.top * 0.38, 0);
    midCrest(totalW / 2, totalH - insets.bottom * 0.38, 0);
    midCrest(insets.left * 0.38, totalH / 2, Math.PI / 2);
    midCrest(totalW - insets.right * 0.38, totalH / 2, Math.PI / 2);

    const beadR = Math.max(2.2, Math.round(insets.left * 0.095));
    drawGoldBeadRim(ctx, insets.left - 5, insets.top - 5, photoW + 10, photoH + 10, beadR);

    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 2;
    ctx.strokeRect(insets.left - 1, insets.top - 1, photoW + 2, photoH + 2);
  } else if (frame === "royal-oval") {
    const cx = insets.left + photoW / 2;
    const cy = insets.top + photoH / 2;
    const rx = photoW / 2;
    const ry = photoH / 2;
    const ringW = Math.max(12, Math.round(insets.left * 0.56));

    ctx.save();
    const ringGrad = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    ringGrad.addColorStop(0, "#fef9c3");
    ringGrad.addColorStop(0.35, "#eab308");
    ringGrad.addColorStop(0.7, "#a16207");
    ringGrad.addColorStop(1, "#fde047");

    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = ringW;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + ringW * 0.45, ry + ringW * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#fef9c3";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + ringW * 0.8, ry + ringW * 0.8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + 2, ry + 2, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Beaded gold dots around the oval perimeter
    const beadR = Math.max(2, Math.round(ringW * 0.14));
    const count = 48;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const bx = cx + Math.cos(a) * (rx + ringW * 0.45);
      const by = cy + Math.sin(a) * (ry + ringW * 0.45);
      ctx.fillStyle = "#fef9c3";
      ctx.beginPath();
      ctx.arc(bx, by, beadR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (frame === "royal-arch") {
    const r = Math.min(photoW, photoH) * 0.14;
    ctx.save();
    const goldStroke = ctx.createLinearGradient(0, 0, totalW, totalH);
    goldStroke.addColorStop(0, "#fef08a");
    goldStroke.addColorStop(0.5, "#ca8a04");
    goldStroke.addColorStop(1, "#fef08a");

    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = goldStroke;
    ctx.lineWidth = Math.max(6, Math.round(insets.left * 0.34));
    ctx.beginPath();
    ctx.roundRect(insets.left - 3, insets.top - 3, photoW + 6, photoH + 6, r);
    ctx.stroke();

    // Ornate carved top & bottom crest ornaments
    const drawCrest = (mx: number, my: number, flip = 1) => {
      ctx.save();
      ctx.translate(mx, my);
      ctx.scale(1, flip);
      ctx.fillStyle = goldStroke;
      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -insets.top * 0.36);
      ctx.quadraticCurveTo(insets.top * 0.42, -insets.top * 0.14, insets.top * 0.6, insets.top * 0.16);
      ctx.quadraticCurveTo(0, insets.top * 0.04, -insets.top * 0.6, insets.top * 0.16);
      ctx.quadraticCurveTo(-insets.top * 0.42, -insets.top * 0.14, 0, -insets.top * 0.36);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawCrest(totalW / 2, insets.top * 0.48, 1);
    drawCrest(totalW / 2, totalH - insets.bottom * 0.48, -1);

    const sc = insets.left * 0.55;
    drawBaroqueCornerFiligree(ctx, 6, 6, 1, 1, sc);
    drawBaroqueCornerFiligree(ctx, totalW - 6, 6, -1, 1, sc);
    drawBaroqueCornerFiligree(ctx, 6, totalH - 6, 1, -1, sc);
    drawBaroqueCornerFiligree(ctx, totalW - 6, totalH - 6, -1, -1, sc);
    ctx.restore();
  } else if (frame === "rose-garden") {
    // Organic botanical rose wreath overlapping corners and photo rim cleanly
    const baseR = Math.max(9, Math.round(insets.left * 0.44));
    const step = Math.max(12, Math.round(baseR * 1.48));

    // Collect dense perimeter anchor points with gentle organic jitter
    const points: Array<{ x: number; y: number; tangent: number; seed: number }> = [];
    let seed = 1;

    const addEdge = (x1: number, y1: number, x2: number, y2: number, tangent: number) => {
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const count = Math.max(2, Math.round(dist / step));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const jx = (seededRand(seed * 3.7) - 0.5) * baseR * 0.62;
        const jy = (seededRand(seed * 5.3) - 0.5) * baseR * 0.62;
        points.push({
          x: x1 + (x2 - x1) * t + jx,
          y: y1 + (y2 - y1) * t + jy,
          tangent,
          seed: seed++,
        });
      }
    };

    const marginX = insets.left * 0.58;
    const marginY = insets.top * 0.58;
    addEdge(marginX, marginY, totalW - marginX, marginY, 0);
    addEdge(totalW - marginX, marginY, totalW - marginX, totalH - marginY, Math.PI / 2);
    addEdge(totalW - marginX, totalH - marginY, marginX, totalH - marginY, Math.PI);
    addEdge(marginX, totalH - marginY, marginX, marginY, -Math.PI / 2);

    // Layer 1: Foliage leaves around the full wreath
    for (const pt of points) {
      const lLen = baseR * (1.25 + seededRand(pt.seed + 11) * 0.55);
      drawBotanicalLeaf(ctx, pt.x, pt.y, pt.tangent + (seededRand(pt.seed + 2) - 0.5) * 0.9, lLen, pt.seed);
      drawBotanicalLeaf(ctx, pt.x, pt.y, pt.tangent + Math.PI + (seededRand(pt.seed + 5) - 0.5) * 0.9, lLen * 0.92, pt.seed + 1);
    }

    // Layer 2: Tiny white baby's-breath filler blossoms
    for (const pt of points) {
      if (pt.seed % 2 === 0) {
        const bx = pt.x + (seededRand(pt.seed + 17) - 0.5) * baseR * 1.1;
        const by = pt.y + (seededRand(pt.seed + 19) - 0.5) * baseR * 1.1;
        drawBabyBreathCluster(ctx, bx, by, baseR * 0.6, pt.seed);
      }
    }

    // Layer 3: Full multi-petal watercolor roses of organic sizes
    for (const pt of points) {
      const rScale = 0.72 + seededRand(pt.seed * 2.3) * 0.42;
      drawWatercolorRose(ctx, pt.x, pt.y, baseR * rScale, pt.seed);
    }
  }
}
