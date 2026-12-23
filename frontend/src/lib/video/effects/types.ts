export type EffectGroupId =
  | "default"
  | "motion"
  | "retro-glitch"
  | "color-light"
  | "blur-stylize"
  | "tiling"
  | "keying";

export type EffectPresetId = string;

export interface ClipEffectSettings {
  intensity: number; // 0..100
  speed: number; // 0.25..3
  angle: number; // degrees (-180..180, default 90 for rotate)
  keyColor: string; // hex e.g. "#22c55e"
  keyMode: "black" | "white"; // for bw-removal
  tolerance: number; // 0..100
  softness: number; // 0..100
  spill: number; // 0..100
}

export type EffectSettingKey = keyof ClipEffectSettings;

export interface EffectModuleDefinition {
  id: string;
  label: string;
  group: EffectGroupId;
  defaultSettings: ClipEffectSettings;
  controls: EffectSettingKey[];
  /** GLSL fragment body receiving v_uv, u_tex, u_time, u_duration, u_intensity, u_speed, u_angle, u_keyColor, u_keyMode, u_tolerance, u_softness, u_spill, u_seed, u_resolution, u_aspect, and setting gl_FragColor. */
  fragmentBody: string;
}

export const BASE_EFFECT_SETTINGS: ClipEffectSettings = {
  intensity: 80,
  speed: 1,
  angle: 90,
  keyColor: "#22c55e",
  keyMode: "black",
  tolerance: 36,
  softness: 18,
  spill: 45,
};
