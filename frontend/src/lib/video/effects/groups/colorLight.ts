import { BASE_EFFECT_SETTINGS, EffectModuleDefinition } from "../types";

export const COLOR_LIGHT_EFFECT_MODULES: EffectModuleDefinition[] = [
  {
    id: "disco",
    label: "Disco",
    group: "color-light",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 78, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      float stepIdx = mod(floor(u_time * 2.8 * u_speed), 4.0);
      vec3 tint = vec3(0.18, 0.85, 0.75);
      if (stepIdx > 2.5) tint = vec3(0.24, 0.52, 0.98);
      else if (stepIdx > 1.5) tint = vec3(0.98, 0.82, 0.12);
      else if (stepIdx > 0.5) tint = vec3(0.94, 0.28, 0.68);
      vec3 tinted = mix(tex.rgb, tex.rgb * tint * 1.45 + tint * 0.18, 0.62 * u_intensity);
      gl_FragColor = vec4(clamp(tinted, 0.0, 1.0), tex.a);
    `,
  },
  {
    id: "color-shift",
    label: "Color shift",
    group: "color-light",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 85, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      vec3 hsv = fxRgb2Hsv(tex.rgb);
      hsv.x = fract(hsv.x + u_time * 0.35 * u_speed);
      hsv.y = clamp(hsv.y * 1.18, 0.0, 1.0);
      vec3 shifted = fxHsv2Rgb(hsv);
      gl_FragColor = vec4(mix(tex.rgb, shifted, u_intensity), tex.a);
    `,
  },
  {
    id: "glow",
    label: "Glow",
    group: "color-light",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 78 },
    controls: ["intensity"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      vec2 px = (1.0 / max(u_resolution, vec2(1.0))) * 7.0;
      vec3 bloom = vec3(0.0);
      bloom += max(texture2D(u_tex, clamp(v_uv + vec2(-px.x, 0.0), 0.0, 1.0)).rgb - 0.5, 0.0);
      bloom += max(texture2D(u_tex, clamp(v_uv + vec2( px.x, 0.0), 0.0, 1.0)).rgb - 0.5, 0.0);
      bloom += max(texture2D(u_tex, clamp(v_uv + vec2(0.0, -px.y), 0.0, 1.0)).rgb - 0.5, 0.0);
      bloom += max(texture2D(u_tex, clamp(v_uv + vec2(0.0,  px.y), 0.0, 1.0)).rgb - 0.5, 0.0);
      bloom *= 0.65 * u_intensity;
      vec3 outRgb = tex.rgb + bloom * vec3(1.05, 0.96, 0.85);
      gl_FragColor = vec4(clamp(outRgb, 0.0, 1.0), tex.a);
    `,
  },
  {
    id: "diffusion",
    label: "Diffusion",
    group: "color-light",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 72 },
    controls: ["intensity"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      vec2 px = (1.0 / max(u_resolution, vec2(1.0))) * 5.0;
      vec3 soft = (
        texture2D(u_tex, clamp(v_uv + vec2(-px.x, -px.y), 0.0, 1.0)).rgb +
        texture2D(u_tex, clamp(v_uv + vec2( px.x, -px.y), 0.0, 1.0)).rgb +
        texture2D(u_tex, clamp(v_uv + vec2(-px.x,  px.y), 0.0, 1.0)).rgb +
        texture2D(u_tex, clamp(v_uv + vec2( px.x,  px.y), 0.0, 1.0)).rgb
      ) * 0.25;
      vec3 screenMix = 1.0 - (1.0 - tex.rgb) * (1.0 - soft * 0.55);
      gl_FragColor = vec4(clamp(mix(tex.rgb, screenMix, u_intensity), 0.0, 1.0), tex.a);
    `,
  },
  {
    id: "smoke",
    label: "Smoke",
    group: "color-light",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 78, speed: 1 },
    controls: ["intensity", "speed"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      vec2 p = v_uv * vec2(3.4, 2.8) + vec2(u_time * 0.14 * u_speed + u_seed, -u_time * 0.22 * u_speed);
      float n1 = fxFbm(p);
      float n2 = fxFbm(p * 1.7 + vec2(n1 * 1.3, -n1 * 0.9));
      float smoke = smoothstep(0.28, 0.85, n2);
      vec3 col = mix(tex.rgb * 0.86, vec3(0.76, 0.74, 0.68), smoke * 0.68 * u_intensity);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
    `,
  },
];
