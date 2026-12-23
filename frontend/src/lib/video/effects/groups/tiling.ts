import { BASE_EFFECT_SETTINGS, EffectModuleDefinition } from "../types";

export const TILING_EFFECT_MODULES: EffectModuleDefinition[] = [
  {
    id: "vertical",
    label: "Vertical",
    group: "tiling",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 100, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      float cols = 4.0;
      float rows = 4.0;
      vec2 tileUv = vec2(fract(v_uv.x * cols), fract(v_uv.y * rows + u_time * 0.15 * (u_speed - 1.0)));
      vec4 tiled = texture2D(u_tex, tileUv);
      vec4 orig = texture2D(u_tex, v_uv);
      gl_FragColor = mix(orig, tiled, u_intensity);
    `,
  },
  {
    id: "radial",
    label: "Radial",
    group: "tiling",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 100, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      float cols = 4.0;
      float rows = 4.0;
      float rowIdx = floor(v_uv.y * rows);
      float stagger = mod(rowIdx, 2.0) * 0.5;
      vec2 tileUv = vec2(fract(v_uv.x * cols + stagger + u_time * 0.12 * (u_speed - 1.0)), fract(v_uv.y * rows));
      vec4 tiled = texture2D(u_tex, tileUv);
      vec4 orig = texture2D(u_tex, v_uv);
      gl_FragColor = mix(orig, tiled, u_intensity);
    `,
  },
  {
    id: "kaleidoscope",
    label: "Kaleidoscope",
    group: "tiling",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 100, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      vec2 p = v_uv - 0.5;
      p.x *= u_aspect;
      float r = length(p);
      float a = atan(p.y, p.x) + u_time * 0.35 * u_speed;
      float seg = 6.2831853 / 8.0;
      a = mod(a, seg);
      a = abs(a - seg * 0.5);
      vec2 kUv = vec2(cos(a), sin(a)) * r * 1.15;
      kUv.x /= max(0.001, u_aspect);
      vec2 srcUv = clamp(kUv + 0.5, 0.0, 1.0);
      gl_FragColor = mix(texture2D(u_tex, v_uv), texture2D(u_tex, srcUv), u_intensity);
    `,
  },
];
