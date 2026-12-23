import { BASE_EFFECT_SETTINGS, EffectModuleDefinition } from "./types";
import { MOTION_EFFECT_MODULES } from "./groups/motion";
import { RETRO_GLITCH_EFFECT_MODULES } from "./groups/retroGlitch";
import { COLOR_LIGHT_EFFECT_MODULES } from "./groups/colorLight";
import { BLUR_STYLIZE_EFFECT_MODULES } from "./groups/blurStylize";
import { TILING_EFFECT_MODULES } from "./groups/tiling";
import { KEYING_EFFECT_MODULES } from "./groups/keying";

export const NONE_EFFECT_MODULE: EffectModuleDefinition = {
  id: "none",
  label: "None",
  group: "default",
  defaultSettings: { ...BASE_EFFECT_SETTINGS },
  controls: [],
  fragmentBody: `
    gl_FragColor = texture2D(u_tex, v_uv);
  `,
};

const ALL_NON_DEFAULT_MODULES: EffectModuleDefinition[] = [
  ...MOTION_EFFECT_MODULES,
  ...RETRO_GLITCH_EFFECT_MODULES,
  ...COLOR_LIGHT_EFFECT_MODULES,
  ...BLUR_STYLIZE_EFFECT_MODULES,
  ...TILING_EFFECT_MODULES,
  ...KEYING_EFFECT_MODULES,
];

const BY_ID: Record<string, EffectModuleDefinition> = Object.fromEntries(
  ALL_NON_DEFAULT_MODULES.map((m) => [m.id, m])
);

// Continuous UI display order matching the Effects screenshots ("None" + 27 effects)
const DISPLAY_ORDER: string[] = [
  "flash",
  "pulse",
  "spin",
  "vhs",
  "rotate",
  "vaporwave",
  "chromatic",
  "crash-zoom",
  "slow-zoom",
  "slow-zoom-random",
  "green-screen",
  "bw-removal",
  "blur",
  "blur-fill",
  "filmic",
  "glitch",
  "disco",
  "color-shift",
  "glass",
  "comic",
  "retro-graphics",
  "vertical",
  "radial",
  "smoke",
  "kaleidoscope",
  "glow",
  "diffusion",
];

export const VIDEO_EFFECT_MODULES: EffectModuleDefinition[] = [
  NONE_EFFECT_MODULE,
  ...DISPLAY_ORDER.map((id) => BY_ID[id]).filter(Boolean),
];

export const VIDEO_EFFECT_MAP: Record<string, EffectModuleDefinition> = Object.fromEntries(
  VIDEO_EFFECT_MODULES.map((m) => [m.id, m])
);

export * from "./types";
