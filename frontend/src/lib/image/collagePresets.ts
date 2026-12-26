export type AspectRatioId = "1:1" | "4:5" | "9:16" | "16:9" | "2:3" | "3:4";

export interface AspectRatioOption {
  id: AspectRatioId;
  label: string;
  width: number;
  height: number;
  iconW: number;
  iconH: number;
}

export const COLLAGE_ASPECT_RATIOS: ReadonlyArray<AspectRatioOption> = [
  { id: "1:1", label: "1:1", width: 1200, height: 1200, iconW: 20, iconH: 20 },
  { id: "4:5", label: "4:5", width: 1080, height: 1350, iconW: 17, iconH: 21 },
  { id: "9:16", label: "9:16", width: 1080, height: 1920, iconW: 13, iconH: 22 },
  { id: "16:9", label: "16:9", width: 1600, height: 900, iconW: 24, iconH: 14 },
  { id: "2:3", label: "2:3", width: 1000, height: 1500, iconW: 15, iconH: 22 },
  { id: "3:4", label: "3:4", width: 1050, height: 1400, iconW: 16, iconH: 21 },
];

export interface GridSlotRect {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
}

export interface GridLayoutPreset {
  id: string;
  name: string;
  slots: ReadonlyArray<GridSlotRect>;
}

export const COLLAGE_GRIDS: ReadonlyArray<GridLayoutPreset> = [
  {
    id: "2x2",
    name: "2x2 Square",
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  {
    id: "2-cols",
    name: "2 Columns",
    slots: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ],
  },
  {
    id: "2-rows",
    name: "2 Rows",
    slots: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
  },
  {
    id: "3-cols",
    name: "3 Columns",
    slots: [
      { x: 0, y: 0, w: 1 / 3, h: 1 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 1 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 1 },
    ],
  },
  {
    id: "3-rows",
    name: "3 Rows",
    slots: [
      { x: 0, y: 0, w: 1, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 1, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 1, h: 1 / 3 },
    ],
  },
  {
    id: "hero-left-2",
    name: "Hero Left + 2",
    slots: [
      { x: 0, y: 0, w: 0.56, h: 1 },
      { x: 0.56, y: 0, w: 0.44, h: 0.5 },
      { x: 0.56, y: 0.5, w: 0.44, h: 0.5 },
    ],
  },
  {
    id: "hero-right-2",
    name: "2 Left + Hero",
    slots: [
      { x: 0, y: 0, w: 0.44, h: 0.5 },
      { x: 0, y: 0.5, w: 0.44, h: 0.5 },
      { x: 0.44, y: 0, w: 0.56, h: 1 },
    ],
  },
  {
    id: "1-top-2-bot",
    name: "Hero Top + 2",
    slots: [
      { x: 0, y: 0, w: 1, h: 0.55 },
      { x: 0, y: 0.55, w: 0.5, h: 0.45 },
      { x: 0.5, y: 0.55, w: 0.5, h: 0.45 },
    ],
  },
  {
    id: "hero-top-3",
    name: "Hero + 3",
    slots: [
      { x: 0, y: 0, w: 1, h: 0.52 },
      { x: 0, y: 0.52, w: 1 / 3, h: 0.48 },
      { x: 1 / 3, y: 0.52, w: 1 / 3, h: 0.48 },
      { x: 2 / 3, y: 0.52, w: 1 / 3, h: 0.48 },
    ],
  },
  {
    id: "4-strip-v",
    name: "4 Panels",
    slots: [
      { x: 0, y: 0, w: 0.25, h: 1 },
      { x: 0.25, y: 0, w: 0.25, h: 1 },
      { x: 0.5, y: 0, w: 0.25, h: 1 },
      { x: 0.75, y: 0, w: 0.25, h: 1 },
    ],
  },
  {
    id: "masonry-4",
    name: "Staggered 4",
    slots: [
      { x: 0, y: 0, w: 0.58, h: 0.42 },
      { x: 0.58, y: 0, w: 0.42, h: 0.58 },
      { x: 0, y: 0.42, w: 0.58, h: 0.58 },
      { x: 0.58, y: 0.58, w: 0.42, h: 0.42 },
    ],
  },
  {
    id: "bento-2-3",
    name: "2 + 3 Bento",
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 1 / 3 },
      { x: 0.5, y: 1 / 3, w: 0.5, h: 1 / 3 },
      { x: 0.5, y: 2 / 3, w: 0.5, h: 1 / 3 },
    ],
  },
  {
    id: "bento-3-2",
    name: "3 + 2 Bento",
    slots: [
      { x: 0, y: 0, w: 0.5, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 0.5, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 0.5, h: 1 / 3 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  {
    id: "feature-2-3",
    name: "2 Top + 3 Bottom",
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 1 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
    ],
  },
  {
    id: "cross-5",
    name: "Mosaic 5",
    slots: [
      { x: 0, y: 0, w: 0.4, h: 0.5 },
      { x: 0, y: 0.5, w: 0.4, h: 0.5 },
      { x: 0.4, y: 0, w: 0.6, h: 0.36 },
      { x: 0.4, y: 0.36, w: 0.3, h: 0.64 },
      { x: 0.7, y: 0.36, w: 0.3, h: 0.64 },
    ],
  },
  {
    id: "editorial-6",
    name: "Editorial 6",
    slots: [
      { x: 0, y: 0, w: 0.62, h: 0.55 },
      { x: 0.62, y: 0, w: 0.38, h: 0.275 },
      { x: 0.62, y: 0.275, w: 0.38, h: 0.275 },
      { x: 0, y: 0.55, w: 1 / 3, h: 0.45 },
      { x: 1 / 3, y: 0.55, w: 1 / 3, h: 0.45 },
      { x: 2 / 3, y: 0.55, w: 1 / 3, h: 0.45 },
    ],
  },
  {
    id: "3x2",
    name: "3x2 Gallery",
    slots: [
      { x: 0, y: 0, w: 1 / 3, h: 0.5 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 0.5 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 0.5 },
      { x: 0, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 1 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
    ],
  },
  {
    id: "mosaic-7",
    name: "Bento 7",
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.25, h: 0.25 },
      { x: 0.75, y: 0, w: 0.25, h: 0.25 },
      { x: 0.5, y: 0.25, w: 0.5, h: 0.25 },
      { x: 0, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 1 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
    ],
  },
  {
    id: "grid-2x4",
    name: "4x2 Grid 8",
    slots: Array.from({ length: 8 }, (_, i) => ({
      x: (i % 4) / 4,
      y: Math.floor(i / 4) / 2,
      w: 0.25,
      h: 0.5,
    })),
  },
  {
    id: "3x3",
    name: "3x3 Classic",
    slots: Array.from({ length: 9 }, (_, i) => ({
      x: (i % 3) / 3,
      y: Math.floor(i / 3) / 3,
      w: 1 / 3,
      h: 1 / 3,
    })),
  },
];

export type TemplateSlotFrameStyle =
  | "clean"
  | "bleed"
  | "polaroid-light"
  | "polaroid-dark"
  | "polaroid-cream"
  | "gallery-mat"
  | "gold-hairline"
  | "arched"
  | "ornate-lilac"
  | "ornate-crimson"
  | "torn-heart"
  | "torn-star";

export type TemplateAttachment =
  | "none"
  | "washi-cream"
  | "washi-kraft"
  | "washi-gingham"
  | "tape-before"
  | "tape-after"
  | "pin-gold"
  | "pin-coral";

export type TemplateTexture =
  | "paper"
  | "kraft"
  | "peach-kraft"
  | "chalkboard"
  | "linen"
  | "film-noir"
  | "gradient-warm"
  | "editorial"
  | "silk"
  | "midnight";

export type TemplateMotif =
  | "memories-scrapbook"
  | "before-after"
  | "ticket-scrapbook"
  | "chalkboard-party"
  | "search-bar"
  | "camcorder-rec"
  | "gingham-picnic"
  | "style-sidebar"
  | "airmail-postcard"
  | "film-sprockets"
  | "gold-filigree"
  | "museum-border"
  | "travel-stamp"
  | "none";

export interface TemplateSlotSpec {
  cx: number; // center x (0..1)
  cy: number; // center y (0..1)
  w: number;  // normalized width
  h: number;  // normalized height
  rotateDeg: number;
  frameStyle: TemplateSlotFrameStyle;
  attachment?: TemplateAttachment;
  label?: string;
}

export interface CollageTemplatePreset {
  id: string;
  name: string;
  subtitle: string;
  defaultBg: string;
  secondaryBg: string;
  texture: TemplateTexture;
  motif: TemplateMotif;
  defaultCaption: string;
  defaultSubCaption?: string;
  accentColor: string;
  captionBox: {
    cx: number;
    cy: number;
    w: number;
    h: number;
    variant:
      | "sunburst"
      | "ribbon"
      | "editorial"
      | "plaque"
      | "search-pill"
      | "outfit-pill"
      | "recap-stack"
      | "day-in-life"
      | "birthday-script"
      | "summer-serif"
      | "clean";
  } | null;
  slots: ReadonlyArray<TemplateSlotSpec>;
}

export const COLLAGE_TEMPLATES: ReadonlyArray<CollageTemplatePreset> = [
  {
    id: "before-after-kraft",
    name: "Before & After",
    subtitle: "Textured Peach Paper & Arrow",
    defaultBg: "#e99e7d",
    secondaryBg: "#f2cfc0",
    texture: "peach-kraft",
    motif: "before-after",
    defaultCaption: "Before",
    defaultSubCaption: "After",
    accentColor: "#18181b",
    captionBox: null,
    slots: [
      {
        cx: 0.305,
        cy: 0.50,
        w: 0.39,
        h: 0.58,
        rotateDeg: 3.5,
        frameStyle: "polaroid-cream",
        attachment: "tape-before",
      },
      {
        cx: 0.695,
        cy: 0.52,
        w: 0.39,
        h: 0.58,
        rotateDeg: 3.5,
        frameStyle: "polaroid-cream",
        attachment: "tape-after",
      },
    ],
  },
  {
    id: "memories-tickets",
    name: "Memories Pop Tickets",
    subtitle: "Stubs, Tape & Pressed Daisy",
    defaultBg: "#f2efe9",
    secondaryBg: "#e8e3da",
    texture: "paper",
    motif: "ticket-scrapbook",
    defaultCaption: "memories pop",
    defaultSubCaption: "Your favorite way to make",
    accentColor: "#1e1b18",
    captionBox: null,
    slots: [
      {
        cx: 0.45,
        cy: 0.24,
        w: 0.34,
        h: 0.25,
        rotateDeg: -10,
        frameStyle: "clean",
      },
      {
        cx: 0.48,
        cy: 0.44,
        w: 0.34,
        h: 0.25,
        rotateDeg: -10,
        frameStyle: "clean",
      },
      {
        cx: 0.23,
        cy: 0.68,
        w: 0.36,
        h: 0.40,
        rotateDeg: -11,
        frameStyle: "polaroid-cream",
        attachment: "washi-kraft",
      },
      {
        cx: 0.78,
        cy: 0.72,
        w: 0.36,
        h: 0.42,
        rotateDeg: -10,
        frameStyle: "polaroid-dark",
      },
    ],
  },
  {
    id: "chalkboard-birthday",
    name: "Birthday Chalkboard",
    subtitle: "White Chalk Doodles & 8 Prints",
    defaultBg: "#1b1c1f",
    secondaryBg: "#121316",
    texture: "chalkboard",
    motif: "chalkboard-party",
    defaultCaption: "Happy Birthday",
    defaultSubCaption: "Wishing you joy and brightness!",
    accentColor: "#f8fafc",
    captionBox: { cx: 0.50, cy: 0.48, w: 0.72, h: 0.22, variant: "birthday-script" },
    slots: [
      { cx: 0.16, cy: 0.15, w: 0.27, h: 0.25, rotateDeg: -12, frameStyle: "polaroid-light" },
      { cx: 0.49, cy: 0.14, w: 0.29, h: 0.26, rotateDeg: 2, frameStyle: "polaroid-light" },
      { cx: 0.83, cy: 0.14, w: 0.28, h: 0.26, rotateDeg: 9, frameStyle: "polaroid-light" },
      { cx: 0.15, cy: 0.48, w: 0.25, h: 0.29, rotateDeg: -7, frameStyle: "polaroid-light" },
      { cx: 0.84, cy: 0.44, w: 0.27, h: 0.26, rotateDeg: 11, frameStyle: "polaroid-light" },
      { cx: 0.22, cy: 0.81, w: 0.32, h: 0.28, rotateDeg: -9, frameStyle: "polaroid-light" },
      { cx: 0.58, cy: 0.84, w: 0.31, h: 0.27, rotateDeg: 7, frameStyle: "polaroid-light" },
      { cx: 0.86, cy: 0.79, w: 0.24, h: 0.24, rotateDeg: -5, frameStyle: "polaroid-light" },
    ],
  },
  {
    id: "picnic-search-dump",
    name: "Photo Dump Search",
    subtitle: "6-Grid + Clean Search Bar Pill",
    defaultBg: "#f5f5f4",
    secondaryBg: "#e7e5e4",
    texture: "paper",
    motif: "search-bar",
    defaultCaption: "June Picnic Photo Dump",
    defaultSubCaption: "WEEKEND ARCHIVE",
    accentColor: "#18181b",
    captionBox: { cx: 0.50, cy: 0.88, w: 0.74, h: 0.085, variant: "search-pill" },
    slots: [
      { cx: 1 / 6, cy: 0.25, w: 1 / 3, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.50, cy: 0.25, w: 1 / 3, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 5 / 6, cy: 0.25, w: 1 / 3, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 1 / 6, cy: 0.75, w: 1 / 3, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.50, cy: 0.75, w: 1 / 3, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 5 / 6, cy: 0.75, w: 1 / 3, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
    ],
  },
  {
    id: "gingham-scrapbook",
    name: "Gingham Picnic Frame",
    subtitle: "Vintage Frames + Heart & Star Cutouts",
    defaultBg: "#8ba465",
    secondaryBg: "#6a8347",
    texture: "linen",
    motif: "gingham-picnic",
    defaultCaption: "Photo Collage",
    defaultSubCaption: "Sunny Picnic",
    accentColor: "#fffbeb",
    captionBox: { cx: 0.54, cy: 0.54, w: 0.40, h: 0.14, variant: "sunburst" },
    slots: [
      { cx: 0.50, cy: 0.50, w: 0.96, h: 0.92, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.29, cy: 0.30, w: 0.38, h: 0.39, rotateDeg: -1, frameStyle: "ornate-lilac" },
      { cx: 0.72, cy: 0.27, w: 0.31, h: 0.26, rotateDeg: 6, frameStyle: "torn-heart", attachment: "washi-gingham" },
      { cx: 0.25, cy: 0.67, w: 0.33, h: 0.28, rotateDeg: -8, frameStyle: "torn-star", attachment: "washi-gingham" },
      { cx: 0.65, cy: 0.78, w: 0.49, h: 0.30, rotateDeg: 0, frameStyle: "ornate-crimson" },
    ],
  },
  {
    id: "monthly-recap-4",
    name: "Monthly Recap",
    subtitle: "4-Quad + Bold Stacked Type",
    defaultBg: "#18181b",
    secondaryBg: "#09090b",
    texture: "editorial",
    motif: "none",
    defaultCaption: "AUG UST",
    defaultSubCaption: "recap",
    accentColor: "#fef08a",
    captionBox: { cx: 0.50, cy: 0.49, w: 0.66, h: 0.34, variant: "recap-stack" },
    slots: [
      { cx: 0.25, cy: 0.25, w: 0.50, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.75, cy: 0.25, w: 0.50, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.25, cy: 0.75, w: 0.50, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.75, cy: 0.75, w: 0.50, h: 0.50, rotateDeg: 0, frameStyle: "bleed" },
    ],
  },
  {
    id: "outfit-check-6",
    name: "Outfit Check Lookbook",
    subtitle: "Staggered 6 Grid + Pill Tag",
    defaultBg: "#f6f3ec",
    secondaryBg: "#eae4d8",
    texture: "paper",
    motif: "none",
    defaultCaption: "OUTFIT CHECK",
    defaultSubCaption: "DAILY LOOKBOOK",
    accentColor: "#3f3f46",
    captionBox: { cx: 0.50, cy: 0.87, w: 0.66, h: 0.065, variant: "outfit-pill" },
    slots: [
      { cx: 0.27, cy: 0.21, w: 0.44, h: 0.35, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.73, cy: 0.13, w: 0.44, h: 0.19, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.73, cy: 0.43, w: 0.44, h: 0.36, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.27, cy: 0.58, w: 0.44, h: 0.35, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.27, cy: 0.87, w: 0.44, h: 0.19, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.73, cy: 0.79, w: 0.44, h: 0.33, rotateDeg: 0, frameStyle: "clean" },
    ],
  },
  {
    id: "camcorder-rec-hud",
    name: "Camcorder ● REC",
    subtitle: "Viewfinder Focus Box + Timecode",
    defaultBg: "#09090b",
    secondaryBg: "#000000",
    texture: "film-noir",
    motif: "camcorder-rec",
    defaultCaption: "30th birthday",
    defaultSubCaption: "1:06:00",
    accentColor: "#fde047",
    captionBox: { cx: 0.36, cy: 0.21, w: 0.56, h: 0.09, variant: "clean" },
    slots: [
      { cx: 0.50, cy: 0.55, w: 0.86, h: 0.68, rotateDeg: 0, frameStyle: "clean" },
    ],
  },
  {
    id: "style-made-simple",
    name: "Style Made Simple",
    subtitle: "Left 5-Reel + Black Editorial",
    defaultBg: "#0b0b0d",
    secondaryBg: "#18181b",
    texture: "midnight",
    motif: "style-sidebar",
    defaultCaption: "STYLE MADE SIMPLE",
    defaultSubCaption: "Curated Styles for Your Most Confident Self",
    accentColor: "#ffffff",
    captionBox: null,
    slots: [
      { cx: 0.26, cy: 0.12, w: 0.40, h: 0.165, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.26, cy: 0.31, w: 0.40, h: 0.165, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.26, cy: 0.50, w: 0.40, h: 0.165, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.26, cy: 0.69, w: 0.40, h: 0.165, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.26, cy: 0.88, w: 0.40, h: 0.165, rotateDeg: 0, frameStyle: "clean" },
    ],
  },
  {
    id: "day-in-my-life",
    name: "A Day In My Life",
    subtitle: "Vlog Cover Editorial Typography",
    defaultBg: "#1c1917",
    secondaryBg: "#0c0a09",
    texture: "editorial",
    motif: "none",
    defaultCaption: "a day in my life",
    defaultSubCaption: "Daily Vlog • Ep. 01",
    accentColor: "#fef3c7",
    captionBox: { cx: 0.50, cy: 0.52, w: 0.76, h: 0.44, variant: "day-in-life" },
    slots: [
      { cx: 0.50, cy: 0.50, w: 1.0, h: 1.0, rotateDeg: 0, frameStyle: "bleed" },
    ],
  },
  {
    id: "summer-days-grid",
    name: "Summer Days 6-Grid",
    subtitle: "Seamless Coastal Grid + Serif",
    defaultBg: "#f8fafc",
    secondaryBg: "#e2e8f0",
    texture: "editorial",
    motif: "none",
    defaultCaption: "SUMMER",
    defaultSubCaption: "days",
    accentColor: "#ffffff",
    captionBox: { cx: 0.50, cy: 0.42, w: 0.72, h: 0.22, variant: "summer-serif" },
    slots: [
      { cx: 0.25, cy: 1 / 6, w: 0.50, h: 1 / 3, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.75, cy: 1 / 6, w: 0.50, h: 1 / 3, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.25, cy: 0.50, w: 0.50, h: 1 / 3, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.75, cy: 0.50, w: 0.50, h: 1 / 3, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.25, cy: 5 / 6, w: 0.50, h: 1 / 3, rotateDeg: 0, frameStyle: "bleed" },
      { cx: 0.75, cy: 5 / 6, w: 0.50, h: 1 / 3, rotateDeg: 0, frameStyle: "bleed" },
    ],
  },
  {
    id: "our-memories",
    name: "Our Memories Classic",
    subtitle: "Scrapbook Polaroid & Sunburst",
    defaultBg: "#f2efe9",
    secondaryBg: "#e7e1d6",
    texture: "paper",
    motif: "memories-scrapbook",
    defaultCaption: "Our memories",
    defaultSubCaption: "COLLAGE • STUDIO EDITION",
    accentColor: "#1c1917",
    captionBox: { cx: 0.72, cy: 0.62, w: 0.44, h: 0.22, variant: "sunburst" },
    slots: [
      { cx: 0.28, cy: 0.22, w: 0.48, h: 0.36, rotateDeg: 0, frameStyle: "clean" },
      {
        cx: 0.72,
        cy: 0.28,
        w: 0.43,
        h: 0.44,
        rotateDeg: 5,
        frameStyle: "polaroid-dark",
        attachment: "washi-cream",
        label: "PICCOLLAGE",
      },
      {
        cx: 0.27,
        cy: 0.56,
        w: 0.44,
        h: 0.30,
        rotateDeg: -2,
        frameStyle: "polaroid-light",
        attachment: "washi-kraft",
      },
      { cx: 0.72, cy: 0.85, w: 0.44, h: 0.22, rotateDeg: 0, frameStyle: "clean" },
    ],
  },
  {
    id: "film-noir-strip",
    name: "35mm Kodak Reel",
    subtitle: "Authentic Cinema Strip",
    defaultBg: "#141418",
    secondaryBg: "#0c0c0f",
    texture: "film-noir",
    motif: "film-sprockets",
    defaultCaption: "SCENE 01 • MEMORIES",
    defaultSubCaption: "PORTRA 400 • 35MM",
    accentColor: "#f59e0b",
    captionBox: { cx: 0.5, cy: 0.935, w: 0.76, h: 0.07, variant: "clean" },
    slots: [
      { cx: 0.5, cy: 0.205, w: 0.72, h: 0.23, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.5, cy: 0.485, w: 0.72, h: 0.23, rotateDeg: 0, frameStyle: "clean" },
      { cx: 0.5, cy: 0.765, w: 0.72, h: 0.23, rotateDeg: 0, frameStyle: "clean" },
    ],
  },
  {
    id: "vintage-postcard",
    name: "Vintage Postcard",
    subtitle: "Airmail Stamp & Ink",
    defaultBg: "#f4ecdc",
    secondaryBg: "#eadec8",
    texture: "paper",
    motif: "airmail-postcard",
    defaultCaption: "Wish you were here",
    defaultSubCaption: "PAR AVION • POSTCARD",
    accentColor: "#292524",
    captionBox: { cx: 0.68, cy: 0.83, w: 0.50, h: 0.14, variant: "sunburst" },
    slots: [
      {
        cx: 0.33,
        cy: 0.38,
        w: 0.48,
        h: 0.52,
        rotateDeg: -3,
        frameStyle: "polaroid-cream",
        attachment: "washi-kraft",
        label: "TRIP LOG",
      },
      {
        cx: 0.70,
        cy: 0.50,
        w: 0.40,
        h: 0.40,
        rotateDeg: 4,
        frameStyle: "polaroid-light",
        attachment: "pin-coral",
      },
    ],
  },
  {
    id: "wedding-keepsake",
    name: "Wedding Keepsake",
    subtitle: "Ivory Silk & Gold Foil",
    defaultBg: "#faf7f2",
    secondaryBg: "#f2ece1",
    texture: "silk",
    motif: "gold-filigree",
    defaultCaption: "Forever & Always",
    defaultSubCaption: "CELEBRATION KEEPSAKE",
    accentColor: "#92400e",
    captionBox: { cx: 0.5, cy: 0.87, w: 0.72, h: 0.12, variant: "editorial" },
    slots: [
      { cx: 0.5, cy: 0.33, w: 0.44, h: 0.46, rotateDeg: 0, frameStyle: "arched" },
      { cx: 0.21, cy: 0.56, w: 0.26, h: 0.34, rotateDeg: 0, frameStyle: "gold-hairline" },
      { cx: 0.79, cy: 0.56, w: 0.26, h: 0.34, rotateDeg: 0, frameStyle: "gold-hairline" },
    ],
  },
  {
    id: "scrapbook-4",
    name: "Bluebell Pinboard",
    subtitle: "Pinned 4-Card Corkboard",
    defaultBg: "#7ea1d5",
    secondaryBg: "#6a90c8",
    texture: "linen",
    motif: "none",
    defaultCaption: "Best Days",
    defaultSubCaption: "PINBOARD",
    accentColor: "#1e293b",
    captionBox: { cx: 0.5, cy: 0.50, w: 0.38, h: 0.13, variant: "ribbon" },
    slots: [
      { cx: 0.27, cy: 0.27, w: 0.39, h: 0.39, rotateDeg: -2.5, frameStyle: "polaroid-light", attachment: "pin-coral" },
      { cx: 0.73, cy: 0.27, w: 0.39, h: 0.39, rotateDeg: 2.5, frameStyle: "polaroid-light", attachment: "pin-gold" },
      { cx: 0.27, cy: 0.73, w: 0.39, h: 0.39, rotateDeg: 2, frameStyle: "polaroid-light", attachment: "pin-gold" },
      { cx: 0.73, cy: 0.73, w: 0.39, h: 0.39, rotateDeg: -2.5, frameStyle: "polaroid-light", attachment: "pin-coral" },
    ],
  },
];

export const COLLAGE_BG_PALETTE: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: "#e99e7d", label: "Peach Kraft" },
  { hex: "#f2efe9", label: "Warm Paper" },
  { hex: "#7ea1d5", label: "Periwinkle Blue" },
  { hex: "#ffffff", label: "Crisp White" },
  { hex: "#1b1c1f", label: "Chalkboard Dark" },
  { hex: "#000000", label: "Pure Black" },
  { hex: "#e8dfd5", label: "Sand Linen" },
  { hex: "#fde2e4", label: "Blush Pastel" },
  { hex: "#d8e2dc", label: "Sage Mist" },
  { hex: "#faf7f2", label: "Ivory Silk" },
  { hex: "#fb6b6a", label: "EditsHub Coral" },
];
