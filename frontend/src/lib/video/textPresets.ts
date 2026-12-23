export type TextCategoryId =
  | "plain"
  | "styles"
  | "title"
  | "twoline"
  | "caption"
  | "special"
  | "intro";

export type TextAlignMode = "left" | "center" | "right";

export type TextAnimationId = "none" | "fade" | "pop" | "slide-up" | "preset";

export type TextPresetRenderKind =
  | "plain"
  | "creator"
  | "text-box"
  | "pride"
  | "button-pill"
  | "bubble"
  | "retro"
  | "typewriter"
  | "circular"
  | "outline-shadow"
  | "quick-peek"
  | "stencil"
  | "make-it-glow"
  | "statement"
  | "mirror"
  | "bouncing-title"
  | "gliding-title"
  | "funky-title"
  | "modern-title"
  | "fade-zoom"
  | "subtitle"
  | "karaoke"
  | "multiline"
  | "plunging"
  | "lower-split"
  | "lower-block"
  | "lower-minimal"
  | "rapid"
  | "quote"
  | "rating"
  | "credits"
  | "timer"
  | "sale-marquee"
  | "meme"
  | "intro-mirror"
  | "intro-funky"
  | "intro-clean"
  | "intro-taupe"
  | "intro-navy";

export interface TextPresetDefinition {
  id: string;
  category: TextCategoryId;
  label: string;
  renderKind: TextPresetRenderKind;
  hasTransparencyGrid?: boolean;
  defaultContent: string;
  defaultSubtitle?: string;
  hasSubtitle?: boolean;
  hasRating?: boolean;
  hasTimer?: boolean;
  hasLogo?: boolean;
  defaultDuration: number;
  defaultX: number;
  defaultY: number;
  defaultSize: number;
  defaultFontFamily: string;
  defaultBold: boolean;
  defaultItalic?: boolean;
  defaultAlign: TextAlignMode;
  defaultColor: string;
  defaultSecondaryColor?: string;
  defaultBgColor: string | null;
  defaultStrokeColor: string | null;
  defaultStrokeWidth?: number;
  defaultShadowColor?: string | null;
  defaultShadowBlur?: number;
  defaultRating?: number;
  defaultTimerDirection?: "up" | "down";
  defaultTimerSeconds?: number;
  thumbnailCardBg?: string;
}

export interface TextOverlayItem {
  id: string;
  presetId: string;
  renderKind: TextPresetRenderKind;
  content: string;
  subtitle?: string;
  startTime: number;
  endTime: number;
  x: number;
  y: number;
  color: string;
  secondaryColor?: string;
  bgColor: string | null;
  strokeColor: string | null;
  strokeWidth?: number;
  shadowColor?: string | null;
  shadowBlur?: number;
  size: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  align?: TextAlignMode;
  rotation: number;
  opacity: number;
  animation: TextAnimationId;
  animSpeed?: number;
  rating?: number;
  timerDirection?: "up" | "down";
  timerSeconds?: number;
  logoUrl?: string | null;
}

export interface TextOverlayBounds {
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotation: number;
  resizeHandleX: number;
  resizeHandleY: number;
  rotateHandleX: number;
  rotateHandleY: number;
}

export const STUDIO_FONT_OPTIONS = [
  {
    id: "jakarta",
    label: "Modern Sans",
    css: '"Plus Jakarta Sans", Inter, system-ui, sans-serif',
  },
  {
    id: "bangers",
    label: "Creator Comic",
    css: '"Bangers", Impact, sans-serif',
  },
  {
    id: "fredoka",
    label: "Bubble Round",
    css: '"Fredoka", "Trebuchet MS", sans-serif',
  },
  {
    id: "anton",
    label: "Poster Condensed",
    css: '"Anton", Impact, sans-serif',
  },
  {
    id: "playfair",
    label: "Editorial Serif",
    css: '"Playfair Display", Georgia, serif',
  },
  {
    id: "mono",
    label: "Code Mono",
    css: '"JetBrains Mono", "Courier New", monospace',
  },
  {
    id: "oswald",
    label: "Tall Grotesk",
    css: '"Oswald", "Arial Narrow", sans-serif',
  },
  {
    id: "space",
    label: "Tech Display",
    css: '"Space Grotesk", Inter, sans-serif',
  },
];

export const TEXT_CATEGORY_SECTIONS: Array<{
  id: TextCategoryId;
  title: string;
  hasSeeAll?: boolean;
}> = [
  { id: "plain", title: "Plain text" },
  { id: "styles", title: "Text styles", hasSeeAll: true },
  { id: "title", title: "Title" },
  { id: "twoline", title: "Two Line" },
  { id: "caption", title: "Caption" },
  { id: "special", title: "Special" },
  { id: "intro", title: "Intro / Outro" },
];

const SANS = STUDIO_FONT_OPTIONS[0].css;
const BANGERS = STUDIO_FONT_OPTIONS[1].css;
const FREDOKA = STUDIO_FONT_OPTIONS[2].css;
const ANTON = STUDIO_FONT_OPTIONS[3].css;
const PLAYFAIR = STUDIO_FONT_OPTIONS[4].css;
const MONO = STUDIO_FONT_OPTIONS[5].css;
const OSWALD = STUDIO_FONT_OPTIONS[6].css;
const SPACE = STUDIO_FONT_OPTIONS[7].css;

export const TEXT_PRESETS: TextPresetDefinition[] = [
  // 1. Plain text (1)
  {
    id: "plain-text",
    category: "plain",
    label: "Text",
    renderKind: "plain",
    defaultContent: "Text",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 52,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: null,
    defaultStrokeColor: null,
    defaultShadowColor: "rgba(0,0,0,0.45)",
    defaultShadowBlur: 8,
    thumbnailCardBg: "#000000",
  },

  // 2. Text styles (6)
  {
    id: "creator",
    category: "styles",
    label: "Creator",
    renderKind: "creator",
    hasTransparencyGrid: true,
    defaultContent: "CREATOR",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 64,
    defaultFontFamily: BANGERS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: null,
    defaultStrokeColor: "#09090b",
    defaultStrokeWidth: 7,
    defaultShadowColor: "rgba(0,0,0,0.85)",
    defaultShadowBlur: 6,
  },
  {
    id: "text-box",
    category: "styles",
    label: "Text box",
    renderKind: "text-box",
    hasTransparencyGrid: true,
    defaultContent: "Text box",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 48,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: "#000000",
    defaultStrokeColor: null,
  },
  {
    id: "pride",
    category: "styles",
    label: "Pride",
    renderKind: "pride",
    hasTransparencyGrid: true,
    defaultContent: "Pride",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 62,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: null,
    defaultStrokeColor: "#18181b",
    defaultStrokeWidth: 2,
  },
  {
    id: "button",
    category: "styles",
    label: "Button",
    renderKind: "button-pill",
    hasTransparencyGrid: true,
    defaultContent: "Button",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 28,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#111827",
    defaultBgColor: "#ffffff",
    defaultStrokeColor: null,
  },
  {
    id: "bubble",
    category: "styles",
    label: "Bubble",
    renderKind: "bubble",
    hasTransparencyGrid: true,
    defaultContent: "Bubble",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 62,
    defaultFontFamily: FREDOKA,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#bef264",
    defaultSecondaryColor: "#365314",
    defaultBgColor: null,
    defaultStrokeColor: "#1a2e05",
    defaultStrokeWidth: 4,
  },
  {
    id: "retro",
    category: "styles",
    label: "Retro",
    renderKind: "retro",
    hasTransparencyGrid: true,
    defaultContent: "Retro",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 72,
    defaultFontFamily: ANTON,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#27272a",
    defaultBgColor: null,
    defaultStrokeColor: null,
  },

  // 3. Title (7)
  {
    id: "typewriter",
    category: "title",
    label: "Typewriter",
    renderKind: "typewriter",
    defaultContent: "Typewriter",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 44,
    defaultFontFamily: MONO,
    defaultBold: false,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#a855f7",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "circular",
    category: "title",
    label: "Circular",
    renderKind: "circular",
    defaultContent: "Circular",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 46,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#3b82f6",
    defaultBgColor: "#1d4ed8",
    defaultStrokeColor: null,
    thumbnailCardBg: "#09090b",
  },
  {
    id: "outline-shadow",
    category: "title",
    label: "Outline shadow",
    renderKind: "outline-shadow",
    defaultContent: "Outline\nshadow",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 52,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: null,
    defaultStrokeColor: "#000000",
    defaultStrokeWidth: 5,
    defaultShadowColor: "#3f3f46",
    defaultShadowBlur: 4,
    thumbnailCardBg: "#000000",
  },
  {
    id: "quick-peek",
    category: "title",
    label: "Quick Peek",
    renderKind: "quick-peek",
    defaultContent: "Quick Peek",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 44,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: "#0f0b29",
    defaultStrokeColor: null,
    thumbnailCardBg: "#0f0b29",
  },
  {
    id: "stencil",
    category: "title",
    label: "Stencil",
    renderKind: "stencil",
    defaultContent: "Stencil",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 56,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#09090b",
    defaultBgColor: "#5b46d4",
    defaultStrokeColor: null,
    thumbnailCardBg: "#5b46d4",
  },
  {
    id: "make-it-glow",
    category: "title",
    label: "Make It Glow",
    renderKind: "make-it-glow",
    defaultContent: "MAKE IT\nGLOW",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 58,
    defaultFontFamily: OSWALD,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "rgba(255,255,255,0.12)",
    defaultSecondaryColor: "#ef4444",
    defaultBgColor: null,
    defaultStrokeColor: "#ffffff",
    defaultStrokeWidth: 2,
    defaultShadowColor: "#ef4444",
    defaultShadowBlur: 22,
    thumbnailCardBg: "#000000",
  },
  {
    id: "statement",
    category: "title",
    label: "Statement",
    renderKind: "statement",
    defaultContent: "Statement",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 48,
    defaultFontFamily: PLAYFAIR,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#f472b6",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },

  // 4. Two Line (6)
  {
    id: "mirror",
    category: "twoline",
    label: "Mirror",
    renderKind: "mirror",
    defaultContent: "Mirror",
    defaultSubtitle: "Title",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 50,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#f59e0b",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "bouncing-title",
    category: "twoline",
    label: "Bouncing Title",
    renderKind: "bouncing-title",
    defaultContent: "Bouncing",
    defaultSubtitle: "Title",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 48,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#f59e0b",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "gliding-title",
    category: "twoline",
    label: "Gliding Title",
    renderKind: "gliding-title",
    defaultContent: "Gliding",
    defaultSubtitle: "Title",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 46,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: "#18181f",
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "funky-title",
    category: "twoline",
    label: "Funky Title",
    renderKind: "funky-title",
    defaultContent: "Funky",
    defaultSubtitle: "Title",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 44,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#6d4aff",
    defaultSecondaryColor: "#ffffff",
    defaultBgColor: "#6d4aff",
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "modern-title",
    category: "twoline",
    label: "Modern Title",
    renderKind: "modern-title",
    defaultContent: "Modern",
    defaultSubtitle: "Title",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 42,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#ffffff",
    defaultBgColor: "#4f46e5",
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "fade-zoom",
    category: "twoline",
    label: "Fade in and Zoom",
    renderKind: "fade-zoom",
    defaultContent: "Zoom",
    defaultSubtitle: "Fade in and",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 60,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#e4e4e7",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },

  // 5. Caption (8)
  {
    id: "subtitle",
    category: "caption",
    label: "Subtitle",
    renderKind: "subtitle",
    defaultContent: "Subtitle",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.85,
    defaultSize: 34,
    defaultFontFamily: SANS,
    defaultBold: false,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: null,
    defaultStrokeColor: null,
    defaultShadowColor: "rgba(0,0,0,0.75)",
    defaultShadowBlur: 6,
    thumbnailCardBg: "#000000",
  },
  {
    id: "karaoke-title",
    category: "caption",
    label: "Karaoke title",
    renderKind: "karaoke",
    defaultContent: "Karaoke title",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.84,
    defaultSize: 36,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#f472b6",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "multiline-title",
    category: "caption",
    label: "Multiline Title",
    renderKind: "multiline",
    defaultContent: "Multiline\nTitle",
    defaultDuration: 5,
    defaultX: 0.28,
    defaultY: 0.78,
    defaultSize: 36,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "left",
    defaultColor: "#ffffff",
    defaultBgColor: "#3b82f6",
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "plunging",
    category: "caption",
    label: "Plunging",
    renderKind: "plunging",
    defaultContent: "Plunging",
    defaultSubtitle: "Title",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.3,
    defaultY: 0.8,
    defaultSize: 32,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "left",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#3b82f6",
    defaultBgColor: "#141418",
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "lower-third-split",
    category: "caption",
    label: "Lower third Split",
    renderKind: "lower-split",
    defaultContent: "Lower third",
    defaultSubtitle: "Split",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.32,
    defaultY: 0.8,
    defaultSize: 36,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "left",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#27272a",
    defaultBgColor: "#6d4aff",
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "lower-third-block",
    category: "caption",
    label: "Lower third Block",
    renderKind: "lower-block",
    defaultContent: "Lower",
    defaultSubtitle: "third",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.25,
    defaultY: 0.8,
    defaultSize: 36,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "left",
    defaultColor: "#ffffff",
    defaultBgColor: "#0f766e",
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "lower-third-minimalist",
    category: "caption",
    label: "Lower third Minimalist",
    renderKind: "lower-minimal",
    defaultContent: "Lower third",
    defaultSubtitle: "Minimalist",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.32,
    defaultY: 0.82,
    defaultSize: 34,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "left",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#f59e0b",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "rapid",
    category: "caption",
    label: "Rapid",
    renderKind: "rapid",
    defaultContent: "Rapid",
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.88,
    defaultSize: 34,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: "#3b82f6",
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },

  // 6. Special (6)
  {
    id: "quote",
    category: "special",
    label: "Quote",
    renderKind: "quote",
    defaultContent: "Quote",
    defaultSubtitle: "Author",
    hasSubtitle: true,
    defaultDuration: 6,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 38,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#60a5fa",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "rating",
    category: "special",
    label: "Rating",
    renderKind: "rating",
    defaultContent: "Rating",
    defaultSubtitle: "Title",
    hasSubtitle: true,
    hasRating: true,
    defaultRating: 4,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 42,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#facc15",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "credits-roll",
    category: "special",
    label: "Credits Roll",
    renderKind: "credits",
    defaultContent: "Credits Roll",
    defaultSubtitle: "Enter Text\nEnter Text\nEnter Text",
    hasSubtitle: true,
    defaultDuration: 7,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 44,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "timer",
    category: "special",
    label: "Timer",
    renderKind: "timer",
    defaultContent: "Timer",
    hasTimer: true,
    defaultTimerDirection: "down",
    defaultTimerSeconds: 60,
    defaultDuration: 10,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 58,
    defaultFontFamily: MONO,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "sale-marquee",
    category: "special",
    label: "Sale Marquee",
    renderKind: "sale-marquee",
    defaultContent: "SALE",
    defaultDuration: 6,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 42,
    defaultFontFamily: SPACE,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: null,
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },
  {
    id: "meme",
    category: "special",
    label: "Meme",
    renderKind: "meme",
    defaultContent: "Meme",
    defaultSubtitle: "Text",
    hasSubtitle: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 52,
    defaultFontFamily: ANTON,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultBgColor: "#000000",
    defaultStrokeColor: null,
    thumbnailCardBg: "#000000",
  },

  // 7. Intro / Outro (5, each with logo upload placeholder)
  {
    id: "mirror-intro",
    category: "intro",
    label: "Mirror Intro",
    renderKind: "intro-mirror",
    defaultContent: "Mirror",
    defaultSubtitle: "Intro",
    hasSubtitle: true,
    hasLogo: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 56,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#d4d4d8",
    defaultBgColor: "#050507",
    defaultStrokeColor: null,
    thumbnailCardBg: "#050507",
  },
  {
    id: "funky-intro",
    category: "intro",
    label: "Funky Intro",
    renderKind: "intro-funky",
    defaultContent: "Funky",
    defaultSubtitle: "Intro",
    hasSubtitle: true,
    hasLogo: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 56,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#ffffff",
    defaultBgColor: "#3b66f5",
    defaultStrokeColor: null,
    thumbnailCardBg: "#3b66f5",
  },
  {
    id: "clean-intro",
    category: "intro",
    label: "Clean Intro",
    renderKind: "intro-clean",
    defaultContent: "Clean",
    defaultSubtitle: "Intro",
    hasSubtitle: true,
    hasLogo: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 54,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "center",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#ffffff",
    defaultBgColor: "#050507",
    defaultStrokeColor: "#ffffff",
    defaultStrokeWidth: 10,
    thumbnailCardBg: "#050507",
  },
  {
    id: "plunging-taupe",
    category: "intro",
    label: "Plunging Taupe",
    renderKind: "intro-taupe",
    defaultContent: "Plunging",
    defaultSubtitle: "Intro/Outro",
    hasSubtitle: true,
    hasLogo: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 44,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "left",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#f4f4f5",
    defaultBgColor: "#786f64",
    defaultStrokeColor: "#050507",
    thumbnailCardBg: "#786f64",
  },
  {
    id: "plunging-navy",
    category: "intro",
    label: "Plunging Navy",
    renderKind: "intro-navy",
    defaultContent: "Plunging",
    defaultSubtitle: "Intro/Outro",
    hasSubtitle: true,
    hasLogo: true,
    defaultDuration: 5,
    defaultX: 0.5,
    defaultY: 0.5,
    defaultSize: 44,
    defaultFontFamily: SANS,
    defaultBold: true,
    defaultAlign: "left",
    defaultColor: "#ffffff",
    defaultSecondaryColor: "#d4d4d8",
    defaultBgColor: "#1b192e",
    defaultStrokeColor: "#050507",
    thumbnailCardBg: "#1b192e",
  },
];

export const TEXT_PRESET_MAP: Record<string, TextPresetDefinition> = Object.fromEntries(
  TEXT_PRESETS.map((p) => [p.id, p])
);

const resolvedFontCache = new Map<string, string>();

export function resolveCanvasFontFamily(fontSpec: string): string {
  if (typeof window === "undefined") return fontSpec;
  const cached = resolvedFontCache.get(fontSpec);
  if (cached) return cached;

  const varMatch = fontSpec.match(/var\((--[a-zA-Z0-9-]+)\)/);
  if (!varMatch) return fontSpec;

  const computed = getComputedStyle(document.documentElement)
    .getPropertyValue(varMatch[1])
    .trim();
  const resolved = computed
    ? fontSpec.replace(varMatch[0], computed)
    : fontSpec.replace(`${varMatch[0]},`, "");
  if (computed) resolvedFontCache.set(fontSpec, resolved);
  return resolved;
}

export function createOverlayFromPreset(
  presetId: string,
  startTime: number,
  uniqueId: string
): TextOverlayItem {
  const preset = TEXT_PRESET_MAP[presetId] ?? TEXT_PRESETS[0];
  return {
    id: uniqueId,
    presetId: preset.id,
    renderKind: preset.renderKind,
    content: preset.defaultContent,
    subtitle: preset.defaultSubtitle,
    startTime: Math.round(startTime * 20) / 20,
    endTime: Math.round((startTime + preset.defaultDuration) * 20) / 20,
    x: preset.defaultX,
    y: preset.defaultY,
    color: preset.defaultColor,
    secondaryColor: preset.defaultSecondaryColor,
    bgColor: preset.defaultBgColor,
    strokeColor: preset.defaultStrokeColor,
    strokeWidth: preset.defaultStrokeWidth ?? 4,
    shadowColor: preset.defaultShadowColor ?? null,
    shadowBlur: preset.defaultShadowBlur ?? 0,
    size: preset.defaultSize,
    fontFamily: preset.defaultFontFamily,
    bold: preset.defaultBold,
    italic: Boolean(preset.defaultItalic),
    align: preset.defaultAlign,
    rotation: 0,
    opacity: 100,
    animation: "preset",
    animSpeed: 1,
    rating: preset.defaultRating ?? 4,
    timerDirection: preset.defaultTimerDirection ?? "down",
    timerSeconds: preset.defaultTimerSeconds ?? 60,
    logoUrl: null,
  };
}

// ---------- SHARED MATH & DRAWING PRIMITIVES ----------

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
const easeOutBack = (t: number) => {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function makeFont(
  sizePx: number,
  fontFamily: string,
  bold: boolean,
  italic: boolean
): string {
  const resolved = resolveCanvasFontFamily(fontFamily);
  return `${italic ? "italic " : ""}${bold ? "700" : "400"} ${Math.max(8, Math.round(sizePx))}px ${resolved}`;
}

function drawTextWithStrokeAndShadow(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  stroke: string | null,
  strokeW: number,
  shadowColor: string | null | undefined,
  shadowBlur: number | undefined
) {
  ctx.save();
  if (shadowColor && (shadowBlur ?? 0) > 0) {
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = shadowBlur ?? 0;
  }
  if (stroke && strokeW > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeW;
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawStarPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string
) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const sx = cx + Math.cos(angle) * r;
    const sy = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawLogoOrPlaceholder(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  logoImg: HTMLImageElement | undefined,
  ringColor: string,
  fillColor: string,
  labelColor: string
) {
  ctx.save();
  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    const imgRatio = logoImg.naturalWidth / logoImg.naturalHeight;
    let dw = radius * 2;
    let dh = radius * 2;
    if (imgRatio > 1) dw = dh * imgRatio;
    else dh = dw / imgRatio;
    ctx.drawImage(logoImg, cx - dw / 2, cy - dh / 2, dw, dh);
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = Math.max(1.2, radius * 0.08);
    ctx.setLineDash([Math.max(2, radius * 0.16), Math.max(2, radius * 0.12)]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = labelColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fsz = Math.max(6, Math.round(radius * 0.38));
    ctx.font = `700 ${fsz}px ${resolveCanvasFontFamily(SANS)}`;
    ctx.fillText("ADD", cx, cy - fsz * 0.45);
    ctx.fillText("LOGO", cx, cy + fsz * 0.55);
  }
  ctx.restore();
}

export interface RenderTextOverlayOptions {
  isSelected?: boolean;
  isThumbnail?: boolean;
  logoImages?: Map<string, HTMLImageElement>;
}

/**
 * Single deterministic Canvas2D renderer shared by:
 * 1. Hover-animated sidebar preset thumbnails
 * 2. Interactive video studio stage preview
 * 3. Offline video exporter
 */
export function renderTextOverlayFrame(
  ctx: CanvasRenderingContext2D,
  overlay: TextOverlayItem,
  localT: number,
  targetW: number,
  targetH: number,
  options: RenderTextOverlayOptions = {}
): TextOverlayBounds {
  const { isSelected = false, isThumbnail = false, logoImages } = options;
  const speed = Math.max(0.25, overlay.animSpeed ?? 1);
  const t = Math.max(0, localT) * speed;
  const baseScale = isThumbnail ? targetW / 360 : targetW / 720;
  const size = Math.max(9, overlay.size * baseScale);
  const align: TextAlignMode = overlay.align ?? "center";
  const kind: TextPresetRenderKind = overlay.renderKind || "plain";
  const px = isThumbnail
    ? overlay.x < 0.45
      ? targetW * 0.44
      : overlay.x * targetW
    : overlay.x * targetW;
  const py = isThumbnail
    ? overlay.y > 0.7
      ? targetH * 0.77
      : overlay.y * targetH
    : overlay.y * targetH;
  const lines = (overlay.content || "Text").split(/\r?\n/);
  const subtitleLines = (overlay.subtitle || "").split(/\r?\n/).filter((l) => l.length > 0);
  const strokeW = Math.max(1, (overlay.strokeWidth ?? 4) * baseScale);
  const logoImg = overlay.logoUrl ? logoImages?.get(overlay.logoUrl) : undefined;

  // Optional base entrance wrapper when user picked explicit animation override
  let baseAlpha = Math.max(0.05, Math.min(1, overlay.opacity / 100));
  let baseOffsetY = 0;
  let baseAnimScale = 1;
  if (overlay.animation === "fade" && t < 0.45) {
    baseAlpha *= clamp01(t / 0.45);
  } else if (overlay.animation === "pop" && t < 0.45) {
    const p = clamp01(t / 0.45);
    baseAnimScale = 0.55 + 0.45 * Math.sin(p * (Math.PI / 2));
    baseAlpha *= p;
  } else if (overlay.animation === "slide-up" && t < 0.45) {
    const p = 1 - clamp01(t / 0.45);
    baseOffsetY = p * 36 * baseScale;
    baseAlpha *= 1 - p;
  }

  let boxW = size * 4;
  let boxH = size * 1.6;
  const anchorCenterX = px;
  const anchorCenterY = py + baseOffsetY;

  ctx.save();
  ctx.translate(anchorCenterX, anchorCenterY);
  if (overlay.rotation !== 0) {
    ctx.rotate((overlay.rotation * Math.PI) / 180);
  }
  ctx.scale(baseAnimScale, baseAnimScale);
  ctx.globalAlpha = baseAlpha;

  const setTextAlign = () => {
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
  };

  const getAlignedX = (w: number) => {
    if (align === "left") return -w / 2;
    if (align === "right") return w / 2;
    return 0;
  };

  // ==================== FULL-STAGE / SPECIAL PRESETS ====================
  if (
    kind === "intro-mirror" ||
    kind === "intro-funky" ||
    kind === "intro-clean" ||
    kind === "intro-taupe" ||
    kind === "intro-navy"
  ) {
    const w = isThumbnail ? targetW : targetW * clamp01(size / (56 * baseScale) * 0.5 + 0.5);
    const h = isThumbnail ? targetH : (w * targetH) / targetW;
    boxW = w;
    boxH = h;
    const p = easeOutCubic(t / 0.65);

    if (kind === "intro-mirror") {
      ctx.fillStyle = overlay.bgColor || "#050507";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      const radius = Math.min(w, h) * 0.12;
      drawLogoOrPlaceholder(
        ctx,
        0,
        -h * 0.22,
        radius,
        logoImg,
        "#71717a",
        "#3f3f46",
        "#e4e4e7"
      );
      const titleSize = Math.min(w * 0.15, size * 0.95);
      const subSize = titleSize * 0.44;
      ctx.font = makeFont(titleSize, overlay.fontFamily, overlay.bold, overlay.italic);
      setTextAlign();
      ctx.fillStyle = overlay.color;
      ctx.fillText(lines[0] || "Mirror", getAlignedX(w * 0.72), (1 - p) * h * 0.08);
      ctx.fillStyle = overlay.secondaryColor || "#a1a1aa";
      ctx.fillRect((-w * 0.46) * p, h * 0.1, w * 0.92 * p, Math.max(1.5, h * 0.008));
      ctx.font = makeFont(subSize, overlay.fontFamily, false, overlay.italic);
      ctx.fillText(
        subtitleLines[0] || "Intro",
        getAlignedX(w * 0.72),
        h * 0.25 - (1 - p) * h * 0.06
      );
    } else if (kind === "intro-funky") {
      ctx.fillStyle = overlay.bgColor || "#3b66f5";
      ctx.fillRect(-w / 2, -h / 2, w, h * 0.64);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-w / 2, h * 0.14, w, h * 0.36);
      const radius = Math.min(w, h) * 0.12;
      drawLogoOrPlaceholder(
        ctx,
        0,
        -h * 0.22,
        radius,
        logoImg,
        "#bfdbfe",
        "rgba(255,255,255,0.2)",
        "#ffffff"
      );
      const titleSize = Math.min(w * 0.16, size * 0.95);
      const subSize = titleSize * 0.48;
      ctx.save();
      ctx.scale(easeOutBack(t / 0.5), easeOutBack(t / 0.5));
      ctx.font = makeFont(titleSize, overlay.fontFamily, true, overlay.italic);
      setTextAlign();
      ctx.fillStyle = overlay.color;
      ctx.fillText(lines[0] || "Funky", getAlignedX(w * 0.75), h * 0.02);
      ctx.font = makeFont(subSize, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.bgColor || "#3b66f5";
      ctx.fillText(subtitleLines[0] || "Intro", getAlignedX(w * 0.75), h * 0.29);
      ctx.restore();
    } else if (kind === "intro-clean") {
      ctx.fillStyle = overlay.bgColor || "#050507";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      const borderT = Math.max(4, Math.min(w, h) * 0.065) * p;
      ctx.strokeStyle = overlay.strokeColor || "#ffffff";
      ctx.lineWidth = borderT;
      ctx.strokeRect(-w / 2 + borderT / 2, -h / 2 + borderT / 2, w - borderT, h - borderT);
      const titleSize = Math.min(w * 0.14, size * 0.9);
      const subSize = titleSize * 0.42;
      ctx.font = makeFont(titleSize, overlay.fontFamily, true, overlay.italic);
      setTextAlign();
      ctx.fillStyle = overlay.color;
      ctx.fillText(lines[0] || "Clean", getAlignedX(w * 0.7), -h * 0.04);
      ctx.font = makeFont(subSize, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.secondaryColor || "#e4e4e7";
      ctx.fillText(subtitleLines[0] || "Intro", getAlignedX(w * 0.7), h * 0.08);
      drawLogoOrPlaceholder(
        ctx,
        0,
        h * 0.25,
        Math.min(w, h) * 0.075,
        logoImg,
        "#71717a",
        "#27272a",
        "#d4d4d8"
      );
    } else {
      // intro-taupe & intro-navy split layouts
      const isNavy = kind === "intro-navy";
      const panelW = w * 0.74;
      const stripW = w - panelW;
      ctx.fillStyle = overlay.strokeColor || "#050507";
      ctx.fillRect(-w / 2, -h / 2, w, h);
      const panelX = isNavy ? -w / 2 + stripW : -w / 2;
      ctx.save();
      const slideShift = (1 - p) * (isNavy ? panelW * 0.2 : -panelW * 0.2);
      ctx.fillStyle = overlay.bgColor || (isNavy ? "#1b192e" : "#786f64");
      ctx.fillRect(panelX + slideShift, -h / 2, panelW, h);
      const radius = Math.min(w, h) * 0.11;
      const textX = panelX + slideShift + panelW * (isNavy ? 0.5 : 0.14);
      const logoX = isNavy ? panelX + slideShift + panelW * 0.5 : panelX + slideShift + panelW * 0.34;
      drawLogoOrPlaceholder(
        ctx,
        logoX,
        -h * 0.19,
        radius,
        logoImg,
        "#d4d4d8",
        "rgba(255,255,255,0.22)",
        "#ffffff"
      );
      const titleSize = Math.min(w * 0.105, size * 0.78);
      const subSize = titleSize * 0.52;
      ctx.textAlign = isNavy ? "center" : align;
      ctx.textBaseline = "middle";
      ctx.font = makeFont(titleSize, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(lines[0] || "Plunging", textX, h * 0.05);
      ctx.font = makeFont(subSize, overlay.fontFamily, false, overlay.italic);
      ctx.fillStyle = overlay.secondaryColor || "#e4e4e7";
      ctx.fillText(subtitleLines[0] || "Intro/Outro", textX, h * 0.22);
      ctx.restore();
    }
  } else if (kind === "sale-marquee") {
    const w = isThumbnail ? targetW : targetW * 0.86;
    const h = isThumbnail ? targetH : targetH * 0.78;
    boxW = w;
    boxH = h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.clip();
    if (overlay.bgColor) {
      ctx.fillStyle = overlay.bgColor;
      ctx.fillRect(-w / 2, -h / 2, w, h);
    }
    ctx.rotate((-12 * Math.PI) / 180);
    const word = (lines[0] || "SALE").toUpperCase();
    const token = `${word} • `;
    const mSize = size * 0.68;
    ctx.font = makeFont(mSize, overlay.fontFamily, true, overlay.italic);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const stepX = Math.max(mSize * 2, ctx.measureText(token).width);
    const rowStepY = mSize * 1.32;
    const scrollPx = (t * 65 * baseScale) % stepX;
    for (let row = -5; row <= 5; row++) {
      const dir = row % 2 === 0 ? -1 : 1;
      const startX = -w - stepX + dir * scrollPx;
      for (let rx = startX; rx < w + stepX; rx += stepX) {
        drawTextWithStrokeAndShadow(
          ctx,
          token,
          rx,
          row * rowStepY,
          overlay.color,
          overlay.strokeColor,
          strokeW * 0.6,
          overlay.shadowColor,
          (overlay.shadowBlur ?? 0) * baseScale
        );
      }
    }
    ctx.restore();
  } else if (kind === "meme") {
    const w = isThumbnail ? targetW : targetW * 0.92;
    const h = isThumbnail ? targetH : targetH * 0.86;
    boxW = w;
    boxH = h;
    const barH = Math.max(size * 1.25, h * 0.22);
    const p = easeOutCubic(t / 0.35);
    ctx.fillStyle = overlay.bgColor || "#000000";
    ctx.fillRect(-w / 2, -h / 2, w, barH * p);
    ctx.fillRect(-w / 2, h / 2 - barH * p, w, barH * p);
    ctx.font = makeFont(size * 0.82, overlay.fontFamily, true, overlay.italic);
    setTextAlign();
    const topY = -h / 2 + barH / 2;
    const botY = h / 2 - barH / 2;
    drawTextWithStrokeAndShadow(
      ctx,
      lines[0] || "Meme",
      getAlignedX(w * 0.9),
      topY,
      overlay.color,
      overlay.strokeColor,
      strokeW,
      overlay.shadowColor,
      (overlay.shadowBlur ?? 0) * baseScale
    );
    drawTextWithStrokeAndShadow(
      ctx,
      subtitleLines[0] || "Text",
      getAlignedX(w * 0.9),
      botY,
      overlay.color,
      overlay.strokeColor,
      strokeW,
      overlay.shadowColor,
      (overlay.shadowBlur ?? 0) * baseScale
    );
  } else if (kind === "credits") {
    const w = targetW * 0.72;
    const h = isThumbnail ? targetH * 0.92 : targetH * 0.75;
    boxW = w;
    boxH = h;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.clip();
    const titleSize = size * 0.88;
    const bodySize = size * 0.42;
    const scrollOffset = isThumbnail
      ? -((t * 16) % (h * 0.45)) + size * 0.25
      : h * 0.35 - t * size * 0.9;
    setTextAlign();
    ctx.font = makeFont(titleSize, overlay.fontFamily, true, overlay.italic);
    drawTextWithStrokeAndShadow(
      ctx,
      lines[0] || "Credits Roll",
      getAlignedX(w * 0.8),
      scrollOffset - bodySize * 1.4,
      overlay.color,
      overlay.strokeColor,
      strokeW,
      overlay.shadowColor,
      (overlay.shadowBlur ?? 0) * baseScale
    );
    ctx.font = makeFont(bodySize, overlay.fontFamily, true, overlay.italic);
    const body = subtitleLines.length > 0 ? subtitleLines : ["Enter Text", "Enter Text", "Enter Text"];
    body.forEach((line, idx) => {
      ctx.fillStyle = overlay.secondaryColor || overlay.color;
      ctx.fillText(line, getAlignedX(w * 0.8), scrollOffset + idx * (bodySize * 1.35));
    });
    ctx.restore();
  } else if (kind === "timer") {
    const initialSec = Math.max(0, Math.round(overlay.timerSeconds ?? 60));
    const elapsedSec = Math.floor(t);
    const val =
      (overlay.timerDirection ?? "down") === "up"
        ? initialSec + elapsedSec
        : Math.max(0, initialSec - elapsedSec);
    const mm = String(Math.floor(val / 60)).padStart(2, "0");
    const ss = String(val % 60).padStart(2, "0");
    const clockText = `${mm}:${ss}`;
    ctx.font = makeFont(size, overlay.fontFamily, overlay.bold, overlay.italic);
    setTextAlign();
    const tw = Math.max(size * 3.2, ctx.measureText(clockText).width);
    boxW = tw + size * 0.8;
    boxH = size * 1.5;
    if (overlay.bgColor) {
      ctx.fillStyle = overlay.bgColor;
      ctx.beginPath();
      ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.min(14, size * 0.25));
      ctx.fill();
    }
    drawTextWithStrokeAndShadow(
      ctx,
      clockText,
      getAlignedX(tw),
      0,
      overlay.color,
      overlay.strokeColor,
      strokeW,
      overlay.shadowColor,
      (overlay.shadowBlur ?? 0) * baseScale
    );
  } else if (kind === "rating") {
    const stars = Math.max(0, Math.min(5, Math.round(overlay.rating ?? 4)));
    ctx.font = makeFont(size * 0.9, overlay.fontFamily, true, overlay.italic);
    setTextAlign();
    const titleW = ctx.measureText(lines[0] || "Rating").width;
    const starOuter = size * 0.34;
    const starStep = starOuter * 2.25;
    boxW = Math.max(titleW + size * 0.8, starStep * 5 + size * 0.6);
    boxH = size * 2.55;
    if (overlay.bgColor) {
      ctx.fillStyle = overlay.bgColor;
      ctx.beginPath();
      ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.min(14, size * 0.25));
      ctx.fill();
    }
    drawTextWithStrokeAndShadow(
      ctx,
      lines[0] || "Rating",
      getAlignedX(boxW * 0.82),
      -size * 0.68,
      overlay.color,
      overlay.strokeColor,
      strokeW * 0.8,
      overlay.shadowColor,
      (overlay.shadowBlur ?? 0) * baseScale
    );
    for (let i = 0; i < 5; i++) {
      const sx = (i - 2) * starStep;
      const revealed = t >= 0.12 + i * 0.16;
      const filled = i < stars && revealed;
      const starPop = filled ? easeOutBack((t - (0.12 + i * 0.16)) / 0.25) : 1;
      drawStarPolygon(
        ctx,
        sx,
        size * 0.14,
        starOuter * starPop,
        starOuter * 0.45 * starPop,
        filled ? overlay.secondaryColor || "#facc15" : "#52525b"
      );
    }
    if (subtitleLines[0]) {
      ctx.font = makeFont(size * 0.42, overlay.fontFamily, false, overlay.italic);
      ctx.fillStyle = "#d4d4d8";
      ctx.fillText(subtitleLines[0], getAlignedX(boxW * 0.82), size * 0.82);
    }
  } else if (kind === "quote") {
    const qFont = size * 0.86;
    const subFont = size * 0.56;
    ctx.font = makeFont(qFont, overlay.fontFamily, true, overlay.italic);
    const maxW = Math.max(
      size * 3.8,
      ...lines.map((l) => ctx.measureText(l).width)
    );
    boxW = maxW + size * 2.2;
    boxH = qFont * lines.length * 1.25 + size * 1.5;
    if (overlay.bgColor) {
      ctx.fillStyle = overlay.bgColor;
      ctx.beginPath();
      ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.min(16, size * 0.25));
      ctx.fill();
    }
    const p = easeOutCubic(t / 0.45);
    ctx.font = makeFont(qFont * 1.4, overlay.fontFamily, true, false);
    ctx.fillStyle = overlay.secondaryColor || "#60a5fa";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("“", -boxW / 2 + size * 0.48, -boxH / 2 + size * 0.48 - (1 - p) * 10);
    ctx.fillText("”", boxW / 2 - size * 0.48, boxH / 2 - size * 0.42 + (1 - p) * 10);
    ctx.font = makeFont(qFont, overlay.fontFamily, overlay.bold, overlay.italic);
    setTextAlign();
    lines.forEach((l, idx) => {
      drawTextWithStrokeAndShadow(
        ctx,
        l,
        getAlignedX(maxW),
        -(lines.length * qFont * 0.4) + idx * qFont * 1.15 - size * 0.12,
        overlay.color,
        overlay.strokeColor,
        strokeW * 0.8,
        overlay.shadowColor,
        (overlay.shadowBlur ?? 0) * baseScale
      );
    });
    if (subtitleLines[0]) {
      ctx.font = makeFont(subFont, overlay.fontFamily, true, false);
      ctx.fillStyle = "#e4e4e7";
      ctx.fillText(`- ${subtitleLines[0]}`, getAlignedX(maxW), boxH / 2 - size * 0.55);
    }
  } else if (kind === "circular") {
    const p = easeOutBack(t / 0.55);
    ctx.font = makeFont(size, overlay.fontFamily, overlay.bold, overlay.italic);
    setTextAlign();
    const tw = Math.max(size * 2.8, ctx.measureText(lines[0] || "Circular").width);
    const outerR = Math.max(tw * 0.68, size * 1.55);
    boxW = outerR * 2.15;
    boxH = outerR * 2.15;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, outerR * p, 0, Math.PI * 2);
    ctx.fillStyle = overlay.bgColor || "#1d4ed8";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 0.78 * p, 0, Math.PI * 2);
    ctx.fillStyle = overlay.secondaryColor || "#3b82f6";
    ctx.fill();
    drawTextWithStrokeAndShadow(
      ctx,
      lines[0] || "Circular",
      getAlignedX(tw),
      0,
      overlay.color,
      overlay.strokeColor,
      strokeW,
      overlay.shadowColor,
      (overlay.shadowBlur ?? 0) * baseScale
    );
    ctx.restore();
  } else if (kind === "stencil") {
    const w = isThumbnail ? targetW : Math.max(size * 4.5, targetW * 0.36);
    const h = isThumbnail ? targetH : Math.max(size * 2.8, targetH * 0.36);
    boxW = w;
    boxH = h;
    const p = easeOutCubic(t / 0.45);
    ctx.fillStyle = overlay.bgColor || "#5b46d4";
    ctx.fillRect((-w / 2) * p, -h / 2, w * p, h);
    ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
    setTextAlign();
    drawTextWithStrokeAndShadow(
      ctx,
      lines[0] || "Stencil",
      getAlignedX(w * 0.78),
      0,
      overlay.color,
      overlay.strokeColor,
      strokeW,
      overlay.shadowColor,
      (overlay.shadowBlur ?? 0) * baseScale
    );
  } else if (kind === "quick-peek") {
    const p = clamp01(t / 0.6);
    const rise = p < 0.7 ? easeOutCubic(p / 0.7) : 1;
    ctx.font = makeFont(size, overlay.fontFamily, overlay.bold, overlay.italic);
    const tw = Math.max(size * 3.4, ctx.measureText(lines[0] || "Quick Peek").width);
    boxW = tw + size * 1.2;
    boxH = size * 1.9;
    ctx.fillStyle = overlay.bgColor || "#0f0b29";
    ctx.beginPath();
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.min(12, size * 0.2));
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.rect(-boxW / 2, -size * 0.65, boxW, size * 1.3);
    ctx.clip();
    setTextAlign();
    drawTextWithStrokeAndShadow(
      ctx,
      lines[0] || "Quick Peek",
      getAlignedX(tw),
      (1 - rise) * size * 1.2,
      overlay.color,
      overlay.strokeColor,
      strokeW,
      overlay.shadowColor,
      (overlay.shadowBlur ?? 0) * baseScale
    );
    ctx.restore();
  } else if (
    kind === "mirror" ||
    kind === "bouncing-title" ||
    kind === "gliding-title" ||
    kind === "funky-title" ||
    kind === "modern-title" ||
    kind === "fade-zoom"
  ) {
    const topStr = lines[0] || "Title";
    const botStr = subtitleLines[0] || "Subtitle";
    const topSize = kind === "fade-zoom" ? size * 0.44 : size * 0.88;
    const botSize = kind === "fade-zoom" ? size * 1.05 : size * 0.62;
    ctx.font = makeFont(topSize, overlay.fontFamily, overlay.bold, overlay.italic);
    const w1 = ctx.measureText(kind === "fade-zoom" ? botStr : topStr).width;
    ctx.font = makeFont(botSize, overlay.fontFamily, true, overlay.italic);
    const w2 = ctx.measureText(kind === "fade-zoom" ? topStr : botStr).width;
    const contentW = Math.max(size * 3.2, w1, w2);
    boxW = contentW + size * 1.4;
    boxH = size * 2.75;

    if (overlay.bgColor && kind !== "gliding-title" && kind !== "funky-title" && kind !== "modern-title") {
      ctx.fillStyle = overlay.bgColor;
      ctx.beginPath();
      ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.min(14, size * 0.22));
      ctx.fill();
    }

    const p = easeOutCubic(t / 0.5);
    setTextAlign();

    if (kind === "mirror") {
      ctx.font = makeFont(topSize, overlay.fontFamily, true, overlay.italic);
      drawTextWithStrokeAndShadow(
        ctx,
        topStr,
        getAlignedX(contentW),
        -size * 0.44 + (1 - p) * size * 0.35,
        overlay.color,
        overlay.strokeColor,
        strokeW,
        overlay.shadowColor,
        (overlay.shadowBlur ?? 0) * baseScale
      );
      const barW = contentW * 1.15 * p;
      ctx.fillStyle = overlay.secondaryColor || "#f59e0b";
      ctx.fillRect(-barW / 2, 0, barW, Math.max(2, size * 0.12));
      ctx.font = makeFont(botSize * 0.8, overlay.fontFamily, false, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(botStr, getAlignedX(contentW), size * 0.5 - (1 - p) * size * 0.3);
    } else if (kind === "bouncing-title") {
      const b1 = easeOutBack(t / 0.45);
      const b2 = easeOutBack((t - 0.12) / 0.45);
      ctx.font = makeFont(topSize, overlay.fontFamily, true, overlay.italic);
      ctx.save();
      ctx.scale(b1, b1);
      drawTextWithStrokeAndShadow(
        ctx,
        topStr,
        getAlignedX(contentW),
        -size * 0.38,
        overlay.color,
        overlay.strokeColor,
        strokeW,
        overlay.shadowColor,
        (overlay.shadowBlur ?? 0) * baseScale
      );
      ctx.restore();
      ctx.font = makeFont(topSize, overlay.fontFamily, true, overlay.italic);
      ctx.save();
      ctx.scale(b2, b2);
      drawTextWithStrokeAndShadow(
        ctx,
        botStr,
        getAlignedX(contentW),
        size * 0.48,
        overlay.secondaryColor || "#f59e0b",
        overlay.strokeColor,
        strokeW,
        overlay.shadowColor,
        (overlay.shadowBlur ?? 0) * baseScale
      );
      ctx.restore();
    } else if (kind === "gliding-title") {
      const slideL = (1 - p) * -size * 1.8;
      const slideR = (1 - p) * size * 1.8;
      const padX = size * 0.42;
      const b1W = w1 + padX * 2;
      const b2W = w2 + padX * 2;
      const rowH = size * 1.05;
      ctx.fillStyle = overlay.bgColor || "#18181f";
      ctx.fillRect(-b1W / 2 + slideL, -rowH - 2, b1W, rowH);
      ctx.fillRect(-b2W / 2 + slideR, 2, b2W, rowH);
      ctx.font = makeFont(topSize * 0.9, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(topStr, getAlignedX(w1) + slideL, -rowH / 2 - 2);
      ctx.fillText(botStr, getAlignedX(w2) + slideR, rowH / 2 + 2);
    } else if (kind === "funky-title") {
      const s1 = easeOutBack(t / 0.4);
      const s2 = easeOutBack((t - 0.1) / 0.4);
      const b1W = w1 + size * 0.7;
      const b2W = w2 + size * 0.95;
      ctx.save();
      ctx.translate(0, -size * 0.56);
      ctx.scale(s1, s1);
      ctx.fillStyle = overlay.secondaryColor || "#ffffff";
      ctx.fillRect(-b1W / 2, -size * 0.4, b1W, size * 0.8);
      ctx.font = makeFont(size * 0.56, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(topStr, getAlignedX(w1), 0);
      ctx.restore();
      ctx.save();
      ctx.translate(0, size * 0.36);
      ctx.scale(s2, s2);
      ctx.fillStyle = overlay.bgColor || "#6d4aff";
      ctx.fillRect(-b2W / 2, -size * 0.52, b2W, size * 1.04);
      ctx.font = makeFont(size * 0.82, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.secondaryColor || "#ffffff";
      ctx.fillText(botStr, getAlignedX(w2), 0);
      ctx.restore();
    } else if (kind === "modern-title") {
      const b2W = Math.max(size * 2.8, w2 + size * 0.9);
      ctx.font = makeFont(size * 0.68, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(topStr, getAlignedX(b2W), -size * 0.52);
      ctx.fillStyle = overlay.bgColor || "#4f46e5";
      ctx.fillRect((-b2W / 2) * p, -size * 0.04, b2W * p, size * 0.92);
      ctx.font = makeFont(size * 0.68, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.secondaryColor || "#ffffff";
      ctx.fillText(botStr, getAlignedX(w2), size * 0.42);
    } else {
      // fade-zoom
      const subP = clamp01(t / 0.45);
      const zoomP = 0.65 + 0.35 * easeOutCubic(t / 0.55);
      ctx.save();
      ctx.globalAlpha = baseAlpha * subP;
      ctx.font = makeFont(size * 0.36, overlay.fontFamily, false, overlay.italic);
      ctx.fillStyle = overlay.secondaryColor || "#e4e4e7";
      ctx.fillText(subtitleLines[0] || "Fade in and", getAlignedX(contentW), -size * 0.46);
      ctx.restore();
      ctx.save();
      ctx.scale(zoomP, zoomP);
      ctx.font = makeFont(size * 1.02, overlay.fontFamily, true, overlay.italic);
      drawTextWithStrokeAndShadow(
        ctx,
        topStr,
        getAlignedX(contentW),
        size * 0.25,
        overlay.color,
        overlay.strokeColor,
        strokeW,
        overlay.shadowColor,
        (overlay.shadowBlur ?? 0) * baseScale
      );
      ctx.restore();
    }
  } else if (
    kind === "multiline" ||
    kind === "plunging" ||
    kind === "lower-split" ||
    kind === "lower-block" ||
    kind === "lower-minimal" ||
    kind === "rapid"
  ) {
    const p = easeOutCubic(t / 0.45);
    setTextAlign();
    const topStr = lines[0] || "Lower third";
    const botStr = subtitleLines[0] || lines[1] || "Subtitle";

    if (kind === "rapid") {
      const w = isThumbnail ? targetW : targetW * 0.96;
      const barH = size * 1.45;
      boxW = w;
      boxH = barH;
      const slideX = (1 - p) * -w;
      ctx.fillStyle = overlay.bgColor || "#3b82f6";
      ctx.fillRect(-w / 2 + slideX, -barH / 2, w, barH);
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(topStr, getAlignedX(w * 0.85) + slideX, 0);
    } else if (kind === "multiline") {
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      const padX = size * 0.34;
      const lineH = size * 1.28;
      const widths = lines.map((l) => ctx.measureText(l).width + padX * 2);
      boxW = Math.max(size * 3, ...widths);
      boxH = lines.length * (lineH + 4);
      lines.forEach((l, idx) => {
        const bw = widths[idx];
        const ry = -boxH / 2 + idx * (lineH + 4);
        ctx.fillStyle = overlay.bgColor || "#3b82f6";
        ctx.fillRect(-boxW / 2, ry, bw * p, lineH);
        ctx.textAlign = "left";
        ctx.fillStyle = overlay.color;
        ctx.fillText(l, -boxW / 2 + padX, ry + lineH / 2);
      });
    } else if (kind === "plunging") {
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      const w1 = ctx.measureText(topStr).width;
      ctx.font = makeFont(size * 0.62, overlay.fontFamily, false, false);
      const w2 = ctx.measureText(botStr).width;
      boxW = Math.max(size * 4, Math.max(w1, w2) + size * 1.5);
      boxH = size * 2.15;
      const slideY = (1 - p) * -size * 0.7;
      ctx.save();
      ctx.translate(0, slideY);
      ctx.fillStyle = overlay.bgColor || "#141418";
      ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
      ctx.fillStyle = overlay.secondaryColor || "#3b82f6";
      ctx.fillRect(-boxW / 2, -boxH / 2, Math.max(4, size * 0.16), boxH);
      ctx.textAlign = "left";
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(topStr, -boxW / 2 + size * 0.5, -size * 0.3);
      ctx.font = makeFont(size * 0.62, overlay.fontFamily, false, false);
      ctx.fillStyle = "#d4d4d8";
      ctx.fillText(botStr, -boxW / 2 + size * 0.5, size * 0.48);
      ctx.restore();
    } else if (kind === "lower-split") {
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      const w1 = ctx.measureText(topStr).width + size * 0.65;
      ctx.font = makeFont(size * 0.58, overlay.fontFamily, false, false);
      const w2 = ctx.measureText(botStr).width + size * 0.55;
      boxW = Math.max(w1, w2);
      boxH = size * 2.15;
      ctx.fillStyle = overlay.bgColor || "#6d4aff";
      ctx.fillRect(-boxW / 2, -boxH / 2, w1 * p, size * 1.15);
      ctx.fillStyle = overlay.secondaryColor || "#27272a";
      ctx.fillRect(-boxW / 2, -boxH / 2 + size * 1.24, w2 * p, size * 0.8);
      ctx.textAlign = "left";
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(topStr, -boxW / 2 + size * 0.32, -boxH / 2 + size * 0.58);
      ctx.font = makeFont(size * 0.58, overlay.fontFamily, false, false);
      ctx.fillStyle = "#e4e4e7";
      ctx.fillText(botStr, -boxW / 2 + size * 0.25, -boxH / 2 + size * 1.64);
    } else if (kind === "lower-block") {
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      const w1 = ctx.measureText(topStr).width;
      const w2 = ctx.measureText(botStr).width;
      boxW = Math.max(size * 3.4, Math.max(w1, w2) + size * 0.9);
      boxH = size * 2.15;
      ctx.fillStyle = overlay.bgColor || "#0f766e";
      ctx.fillRect(-boxW / 2, -boxH / 2, boxW * p, boxH);
      ctx.textAlign = "left";
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(topStr, -boxW / 2 + size * 0.38, -size * 0.36);
      ctx.font = makeFont(size * 0.68, overlay.fontFamily, false, false);
      ctx.fillStyle = "#d1fae5";
      ctx.fillText(botStr, -boxW / 2 + size * 0.38, size * 0.48);
    } else {
      // lower-minimal
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      const w1 = ctx.measureText(topStr).width;
      const w2 = ctx.measureText(botStr).width;
      boxW = Math.max(size * 3.8, Math.max(w1, w2) + size * 0.9);
      boxH = size * 1.85;
      if (overlay.bgColor) {
        ctx.fillStyle = overlay.bgColor;
        ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
      }
      ctx.fillStyle = overlay.secondaryColor || "#f59e0b";
      ctx.fillRect(-boxW / 2, -boxH / 2, Math.max(3, size * 0.16), boxH * p);
      ctx.textAlign = "left";
      ctx.font = makeFont(size, overlay.fontFamily, true, overlay.italic);
      ctx.fillStyle = overlay.color;
      ctx.fillText(topStr, -boxW / 2 + size * 0.42, -size * 0.25);
      ctx.font = makeFont(size * 0.58, overlay.fontFamily, true, false);
      ctx.fillStyle = overlay.secondaryColor || "#f59e0b";
      ctx.fillText(botStr, -boxW / 2 + size * 0.42, size * 0.52);
    }
  } else {
    // ==================== SINGLE/MULTI-LINE TEXT RENDERERS ====================
    const lineHeight = size * 1.24;
    ctx.font = makeFont(size, overlay.fontFamily, overlay.bold, overlay.italic);
    const maxLineW = Math.max(size * 1.6, ...lines.map((l) => ctx.measureText(l || " ").width));
    const totalH = lineHeight * lines.length;
    const padX = Math.max(10, size * 0.42);
    const padY = Math.max(6, size * 0.24);
    boxW = maxLineW + padX * 2;
    boxH = totalH + padY * 1.6;

    // Animated text styles / title effects
    if (kind === "button-pill") {
      boxW = maxLineW + size * 1.6;
      boxH = size * 1.55;
      ctx.fillStyle = overlay.bgColor || "#ffffff";
      ctx.beginPath();
      ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, boxH / 2);
      ctx.fill();
      setTextAlign();
      drawTextWithStrokeAndShadow(
        ctx,
        lines[0] || "Button",
        getAlignedX(maxLineW),
        0,
        overlay.color,
        overlay.strokeColor,
        strokeW,
        overlay.shadowColor,
        (overlay.shadowBlur ?? 0) * baseScale
      );
    } else if (kind === "text-box") {
      ctx.fillStyle = overlay.bgColor || "#000000";
      ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
      setTextAlign();
      lines.forEach((l, idx) => {
        const ly = -((lines.length - 1) * lineHeight) / 2 + idx * lineHeight;
        drawTextWithStrokeAndShadow(
          ctx,
          l,
          getAlignedX(maxLineW),
          ly,
          overlay.color,
          overlay.strokeColor,
          strokeW,
          overlay.shadowColor,
          (overlay.shadowBlur ?? 0) * baseScale
        );
      });
    } else if (kind === "pride") {
      const rainbow = ["#a855f7", "#3b82f6", "#22c55e", "#eab308", "#f97316", "#ef4444"];
      const step = Math.max(1.5, size * 0.055);
      const bob = Math.sin(t * 3.5) * size * 0.03;
      setTextAlign();
      lines.forEach((l, idx) => {
        const ly = -((lines.length - 1) * lineHeight) / 2 + idx * lineHeight + bob;
        const tx = getAlignedX(maxLineW);
        rainbow.forEach((rc, rIdx) => {
          const offset = (rainbow.length - rIdx) * step;
          ctx.fillStyle = rc;
          ctx.fillText(l, tx - offset * 0.55, ly + offset * 0.9);
        });
        drawTextWithStrokeAndShadow(
          ctx,
          l,
          tx,
          ly,
          overlay.color,
          overlay.strokeColor || "#18181b",
          strokeW * 0.6,
          overlay.shadowColor,
          (overlay.shadowBlur ?? 0) * baseScale
        );
      });
    } else if (kind === "retro") {
      const layers = ["#7c3aed", "#db2777", "#f59e0b"];
      const step = Math.max(2, size * 0.08);
      setTextAlign();
      lines.forEach((l, idx) => {
        const ly = -((lines.length - 1) * lineHeight) / 2 + idx * lineHeight;
        const tx = getAlignedX(maxLineW);
        layers.forEach((lc, lIdx) => {
          const off = (layers.length - lIdx) * step;
          ctx.fillStyle = lc;
          ctx.fillText(l, tx, ly + off);
        });
        drawTextWithStrokeAndShadow(
          ctx,
          l,
          tx,
          ly,
          overlay.color,
          overlay.strokeColor,
          strokeW,
          overlay.shadowColor,
          (overlay.shadowBlur ?? 0) * baseScale
        );
      });
    } else if (kind === "bubble") {
      const pop = easeOutBack(t / 0.4);
      ctx.save();
      ctx.scale(pop, pop);
      setTextAlign();
      lines.forEach((l, idx) => {
        const ly = -((lines.length - 1) * lineHeight) / 2 + idx * lineHeight;
        const tx = getAlignedX(maxLineW);
        ctx.fillStyle = overlay.secondaryColor || "#365314";
        ctx.fillText(l, tx + size * 0.04, ly + size * 0.07);
        drawTextWithStrokeAndShadow(
          ctx,
          l,
          tx,
          ly,
          overlay.color,
          overlay.strokeColor || "#1a2e05",
          strokeW * 0.75,
          overlay.shadowColor,
          (overlay.shadowBlur ?? 0) * baseScale
        );
      });
      ctx.restore();
    } else if (kind === "creator") {
      const pop = easeOutBack(t / 0.35);
      ctx.save();
      ctx.scale(pop, pop);
      setTextAlign();
      lines.forEach((l, idx) => {
        const ly = -((lines.length - 1) * lineHeight) / 2 + idx * lineHeight;
        const tx = getAlignedX(maxLineW);
        drawTextWithStrokeAndShadow(
          ctx,
          l,
          tx,
          ly,
          overlay.color,
          overlay.strokeColor || "#09090b",
          strokeW * 1.4,
          overlay.shadowColor || "rgba(0,0,0,0.9)",
          Math.max(4, (overlay.shadowBlur ?? 6) * baseScale)
        );
      });
      ctx.restore();
    } else if (kind === "typewriter") {
      const full = overlay.content || "Typewriter";
      const charsPerSec = isThumbnail ? 9 : 14;
      const shownCount = Math.min(full.length, Math.max(1, Math.floor(t * charsPerSec) + 1));
      const typed = full.slice(0, shownCount);
      const showCursor = Math.floor(t * 2.5) % 2 === 0;
      setTextAlign();
      if (overlay.bgColor) {
        ctx.fillStyle = overlay.bgColor;
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.min(14, size * 0.2));
        ctx.fill();
      }
      drawTextWithStrokeAndShadow(
        ctx,
        typed + (showCursor ? "|" : " "),
        getAlignedX(maxLineW),
        0,
        overlay.color,
        overlay.strokeColor,
        strokeW,
        overlay.shadowColor,
        (overlay.shadowBlur ?? 0) * baseScale
      );
    } else if (kind === "make-it-glow") {
      const pulse = 0.72 + 0.28 * Math.sin(t * 4.5);
      const glowBlur = Math.max(8, (overlay.shadowBlur ?? 22) * baseScale * pulse);
      setTextAlign();
      lines.forEach((l, idx) => {
        const ly = -((lines.length - 1) * lineHeight) / 2 + idx * lineHeight;
        drawTextWithStrokeAndShadow(
          ctx,
          l,
          getAlignedX(maxLineW),
          ly,
          overlay.color,
          overlay.strokeColor || "#ffffff",
          Math.max(1.5, strokeW * 0.55),
          overlay.shadowColor || overlay.secondaryColor || "#ef4444",
          glowBlur
        );
      });
    } else if (kind === "statement") {
      const p = easeOutCubic(t / 0.45);
      setTextAlign();
      if (overlay.bgColor) {
        ctx.fillStyle = overlay.bgColor;
        ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
      }
      lines.forEach((l, idx) => {
        const ly = -((lines.length - 1) * lineHeight) / 2 + idx * lineHeight - size * 0.16;
        drawTextWithStrokeAndShadow(
          ctx,
          l,
          getAlignedX(maxLineW),
          ly,
          overlay.color,
          overlay.strokeColor,
          strokeW,
          overlay.shadowColor,
          (overlay.shadowBlur ?? 0) * baseScale
        );
      });
      const barW = Math.min(maxLineW * 0.52, size * 2.2) * p;
      ctx.fillStyle = overlay.secondaryColor || "#f472b6";
      ctx.fillRect(-barW / 2, totalH / 2 - size * 0.05, barW, Math.max(2, size * 0.1));
    } else if (kind === "karaoke") {
      const words = (overlay.content || "Karaoke title").split(/\s+/).filter(Boolean);
      const activeIdx = Math.floor(t * 2.2) % Math.max(1, words.length);
      const spaceW = ctx.measureText(" ").width;
      const totalLineW =
        words.reduce((acc, w) => acc + ctx.measureText(w).width, 0) +
        spaceW * Math.max(0, words.length - 1);
      boxW = Math.max(size * 3, totalLineW + padX * 2);
      if (overlay.bgColor) {
        ctx.fillStyle = overlay.bgColor;
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.min(14, size * 0.2));
        ctx.fill();
      }
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      let cursorX = -totalLineW / 2;
      words.forEach((word, wIdx) => {
        const ww = ctx.measureText(word).width;
        const fill = wIdx <= activeIdx ? overlay.secondaryColor || "#f472b6" : overlay.color;
        drawTextWithStrokeAndShadow(
          ctx,
          word,
          cursorX,
          0,
          fill,
          overlay.strokeColor,
          strokeW * 0.7,
          overlay.shadowColor,
          (overlay.shadowBlur ?? 0) * baseScale
        );
        cursorX += ww + spaceW;
      });
    } else {
      // plain, outline-shadow, subtitle, generic
      if (overlay.bgColor) {
        ctx.fillStyle = overlay.bgColor;
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, Math.min(18, size * 0.28));
        ctx.fill();
      }
      setTextAlign();
      lines.forEach((l, idx) => {
        const ly = -((lines.length - 1) * lineHeight) / 2 + idx * lineHeight;
        drawTextWithStrokeAndShadow(
          ctx,
          l,
          getAlignedX(maxLineW),
          ly,
          overlay.color,
          overlay.strokeColor,
          strokeW,
          overlay.shadowColor,
          (overlay.shadowBlur ?? 0) * baseScale
        );
      });
    }
  }

  // Selection handles (drawn in rotated local frame on canvas stage, never thumbnails/export)
  if (isSelected && !isThumbnail) {
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#a855f7";
    ctx.lineWidth = Math.max(1.5, 2 * baseScale);
    ctx.setLineDash([5, 3]);
    ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
    ctx.setLineDash([]);

    // Rotate handle stem + circle at top-center
    const rotLocalY = -boxH / 2 - 22 * baseScale;
    ctx.beginPath();
    ctx.moveTo(0, -boxH / 2);
    ctx.lineTo(0, rotLocalY);
    ctx.strokeStyle = "#a855f7";
    ctx.lineWidth = Math.max(1.2, 1.5 * baseScale);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, rotLocalY, Math.max(5, 6 * baseScale), 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#a855f7";
    ctx.stroke();

    // Bottom-right resize corner square handle
    const hs = Math.max(8, 10 * baseScale);
    ctx.fillStyle = "#a855f7";
    ctx.fillRect(boxW / 2 - hs / 2, boxH / 2 - hs / 2, hs, hs);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(boxW / 2 - hs / 2, boxH / 2 - hs / 2, hs, hs);
  }

  ctx.restore();

  // Compute world-space handle coordinates for exact pointer hit testing
  const rad = (overlay.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rotLocalY = -boxH / 2 - 22 * baseScale;
  const rotateHandleX = anchorCenterX + (0 * cos - rotLocalY * sin);
  const rotateHandleY = anchorCenterY + (0 * sin + rotLocalY * cos);
  const resizeHandleX = anchorCenterX + ((boxW / 2) * cos - (boxH / 2) * sin);
  const resizeHandleY = anchorCenterY + ((boxW / 2) * sin + (boxH / 2) * cos);

  return {
    cx: anchorCenterX,
    cy: anchorCenterY,
    w: boxW,
    h: boxH,
    rotation: overlay.rotation,
    resizeHandleX,
    resizeHandleY,
    rotateHandleX,
    rotateHandleY,
  };
}
