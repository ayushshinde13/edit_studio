export interface FilterGradeParams {
  exposure: number; // -1..1 (0 neutral)
  contrast: number; // 0.3..2.5 (1 neutral)
  saturation: number; // 0..2.5 (1 neutral)
  temperature: number; // -1..1 (negative = cool blue, positive = warm amber)
  tint: number; // -1..1 (negative = green, positive = magenta)
  shadowColor: [number, number, number]; // 0..1 RGB
  shadowAmount: number; // 0..1
  highlightColor: [number, number, number]; // 0..1 RGB
  highlightAmount: number; // 0..1
  fade: number; // 0..0.45 black point lift
  grain: number; // 0..0.25 film grain amplitude
  vignette: number; // 0..1 edge darkening
  duotoneDark?: [number, number, number];
  duotoneLight?: [number, number, number];
  duotoneAmount?: number; // 0..1
  overlayColor?: [number, number, number];
  overlayOpacity?: number; // 0..1
  overlayMode?: number; // 0 = standard blend, 1 = soft-light tint, 2 = screen glow
  lutPoints?: {
    r?: Array<[number, number]>;
    g?: Array<[number, number]>;
    b?: Array<[number, number]>;
    master?: Array<[number, number]>;
  };
  lutAmount?: number; // 0..1
}

export const NEUTRAL_FILTER_PARAMS: FilterGradeParams = {
  exposure: 0,
  contrast: 1,
  saturation: 1,
  temperature: 0,
  tint: 0,
  shadowColor: [0, 0, 0],
  shadowAmount: 0,
  highlightColor: [1, 1, 1],
  highlightAmount: 0,
  fade: 0,
  grain: 0,
  vignette: 0,
  duotoneDark: [0, 0, 0],
  duotoneLight: [1, 1, 1],
  duotoneAmount: 0,
  overlayColor: [0, 0, 0],
  overlayOpacity: 0,
  overlayMode: 0,
  lutAmount: 0,
};

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  varying vec2 v_uv;
  void main() {
    v_uv = a_uv;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision mediump float;
  varying vec2 v_uv;

  uniform sampler2D u_tex;
  uniform sampler2D u_lut;
  uniform float u_useLut;
  uniform float u_intensity;

  uniform float u_exposure;
  uniform float u_contrast;
  uniform float u_saturation;
  uniform float u_temperature;
  uniform float u_tint;

  uniform vec3 u_shadowColor;
  uniform float u_shadowAmount;
  uniform vec3 u_highlightColor;
  uniform float u_highlightAmount;

  uniform float u_fade;
  uniform float u_grain;
  uniform float u_vignette;
  uniform float u_seed;

  uniform vec3 u_duotoneDark;
  uniform vec3 u_duotoneLight;
  uniform float u_duotoneAmount;

  uniform vec3 u_overlayColor;
  uniform float u_overlayOpacity;
  uniform float u_overlayMode;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 applySoftLight(vec3 base, vec3 blend) {
    return mix(
      2.0 * base * blend + base * base * (1.0 - 2.0 * blend),
      sqrt(max(base, vec3(0.0))) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend),
      step(0.5, blend)
    );
  }

  void main() {
    vec4 tex = texture2D(u_tex, v_uv);
    vec3 orig = tex.rgb;
    vec3 rgb = orig;

    // 1. Exposure (EV stops)
    rgb *= pow(2.0, u_exposure);

    // 2. White balance (Temperature + Tint)
    rgb.r += u_temperature * 0.14 + u_tint * 0.06;
    rgb.g -= u_tint * 0.08;
    rgb.b -= u_temperature * 0.14 - u_tint * 0.06;
    rgb = clamp(rgb, 0.0, 1.0);

    // 3. Contrast around mid-gray 0.5
    rgb = (rgb - 0.5) * u_contrast + 0.5;
    rgb = clamp(rgb, 0.0, 1.0);

    // 4. Optional 256x1 RGB LUT curve
    if (u_useLut > 0.001) {
      vec3 lutRgb = vec3(
        texture2D(u_lut, vec2(clamp(rgb.r, 0.002, 0.998), 0.5)).r,
        texture2D(u_lut, vec2(clamp(rgb.g, 0.002, 0.998), 0.5)).g,
        texture2D(u_lut, vec2(clamp(rgb.b, 0.002, 0.998), 0.5)).b
      );
      rgb = mix(rgb, lutRgb, u_useLut);
    }

    // 5. Saturation (Rec.709 luminance)
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = mix(vec3(luma), rgb, u_saturation);
    rgb = clamp(rgb, 0.0, 1.0);

    // 6. Split toning (Shadows & Highlights)
    float lum2 = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    float shadowMask = clamp(1.0 - smoothstep(0.0, 0.58, lum2), 0.0, 1.0);
    float hiMask = clamp(smoothstep(0.38, 1.0, lum2), 0.0, 1.0);
    vec3 tonedShad = mix(rgb, applySoftLight(rgb, u_shadowColor), shadowMask * u_shadowAmount);
    rgb = mix(tonedShad, applySoftLight(tonedShad, u_highlightColor), hiMask * u_highlightAmount);

    // 7. Matte Fade (lift black floor)
    rgb = mix(vec3(u_fade), vec3(1.0), rgb);

    // 8. Duotone (luminance gradient between dark & light colors)
    if (u_duotoneAmount > 0.001) {
      float dlum = clamp(dot(rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
      vec3 duo = mix(u_duotoneDark, u_duotoneLight, dlum);
      rgb = mix(rgb, duo, u_duotoneAmount);
    }

    // 9. Solid Color Overlay
    if (u_overlayOpacity > 0.001) {
      vec3 ov = u_overlayColor;
      if (u_overlayMode > 1.5) {
        ov = 1.0 - (1.0 - rgb) * (1.0 - u_overlayColor);
      } else if (u_overlayMode > 0.5) {
        ov = applySoftLight(rgb, u_overlayColor);
      }
      rgb = mix(rgb, ov, u_overlayOpacity);
    }

    // 10. Vignette
    if (u_vignette > 0.001) {
      float dist = distance(v_uv, vec2(0.5, 0.5));
      float vig = smoothstep(0.35, 0.85, dist);
      rgb *= 1.0 - vig * u_vignette * 0.78;
    }

    // 11. Subtle Film Grain
    if (u_grain > 0.001) {
      float n = hash12(v_uv * vec2(480.0, 480.0) + vec2(u_seed * 17.3, u_seed * 31.7)) - 0.5;
      rgb += n * u_grain;
    }

    rgb = clamp(mix(orig, rgb, u_intensity), 0.0, 1.0);
    gl_FragColor = vec4(rgb, tex.a);
  }
`;

function samplePiecewiseCurve(points: Array<[number, number]> | undefined, x: number): number {
  if (!points || points.length === 0) return x;
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (x <= x1) {
      const span = Math.max(1e-5, x1 - x0);
      const t = (x - x0) / span;
      return y0 + (y1 - y0) * t;
    }
  }
  return points[points.length - 1][1];
}

function buildLutBytes(
  lutPoints: FilterGradeParams["lutPoints"] | undefined
): Uint8Array | null {
  if (!lutPoints) return null;
  const data = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    const m = samplePiecewiseCurve(lutPoints.master, x);
    const r = Math.max(0, Math.min(255, Math.round(samplePiecewiseCurve(lutPoints.r, m) * 255)));
    const g = Math.max(0, Math.min(255, Math.round(samplePiecewiseCurve(lutPoints.g, m) * 255)));
    const b = Math.max(0, Math.min(255, Math.round(samplePiecewiseCurve(lutPoints.b, m) * 255)));
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  return data;
}

class SharedWebGLFilterEngine {
  public readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private videoTex: WebGLTexture | null = null;
  private lutTex: WebGLTexture | null = null;
  private uniformLocs: Record<string, WebGLUniformLocation | null> = {};
  private lutCache = new Map<string, Uint8Array>();
  private initialized = false;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.init();
  }

  private compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn("WebGL filter shader compile error:", gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  private init() {
    const gl = this.canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false,
    });
    if (!gl) return;

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("WebGL filter program link error:", gl.getProgramInfoLog(program));
      return;
    }

    gl.useProgram(program);

    // Fullscreen quad positions + flipped Y UVs for canvas/video top-left origin
    const quadData = new Float32Array([
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
       1,  1, 1, 0,
    ]);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, "a_pos");
    const uvLoc = gl.getAttribLocation(program, "a_uv");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);

    const createTex = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return tex;
    };

    this.videoTex = createTex();
    this.lutTex = createTex();

    const names = [
      "u_tex",
      "u_lut",
      "u_useLut",
      "u_intensity",
      "u_exposure",
      "u_contrast",
      "u_saturation",
      "u_temperature",
      "u_tint",
      "u_shadowColor",
      "u_shadowAmount",
      "u_highlightColor",
      "u_highlightAmount",
      "u_fade",
      "u_grain",
      "u_vignette",
      "u_seed",
      "u_duotoneDark",
      "u_duotoneLight",
      "u_duotoneAmount",
      "u_overlayColor",
      "u_overlayOpacity",
      "u_overlayMode",
    ];
    for (const n of names) {
      this.uniformLocs[n] = gl.getUniformLocation(program, n);
    }

    this.gl = gl;
    this.program = program;
    this.initialized = true;
  }

  public isAvailable(): boolean {
    return this.initialized;
  }

  public render(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    targetW: number,
    targetH: number,
    presetKey: string,
    params: FilterGradeParams,
    intensity01: number,
    seedSec = 0
  ): HTMLCanvasElement | null {
    if (!this.initialized || !this.gl || !this.program || !this.videoTex || !this.lutTex) {
      return null;
    }
    const gl = this.gl;
    const w = Math.max(2, Math.round(targetW));
    const h = Math.max(2, Math.round(targetH));

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.useProgram(this.program);

    // Upload source image/video frame to Texture Unit 0
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.uniform1i(this.uniformLocs.u_tex, 0);

    // Upload optional 256x1 LUT to Texture Unit 1
    let lutAmount = params.lutAmount ?? 0;
    if (params.lutPoints && lutAmount > 0.001) {
      let bytes = this.lutCache.get(presetKey);
      if (!bytes) {
        const built = buildLutBytes(params.lutPoints);
        if (built) {
          this.lutCache.set(presetKey, built);
          bytes = built;
        }
      }
      if (bytes) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        gl.uniform1i(this.uniformLocs.u_lut, 1);
      } else {
        lutAmount = 0;
      }
    } else {
      lutAmount = 0;
    }

    const u = this.uniformLocs;
    gl.uniform1f(u.u_useLut, lutAmount);
    gl.uniform1f(u.u_intensity, Math.max(0, Math.min(1, intensity01)));
    gl.uniform1f(u.u_exposure, params.exposure);
    gl.uniform1f(u.u_contrast, params.contrast);
    gl.uniform1f(u.u_saturation, params.saturation);
    gl.uniform1f(u.u_temperature, params.temperature);
    gl.uniform1f(u.u_tint, params.tint);

    gl.uniform3fv(u.u_shadowColor, params.shadowColor);
    gl.uniform1f(u.u_shadowAmount, params.shadowAmount);
    gl.uniform3fv(u.u_highlightColor, params.highlightColor);
    gl.uniform1f(u.u_highlightAmount, params.highlightAmount);

    gl.uniform1f(u.u_fade, params.fade);
    gl.uniform1f(u.u_grain, params.grain);
    gl.uniform1f(u.u_vignette, params.vignette);
    gl.uniform1f(u.u_seed, seedSec);

    gl.uniform3fv(u.u_duotoneDark, params.duotoneDark ?? [0, 0, 0]);
    gl.uniform3fv(u.u_duotoneLight, params.duotoneLight ?? [1, 1, 1]);
    gl.uniform1f(u.u_duotoneAmount, params.duotoneAmount ?? 0);

    gl.uniform3fv(u.u_overlayColor, params.overlayColor ?? [0, 0, 0]);
    gl.uniform1f(u.u_overlayOpacity, params.overlayOpacity ?? 0);
    gl.uniform1f(u.u_overlayMode, params.overlayMode ?? 0);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }
}

let sharedEngine: SharedWebGLFilterEngine | null = null;

export function getSharedWebGLFilterEngine(): SharedWebGLFilterEngine | null {
  if (typeof window === "undefined") return null;
  if (!sharedEngine) {
    sharedEngine = new SharedWebGLFilterEngine();
  }
  return sharedEngine.isAvailable() ? sharedEngine : null;
}

/**
 * Renders one graded frame onto the caller's 2D context or returns the WebGL graded canvas
 * using the exact same shader pipeline for thumbnails, live preview, and export.
 */
export function renderWebGLFilteredCanvas(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  width: number,
  height: number,
  presetKey: string,
  params: FilterGradeParams,
  intensity01: number,
  seedSec = 0
): HTMLCanvasElement | null {
  const engine = getSharedWebGLFilterEngine();
  if (!engine) return null;
  return engine.render(source, width, height, presetKey, params, intensity01, seedSec);
}
