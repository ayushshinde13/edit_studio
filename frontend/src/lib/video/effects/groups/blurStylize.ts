import { BASE_EFFECT_SETTINGS, EffectModuleDefinition } from "../types";

export const BLUR_STYLIZE_EFFECT_MODULES: EffectModuleDefinition[] = [
  {
    id: "blur",
    label: "Blur",
    group: "blur-stylize",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 78 },
    controls: ["intensity"],
    fragmentBody: `
      vec2 px = (1.0 / max(u_resolution, vec2(1.0))) * (12.0 * u_intensity + 1.0);
      vec4 sum = vec4(0.0);
      sum += texture2D(u_tex, clamp(v_uv + vec2(-2.0, -2.0) * px, 0.0, 1.0)) * 0.06;
      sum += texture2D(u_tex, clamp(v_uv + vec2( 0.0, -2.0) * px, 0.0, 1.0)) * 0.09;
      sum += texture2D(u_tex, clamp(v_uv + vec2( 2.0, -2.0) * px, 0.0, 1.0)) * 0.06;
      sum += texture2D(u_tex, clamp(v_uv + vec2(-2.0,  0.0) * px, 0.0, 1.0)) * 0.09;
      sum += texture2D(u_tex, clamp(v_uv + vec2(-1.0, -1.0) * px, 0.0, 1.0)) * 0.11;
      sum += texture2D(u_tex, clamp(v_uv + vec2( 1.0, -1.0) * px, 0.0, 1.0)) * 0.11;
      sum += texture2D(u_tex, clamp(v_uv, 0.0, 1.0)) * 0.16;
      sum += texture2D(u_tex, clamp(v_uv + vec2(-1.0,  1.0) * px, 0.0, 1.0)) * 0.11;
      sum += texture2D(u_tex, clamp(v_uv + vec2( 1.0,  1.0) * px, 0.0, 1.0)) * 0.11;
      sum += texture2D(u_tex, clamp(v_uv + vec2( 2.0,  0.0) * px, 0.0, 1.0)) * 0.09;
      sum += texture2D(u_tex, clamp(v_uv + vec2(-2.0,  2.0) * px, 0.0, 1.0)) * 0.06;
      sum += texture2D(u_tex, clamp(v_uv + vec2( 0.0,  2.0) * px, 0.0, 1.0)) * 0.09;
      sum += texture2D(u_tex, clamp(v_uv + vec2( 2.0,  2.0) * px, 0.0, 1.0)) * 0.06;
      sum /= 1.20;
      gl_FragColor = mix(texture2D(u_tex, v_uv), sum, u_intensity);
    `,
  },
  {
    id: "blur-fill",
    label: "Blur fill",
    group: "blur-stylize",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 85 },
    controls: ["intensity"],
    fragmentBody: `
      vec4 fg = texture2D(u_tex, v_uv);
      if (fg.a > 0.7) {
        gl_FragColor = fg;
        return;
      }
      // Sample center cropped area with soft blur to fill letterbox or pillarbox bars
      vec2 bgUv = (v_uv - 0.5) * vec2(0.52, 0.52) + 0.5;
      vec2 px = (1.0 / max(u_resolution, vec2(1.0))) * (10.0 * u_intensity + 2.0);
      vec3 bg = vec3(0.0);
      bg += texture2D(u_tex, clamp(bgUv + vec2(-px.x, -px.y), 0.0, 1.0)).rgb;
      bg += texture2D(u_tex, clamp(bgUv + vec2( px.x, -px.y), 0.0, 1.0)).rgb;
      bg += texture2D(u_tex, clamp(bgUv + vec2(-px.x,  px.y), 0.0, 1.0)).rgb;
      bg += texture2D(u_tex, clamp(bgUv + vec2( px.x,  px.y), 0.0, 1.0)).rgb;
      bg = (bg * 0.25) * 0.76;
      vec3 outRgb = mix(bg, fg.rgb, fg.a);
      gl_FragColor = vec4(outRgb, 1.0);
    `,
  },
  {
    id: "glass",
    label: "Glass",
    group: "blur-stylize",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 78 },
    controls: ["intensity"],
    fragmentBody: `
      vec2 refractOff = vec2(
        sin(v_uv.y * 28.0) * 0.018,
        cos(v_uv.x * 28.0) * 0.018
      ) * u_intensity;
      vec2 uv = clamp(v_uv + refractOff, 0.0, 1.0);
      vec2 px = (1.0 / max(u_resolution, vec2(1.0))) * (8.0 * u_intensity + 1.0);
      vec4 sum = (
        texture2D(u_tex, clamp(uv + vec2(-px.x, -px.y), 0.0, 1.0)) +
        texture2D(u_tex, clamp(uv + vec2( px.x, -px.y), 0.0, 1.0)) +
        texture2D(u_tex, clamp(uv + vec2(-px.x,  px.y), 0.0, 1.0)) +
        texture2D(u_tex, clamp(uv + vec2( px.x,  px.y), 0.0, 1.0)) +
        texture2D(u_tex, uv)
      ) / 5.0;
      float sheen = 0.08 * (1.0 - v_uv.x + v_uv.y * 0.5) * u_intensity;
      gl_FragColor = vec4(clamp(sum.rgb + sheen, 0.0, 1.0), sum.a);
    `,
  },
  {
    id: "comic",
    label: "Comic",
    group: "blur-stylize",
    defaultSettings: { ...BASE_EFFECT_SETTINGS, intensity: 85 },
    controls: ["intensity"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      vec2 px = 1.3 / max(u_resolution, vec2(1.0));
      float lC = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
      float lR = dot(texture2D(u_tex, clamp(v_uv + vec2(px.x, 0.0), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
      float lD = dot(texture2D(u_tex, clamp(v_uv + vec2(0.0, px.y), 0.0, 1.0)).rgb, vec3(0.299, 0.587, 0.114));
      float edge = smoothstep(0.07, 0.22, abs(lC - lR) + abs(lC - lD));
      vec3 poster = floor(tex.rgb * 5.0 + 0.5) / 5.0;
      float halftone = 0.92 + 0.08 * sin(v_uv.x * u_resolution.x * 1.1) * sin(v_uv.y * u_resolution.y * 1.1);
      vec3 comicRgb = mix(poster * halftone, vec3(0.04), edge);
      gl_FragColor = vec4(mix(tex.rgb, comicRgb, u_intensity), tex.a);
    `,
  },
];
