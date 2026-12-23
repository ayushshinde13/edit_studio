import { BASE_EFFECT_SETTINGS, EffectModuleDefinition } from "../types";

export const MOTION_EFFECT_MODULES: EffectModuleDefinition[] = [
  {
    id: "flash",
    label: "Flash",
    group: "motion",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 75, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      float cycle = mod(u_time * 1.15 * u_speed, 1.0);
      float flashAmt = (1.0 - smoothstep(0.0, 0.24, cycle)) * step(cycle, 0.24) * 0.85 * u_intensity;
      gl_FragColor = vec4(mix(tex.rgb, vec3(1.0), flashAmt), tex.a);
    `,
  },
  {
    id: "pulse",
    label: "Pulse",
    group: "motion",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 70, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      float beat = abs(sin(u_time * 3.14159265 * 2.0 * u_speed));
      float zoom = 1.0 + beat * 0.22 * u_intensity;
      vec2 uv = (v_uv - 0.5) / zoom + 0.5;
      gl_FragColor = sampleClamped(uv);
    `,
  },
  {
    id: "spin",
    label: "Spin",
    group: "motion",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 100, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      float deg = u_time * 150.0 * u_speed * u_intensity;
      vec2 uv = rotateUv(v_uv, deg, u_aspect);
      gl_FragColor = sampleClamped(uv);
    `,
  },
  {
    id: "rotate",
    label: "Rotate",
    group: "motion",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 100, angle: 90 },
    controls: ["angle", "intensity"],
    fragmentBody: `
      vec2 uv = rotateUv(v_uv, -u_angle * u_intensity, u_aspect);
      gl_FragColor = sampleClamped(uv);
    `,
  },
  {
    id: "crash-zoom",
    label: "Crash zoom",
    group: "motion",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 85, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      float p = clamp((u_time * u_speed) / 0.5, 0.0, 1.0);
      float eased = 1.0 - pow(1.0 - p, 3.0);
      float zoom = 1.0 + eased * 0.9 * u_intensity;
      vec2 uv = (v_uv - 0.5) / zoom + 0.5;
      gl_FragColor = sampleClamped(uv);
    `,
  },
  {
    id: "slow-zoom",
    label: "Slow zoom",
    group: "motion",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 80, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      float p = clamp((u_time * u_speed) / max(0.5, u_duration), 0.0, 1.0);
      float zoom = 1.0 + p * 0.36 * u_intensity;
      vec2 uv = (v_uv - 0.5) / zoom + 0.5;
      gl_FragColor = sampleClamped(uv);
    `,
  },
  {
    id: "slow-zoom-random",
    label: "Slow zoom random",
    group: "motion",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 85, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      float p = clamp((u_time * u_speed) / max(0.5, u_duration), 0.0, 1.0);
      vec2 focus = vec2(
        0.28 + fxHash11(u_seed + 1.7) * 0.44,
        0.28 + fxHash11(u_seed + 5.3) * 0.44
      );
      float zoom = 1.0 + p * 0.45 * u_intensity;
      vec2 uv = (v_uv - focus) / zoom + focus;
      gl_FragColor = sampleClamped(uv);
    `,
  },
];
