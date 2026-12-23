import { BASE_EFFECT_SETTINGS, EffectModuleDefinition } from "../types";

export const RETRO_GLITCH_EFFECT_MODULES: EffectModuleDefinition[] = [
  {
    id: "vhs",
    label: "VHS",
    group: "retro-glitch",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 80, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      float t = u_time * u_speed;
      float trackBand = smoothstep(0.84, 0.96, sin(v_uv.y * 9.0 + t * 3.5));
      float jitter = (fxHash12(vec2(floor(v_uv.y * 120.0), floor(t * 24.0 + u_seed))) - 0.5) * 0.012 * u_intensity;
      vec2 uv = v_uv + vec2(jitter + trackBand * 0.008 * u_intensity, 0.0);
      float shift = 0.004 * u_intensity;
      vec4 base = sampleClamped(uv);
      float r = sampleClamped(uv + vec2(shift, 0.0)).r;
      float b = sampleClamped(uv - vec2(shift, 0.0)).b;
      vec3 col = vec3(r, base.g, b);
      float scan = 0.92 + 0.08 * sin(v_uv.y * u_resolution.y * 1.4);
      float snow = (fxHash12(v_uv * u_resolution * 0.5 + t * 19.0) - 0.5) * 0.14 * u_intensity;
      col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) + vec3(0.05, 0.03, 0.0), 0.18 * u_intensity);
      col = col * scan + snow;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), base.a);
    `,
  },
  {
    id: "vaporwave",
    label: "Vaporwave",
    group: "retro-glitch",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 80, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      float shift = 0.005 * u_intensity;
      float r = texture2D(u_tex, clamp(v_uv + vec2(shift, 0.0), 0.0, 1.0)).r;
      float b = texture2D(u_tex, clamp(v_uv - vec2(shift, 0.0), 0.0, 1.0)).b;
      vec3 base = vec3(r, tex.g, b);
      vec3 vapor = mix(base, vec3(0.68, 0.44, 0.96) * base + vec3(0.18, 0.06, 0.24), 0.55 * u_intensity);
      float grain = (fxHash12(v_uv * 320.0 + u_time * 12.0 * u_speed + u_seed) - 0.5) * 0.12 * u_intensity;
      float scan = 0.95 + 0.05 * sin(v_uv.y * 220.0);
      gl_FragColor = vec4(clamp(mix(tex.rgb, vapor * scan + grain, u_intensity), 0.0, 1.0), tex.a);
    `,
  },
  {
    id: "chromatic",
    label: "Chromatic aberration",
    group: "retro-glitch",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 80, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      float off = (0.012 + 0.004 * sin(u_time * 3.0 * u_speed)) * u_intensity;
      float r = texture2D(u_tex, clamp(v_uv + vec2(off, 0.0), 0.0, 1.0)).r;
      float b = texture2D(u_tex, clamp(v_uv - vec2(off, 0.003 * u_intensity), 0.0, 1.0)).b;
      gl_FragColor = vec4(r, tex.g, b, tex.a);
    `,
  },
  {
    id: "filmic",
    label: "Filmic",
    group: "retro-glitch",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 80, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      vec3 warm = vec3(tex.r * 1.04 + 0.02, tex.g * 1.0, tex.b * 0.91);
      warm = (warm - 0.5) * 1.14 + 0.5;
      float flicker = 1.0 + (fxHash11(floor(u_time * 18.0 * u_speed) + u_seed) - 0.5) * 0.05;
      float grain = (fxHash12(v_uv * vec2(420.0, 420.0) + u_time * 16.0) - 0.5) * 0.08;
      float dist = distance(v_uv, vec2(0.5));
      float vig = 1.0 - smoothstep(0.32, 0.85, dist) * 0.5;
      vec3 film = clamp((warm * flicker + grain) * vig, 0.0, 1.0);
      gl_FragColor = vec4(mix(tex.rgb, film, u_intensity), tex.a);
    `,
  },
  {
    id: "glitch",
    label: "Glitch",
    group: "retro-glitch",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 75, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      float stepT = floor(u_time * 14.0 * u_speed);
      float pulse = step(0.42, fxHash11(stepT + u_seed * 1.37));
      float bandY = floor(v_uv.y * 18.0);
      float bandNoise = fxHash12(vec2(bandY, stepT + u_seed)) * 2.0 - 1.0;
      float jitter = pulse * step(0.65, abs(bandNoise)) * bandNoise * 0.095 * u_intensity;
      vec2 uv = vec2(v_uv.x + jitter, v_uv.y);
      float split = (0.008 + pulse * 0.024) * u_intensity;
      float r = texture2D(u_tex, clamp(uv + vec2(split, 0.0), 0.0, 1.0)).r;
      float g = texture2D(u_tex, clamp(uv, 0.0, 1.0)).g;
      float b = texture2D(u_tex, clamp(uv - vec2(split, 0.004), 0.0, 1.0)).b;
      float a = texture2D(u_tex, clamp(uv, 0.0, 1.0)).a;
      gl_FragColor = vec4(r, g, b, a);
    `,
  },
  {
    id: "retro-graphics",
    label: "Retro graphics",
    group: "retro-glitch",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 80 },
    controls: ["intensity"],
    fragmentBody: `
      float cells = mix(120.0, 44.0, u_intensity);
      vec2 gridUv = (floor(v_uv * vec2(cells, cells * (1.0 / max(0.3, u_aspect)))) + 0.5) /
        vec2(cells, cells * (1.0 / max(0.3, u_aspect)));
      vec4 tex = texture2D(u_tex, clamp(gridUv, 0.0, 1.0));
      float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
      vec3 faded = mix(vec3(lum), tex.rgb, 0.72) * 0.94 + vec3(0.04, 0.03, 0.05);
      float dotPrint = 0.95 + 0.05 * sin(v_uv.x * cells * 3.14159) * sin(v_uv.y * cells * 3.14159);
      gl_FragColor = vec4(clamp(faded * dotPrint, 0.0, 1.0), tex.a);
    `,
  },
];
