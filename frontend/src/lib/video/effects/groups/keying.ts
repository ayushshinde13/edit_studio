import { BASE_EFFECT_SETTINGS, EffectModuleDefinition } from "../types";

export const KEYING_EFFECT_MODULES: EffectModuleDefinition[] = [
  {
    id: "green-screen",
    label: "Green screen",
    group: "keying",
    defaultSettings: {
      ...BASE_EFFECT_SETTINGS,
      intensity: 100,
      keyColor: "#22c55e",
      tolerance: 38,
      softness: 18,
      spill: 55,
    },
    controls: ["keyColor", "tolerance", "softness", "spill"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      float cbKey = -0.168736 * u_keyColor.r - 0.331264 * u_keyColor.g + 0.5 * u_keyColor.b;
      float crKey = 0.5 * u_keyColor.r - 0.418688 * u_keyColor.g - 0.081312 * u_keyColor.b;
      float cbPix = -0.168736 * tex.r - 0.331264 * tex.g + 0.5 * tex.b;
      float crPix = 0.5 * tex.r - 0.418688 * tex.g - 0.081312 * tex.b;
      float dist = distance(vec2(cbPix, crPix), vec2(cbKey, crKey));
      float tol = 0.05 + u_tolerance * 0.45;
      float soft = 0.02 + u_softness * 0.35;
      float mask = smoothstep(tol, tol + soft, dist);

      float spillMask = 1.0 - smoothstep(tol, tol + soft * 2.2, dist);
      float luma = dot(tex.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 despill = mix(tex.rgb, vec3(luma), clamp(spillMask * u_spill, 0.0, 0.85));
      float alpha = tex.a * mix(1.0, mask, u_intensity);
      gl_FragColor = vec4(despill, alpha);
    `,
  },
  {
    id: "bw-removal",
    label: "Black/white removal",
    group: "keying",
    defaultSettings: {
      ...BASE_EFFECT_SETTINGS,
      intensity: 100,
      keyMode: "black",
      tolerance: 25,
      softness: 16,
    },
    controls: ["keyMode", "tolerance", "softness"],
    fragmentBody: `
      vec4 tex = texture2D(u_tex, v_uv);
      float luma = dot(tex.rgb, vec3(0.2126, 0.7152, 0.0722));
      float thresh = 0.04 + u_tolerance * 0.82;
      float soft = 0.02 + u_softness * 0.35;
      float mask = u_keyMode > 0.5
        ? 1.0 - smoothstep(1.0 - thresh - soft, 1.0 - thresh, luma)
        : smoothstep(thresh, thresh + soft, luma);
      gl_FragColor = vec4(tex.rgb, tex.a * mix(1.0, mask, u_intensity));
    `,
  },
];
