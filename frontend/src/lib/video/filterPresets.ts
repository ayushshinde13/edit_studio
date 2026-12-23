import { FilterGradeParams, NEUTRAL_FILTER_PARAMS } from "./webglFilterEngine";

export type FilterGroupId =
  | "default"
  | "cinematic"
  | "seasons"
  | "tones"
  | "scene"
  | "bw"
  | "creative"
  | "duotone"
  | "overlay";

export type FilterPresetId = string;

export interface VideoFilterPreset {
  id: string;
  label: string;
  group: FilterGroupId;
  isPremium?: boolean;
  params: FilterGradeParams;
}

function makeFilter(
  id: string,
  label: string,
  group: FilterGroupId,
  overrides: Partial<FilterGradeParams>,
  isPremium = false
): VideoFilterPreset {
  return {
    id,
    label,
    group,
    isPremium,
    params: {
      ...NEUTRAL_FILTER_PARAMS,
      ...overrides,
    },
  };
}

/**
 * Organized by group in code, rendered as one continuous 2-column grid in the Filters panel.
 * Total: "None" + 45 WebGL shader filters (8 marked isPremium).
 */
export const VIDEO_FILTER_PRESETS: VideoFilterPreset[] = [
  // -------------------- DEFAULT (1) --------------------
  makeFilter("none", "None", "default", {}),

  // -------------------- CINEMATIC (9) --------------------
  makeFilter(
    "retro",
    "Retro",
    "cinematic",
    {
      exposure: -0.02,
      contrast: 1.12,
      saturation: 1.08,
      temperature: 0.24,
      tint: -0.06,
      shadowColor: [0.32, 0.22, 0.14],
      shadowAmount: 0.42,
      highlightColor: [0.96, 0.84, 0.62],
      highlightAmount: 0.36,
      fade: 0.04,
      grain: 0.055,
      vignette: 0.28,
      lutPoints: {
        master: [
          [0, 0.03],
          [0.25, 0.24],
          [0.75, 0.78],
          [1, 0.96],
        ],
      },
      lutAmount: 0.65,
    },
    true
  ),
  makeFilter("orange-teal", "Orange and teal", "cinematic", {
    contrast: 1.16,
    saturation: 1.24,
    temperature: 0.14,
    shadowColor: [0.05, 0.42, 0.48],
    shadowAmount: 0.65,
    highlightColor: [0.96, 0.56, 0.24],
    highlightAmount: 0.55,
  }),
  makeFilter("bold-blue", "Bold and blue", "cinematic", {
    exposure: -0.02,
    contrast: 1.18,
    saturation: 1.22,
    temperature: -0.18,
    shadowColor: [0.04, 0.26, 0.24],
    shadowAmount: 0.45,
    highlightColor: [0.35, 0.52, 0.96],
    highlightAmount: 0.52,
  }),
  makeFilter("golden-hour", "Golden hour", "cinematic", {
    exposure: 0.08,
    contrast: 1.08,
    saturation: 1.26,
    temperature: 0.34,
    shadowColor: [0.36, 0.22, 0.08],
    shadowAmount: 0.32,
    highlightColor: [0.98, 0.76, 0.32],
    highlightAmount: 0.52,
  }),
  makeFilter("vibrant-vlogger", "Vibrant vlogger", "cinematic", {
    exposure: 0.06,
    contrast: 1.14,
    saturation: 1.38,
    temperature: 0.05,
    shadowColor: [0.08, 0.22, 0.14],
    shadowAmount: 0.22,
    highlightColor: [0.76, 0.92, 1.0],
    highlightAmount: 0.32,
  }),
  makeFilter("purple-undertone", "Purple undertone", "cinematic", {
    exposure: -0.03,
    contrast: 1.08,
    saturation: 1.08,
    tint: 0.26,
    shadowColor: [0.36, 0.14, 0.52],
    shadowAmount: 0.48,
    highlightColor: [0.76, 0.62, 0.94],
    highlightAmount: 0.34,
    fade: 0.04,
  }),
  makeFilter(
    "winter-sunset",
    "Winter sunset",
    "cinematic",
    {
      exposure: 0.04,
      contrast: 1.08,
      saturation: 1.12,
      temperature: 0.06,
      tint: 0.22,
      shadowColor: [0.32, 0.18, 0.38],
      shadowAmount: 0.44,
      highlightColor: [0.96, 0.74, 0.76],
      highlightAmount: 0.42,
      fade: 0.04,
    },
    true
  ),
  makeFilter("35mm", "35mm", "cinematic", {
    contrast: 1.14,
    saturation: 0.94,
    temperature: 0.08,
    shadowColor: [0.08, 0.24, 0.34],
    shadowAmount: 0.48,
    highlightColor: [0.96, 0.9, 0.76],
    highlightAmount: 0.34,
    fade: 0.03,
    grain: 0.045,
    vignette: 0.22,
    lutPoints: {
      master: [
        [0, 0.02],
        [0.3, 0.27],
        [0.7, 0.74],
        [1, 0.97],
      ],
    },
    lutAmount: 0.55,
  }),
  makeFilter("contrast", "Contrast", "cinematic", {
    contrast: 1.36,
    saturation: 1.08,
    fade: 0.02,
  }),

  // -------------------- SEASONS AND PLACES (7) --------------------
  makeFilter("fall", "Fall", "seasons", {
    contrast: 1.14,
    saturation: 1.24,
    temperature: 0.26,
    tint: -0.08,
    shadowColor: [0.18, 0.24, 0.06],
    shadowAmount: 0.42,
    highlightColor: [0.94, 0.68, 0.24],
    highlightAmount: 0.4,
  }),
  makeFilter("winter", "Winter", "seasons", {
    contrast: 1.16,
    saturation: 1.05,
    temperature: -0.35,
    tint: 0.14,
    shadowColor: [0.14, 0.08, 0.62],
    shadowAmount: 0.66,
    highlightColor: [0.72, 0.86, 1.0],
    highlightAmount: 0.36,
  }),
  makeFilter("old-western", "Old Western", "seasons", {
    exposure: -0.04,
    contrast: 1.16,
    saturation: 0.42,
    temperature: 0.36,
    shadowColor: [0.38, 0.22, 0.12],
    shadowAmount: 0.62,
    highlightColor: [0.92, 0.8, 0.64],
    highlightAmount: 0.52,
    fade: 0.05,
    grain: 0.05,
    vignette: 0.34,
  }),
  makeFilter("warm-coastline", "Warm coastline", "seasons", {
    exposure: 0.05,
    contrast: 1.06,
    saturation: 1.12,
    temperature: 0.14,
    shadowColor: [0.14, 0.26, 0.34],
    shadowAmount: 0.26,
    highlightColor: [0.98, 0.86, 0.68],
    highlightAmount: 0.32,
    fade: 0.03,
  }),
  makeFilter("cool-coastline", "Cool coastline", "seasons", {
    exposure: 0.04,
    contrast: 1.06,
    saturation: 1.08,
    temperature: -0.22,
    tint: -0.04,
    shadowColor: [0.12, 0.32, 0.42],
    shadowAmount: 0.36,
    highlightColor: [0.84, 0.94, 0.98],
    highlightAmount: 0.28,
  }),
  makeFilter(
    "warm-countryside",
    "Warm countryside",
    "seasons",
    {
      exposure: 0.06,
      contrast: 1.08,
      saturation: 1.18,
      temperature: 0.22,
      tint: -0.06,
      shadowColor: [0.22, 0.2, 0.1],
      shadowAmount: 0.28,
      highlightColor: [0.94, 0.82, 0.56],
      highlightAmount: 0.34,
    },
    true
  ),
  makeFilter(
    "cool-countryside",
    "Cool countryside",
    "seasons",
    {
      exposure: 0.02,
      contrast: 1.08,
      saturation: 0.92,
      temperature: -0.16,
      tint: -0.14,
      shadowColor: [0.1, 0.26, 0.22],
      shadowAmount: 0.32,
      highlightColor: [0.82, 0.92, 0.88],
      highlightAmount: 0.26,
      fade: 0.02,
    },
    true
  ),

  // -------------------- TONES (7) --------------------
  makeFilter("golden", "Golden", "tones", {
    exposure: 0.04,
    contrast: 1.06,
    saturation: 1.24,
    temperature: 0.32,
    shadowColor: [0.42, 0.28, 0.12],
    shadowAmount: 0.38,
    highlightColor: [0.98, 0.84, 0.44],
    highlightAmount: 0.44,
    fade: 0.03,
  }),
  makeFilter(
    "dreamscape",
    "Dreamscape",
    "tones",
    {
      exposure: 0.08,
      contrast: 0.92,
      saturation: 1.12,
      temperature: -0.14,
      tint: 0.14,
      shadowColor: [0.24, 0.22, 0.48],
      shadowAmount: 0.34,
      highlightColor: [0.84, 0.86, 1.0],
      highlightAmount: 0.38,
      fade: 0.06,
    },
    true
  ),
  makeFilter(
    "sunrise",
    "Sunrise",
    "tones",
    {
      exposure: 0.08,
      contrast: 1.04,
      saturation: 1.22,
      temperature: 0.24,
      tint: 0.16,
      shadowColor: [0.32, 0.16, 0.24],
      shadowAmount: 0.28,
      highlightColor: [0.98, 0.68, 0.56],
      highlightAmount: 0.44,
      fade: 0.03,
    },
    true
  ),
  makeFilter("warm-tone-film", "Warm tone film", "tones", {
    contrast: 1.18,
    saturation: 1.12,
    temperature: 0.2,
    shadowColor: [0.26, 0.18, 0.12],
    shadowAmount: 0.34,
    highlightColor: [0.96, 0.84, 0.66],
    highlightAmount: 0.36,
    grain: 0.04,
  }),
  makeFilter(
    "cool-tone",
    "Cool tone",
    "tones",
    {
      exposure: 0.02,
      contrast: 1.08,
      saturation: 0.9,
      temperature: -0.24,
      tint: -0.04,
      shadowColor: [0.14, 0.22, 0.38],
      shadowAmount: 0.36,
      highlightColor: [0.82, 0.9, 1.0],
      highlightAmount: 0.32,
      fade: 0.03,
    },
    true
  ),
  makeFilter("pastel-dreams", "Pastel dreams", "tones", {
    exposure: 0.12,
    contrast: 0.86,
    saturation: 1.08,
    tint: 0.14,
    shadowColor: [0.36, 0.28, 0.42],
    shadowAmount: 0.22,
    highlightColor: [1.0, 0.84, 0.92],
    highlightAmount: 0.38,
    fade: 0.09,
  }),
  makeFilter("increased", "Increased", "tones", {
    exposure: 0.03,
    contrast: 1.28,
    saturation: 1.28,
  }),

  // -------------------- SCENE (5) --------------------
  makeFilter("scenery", "Scenery", "scene", {
    contrast: 1.14,
    saturation: 1.3,
    temperature: 0.04,
    highlightColor: [0.86, 0.94, 1.0],
    highlightAmount: 0.2,
  }),
  makeFilter("portrait", "Portrait", "scene", {
    exposure: 0.06,
    contrast: 0.96,
    saturation: 1.02,
    temperature: 0.1,
    highlightColor: [0.98, 0.86, 0.74],
    highlightAmount: 0.26,
    fade: 0.02,
  }),
  makeFilter("indoors", "Indoors", "scene", {
    exposure: 0.16,
    contrast: 1.04,
    saturation: 1.06,
    temperature: -0.06,
  }),
  makeFilter("outdoors", "Outdoors", "scene", {
    exposure: 0.04,
    contrast: 1.12,
    saturation: 1.18,
    temperature: 0.1,
    highlightColor: [0.98, 0.9, 0.72],
    highlightAmount: 0.24,
  }),
  makeFilter("muted", "Muted", "scene", {
    contrast: 0.92,
    saturation: 0.58,
    fade: 0.08,
  }),

  // -------------------- BLACK AND WHITE (5) --------------------
  makeFilter("bw-1", "Black & white 1", "bw", {
    saturation: 0,
    contrast: 1.18,
    exposure: 0.03,
  }),
  makeFilter("bw-2", "Black & white 2", "bw", {
    saturation: 0,
    contrast: 1.34,
    exposure: -0.02,
  }),
  makeFilter(
    "soft-bw",
    "Soft B&W",
    "bw",
    {
      saturation: 0.24,
      contrast: 0.94,
      temperature: 0.14,
      shadowColor: [0.42, 0.34, 0.3],
      shadowAmount: 0.35,
      fade: 0.08,
    },
    true
  ),
  makeFilter("muted-bw", "Muted B&W", "bw", {
    saturation: 0,
    contrast: 0.94,
    exposure: 0.05,
    fade: 0.14,
  }),
  makeFilter("gloomy", "Gloomy", "bw", {
    saturation: 0,
    contrast: 2.05,
    exposure: -0.04,
    vignette: 0.25,
    lutPoints: {
      master: [
        [0, 0],
        [0.32, 0.06],
        [0.68, 0.92],
        [1, 1],
      ],
    },
    lutAmount: 0.75,
  }),

  // -------------------- CREATIVE (2) --------------------
  makeFilter("deep-fried", "Deep fried", "creative", {
    exposure: 0.08,
    contrast: 1.72,
    saturation: 2.15,
    temperature: 0.24,
    grain: 0.14,
    lutPoints: {
      master: [
        [0, 0],
        [0.25, 0.12],
        [0.75, 0.94],
        [1, 1],
      ],
    },
    lutAmount: 0.7,
  }),
  makeFilter("euphoric", "Euphoric", "creative", {
    contrast: 1.24,
    saturation: 1.42,
    temperature: -0.26,
    tint: 0.28,
    shadowColor: [0.06, 0.12, 0.74],
    shadowAmount: 0.85,
    highlightColor: [0.74, 0.42, 0.98],
    highlightAmount: 0.65,
    vignette: 0.22,
  }),

  // -------------------- DUOTONE (4) --------------------
  makeFilter("duotone-yellow-orange", "Yellow and orange duotone", "duotone", {
    contrast: 1.12,
    duotoneDark: [0.85, 0.32, 0.02],
    duotoneLight: [1.0, 0.94, 0.16],
    duotoneAmount: 0.96,
  }),
  makeFilter("duotone-pink-purple", "Pink and purple duotone", "duotone", {
    contrast: 1.14,
    duotoneDark: [0.32, 0.02, 0.65],
    duotoneLight: [0.98, 0.38, 0.96],
    duotoneAmount: 0.96,
  }),
  makeFilter("duotone-blue-pink", "Blue and pink duotone", "duotone", {
    contrast: 1.14,
    duotoneDark: [0.22, 0.16, 0.88],
    duotoneLight: [0.98, 0.56, 0.98],
    duotoneAmount: 0.96,
  }),
  makeFilter("duotone-green-blue", "Green and blue duotone", "duotone", {
    contrast: 1.12,
    duotoneDark: [0.06, 0.28, 0.62],
    duotoneLight: [0.04, 0.92, 0.54],
    duotoneAmount: 0.96,
  }),

  // -------------------- COLOR OVERLAY (6) --------------------
  makeFilter("overlay-white", "White overlay", "overlay", {
    overlayColor: [1.0, 1.0, 1.0],
    overlayOpacity: 0.36,
    overlayMode: 0,
  }),
  makeFilter("overlay-black", "Black overlay", "overlay", {
    overlayColor: [0.02, 0.02, 0.02],
    overlayOpacity: 0.48,
    overlayMode: 0,
  }),
  makeFilter("overlay-yellow", "Yellow overlay", "overlay", {
    overlayColor: [0.98, 0.92, 0.14],
    overlayOpacity: 0.36,
    overlayMode: 0,
  }),
  makeFilter("overlay-orange", "Orange overlay", "overlay", {
    overlayColor: [0.98, 0.58, 0.14],
    overlayOpacity: 0.38,
    overlayMode: 0,
  }),
  makeFilter("overlay-red", "Red overlay", "overlay", {
    overlayColor: [0.92, 0.16, 0.14],
    overlayOpacity: 0.38,
    overlayMode: 0,
  }),
  makeFilter("overlay-pink", "Pink overlay", "overlay", {
    overlayColor: [0.96, 0.44, 0.78],
    overlayOpacity: 0.38,
    overlayMode: 0,
  }),
];

export const VIDEO_FILTER_PRESET_MAP: Record<string, VideoFilterPreset> = Object.fromEntries(
  VIDEO_FILTER_PRESETS.map((f) => [f.id, f])
);
