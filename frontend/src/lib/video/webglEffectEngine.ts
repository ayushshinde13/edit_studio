import {
  BASE_EFFECT_SETTINGS,
  ClipEffectSettings,
  EffectModuleDefinition,
} from "./effects/types";

const EFFECT_VERTEX_SHADER = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  varying vec2 v_uv;
  void main() {
    v_uv = a_uv;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const EFFECT_FRAGMENT_HEADER = `
  precision mediump float;
  varying vec2 v_uv;

  uniform sampler2D u_tex;
  uniform float u_time;
  uniform float u_duration;
  uniform float u_intensity;
  uniform float u_speed;
  uniform float u_angle;
  uniform vec3 u_keyColor;
  uniform float u_keyMode;
  uniform float u_tolerance;
  uniform float u_softness;
  uniform float u_spill;
  uniform float u_seed;
  uniform vec2 u_resolution;
  uniform float u_aspect;

  float fxHash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float fxHash11(float p) {
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
  }

  float fxNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = fxHash12(i);
    float b = fxHash12(i + vec2(1.0, 0.0));
    float c = fxHash12(i + vec2(0.0, 1.0));
    float d = fxHash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fxFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * fxNoise(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  vec3 fxRgb2Hsv(vec3 c) {
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
  }

  vec3 fxHsv2Rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
  }

  vec4 sampleClamped(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      return vec4(0.0, 0.0, 0.0, 0.0);
    }
    return texture2D(u_tex, uv);
  }

  vec2 rotateUv(vec2 uv, float deg, float aspect) {
    float rad = radians(deg);
    float c = cos(rad);
    float s = sin(rad);
    vec2 p = uv - 0.5;
    p.x *= aspect;
    vec2 r = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
    r.x /= max(0.001, aspect);
    return r + 0.5;
  }
`;

function hexToRgb01(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [r || 0, g || 0, b || 0];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    return [r || 0, g || 0, b || 0];
  }
  return [0.13, 0.77, 0.37];
}

interface CompiledEffectProgram {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

class SharedWebGLEffectEngine {
  public readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private quadBuffer: WebGLBuffer | null = null;
  private texture: WebGLTexture | null = null;
  private programs = new Map<string, CompiledEffectProgram>();
  private vs: WebGLShader | null = null;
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
      console.warn("WebGL effect shader compile error:", gl.getShaderInfoLog(shader));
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

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, EFFECT_VERTEX_SHADER);
    if (!vs) return;

    const quadData = new Float32Array([
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
       1,  1, 1, 0,
    ]);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.gl = gl;
    this.vs = vs;
    this.quadBuffer = buf;
    this.texture = tex;
    this.initialized = true;
  }

  private getOrCompileProgram(mod: EffectModuleDefinition): CompiledEffectProgram | null {
    if (!this.gl || !this.vs) return null;
    const cached = this.programs.get(mod.id);
    if (cached) return cached;

    const gl = this.gl;
    const fsSource = `${EFFECT_FRAGMENT_HEADER}\nvoid main() {\n${mod.fragmentBody}\n}`;
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, fsSource);
    if (!fs) return null;

    const program = gl.createProgram();
    if (!program) return null;
    gl.attachShader(program, this.vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn(`WebGL effect link error (${mod.id}):`, gl.getProgramInfoLog(program));
      return null;
    }

    const uniformNames = [
      "u_tex",
      "u_time",
      "u_duration",
      "u_intensity",
      "u_speed",
      "u_angle",
      "u_keyColor",
      "u_keyMode",
      "u_tolerance",
      "u_softness",
      "u_spill",
      "u_seed",
      "u_resolution",
      "u_aspect",
    ];
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const u of uniformNames) {
      uniforms[u] = gl.getUniformLocation(program, u);
    }

    const compiled = { program, uniforms };
    this.programs.set(mod.id, compiled);
    return compiled;
  }

  public isAvailable(): boolean {
    return this.initialized;
  }

  public render(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    targetW: number,
    targetH: number,
    mod: EffectModuleDefinition,
    settings: Partial<ClipEffectSettings> | undefined,
    localT: number,
    duration: number,
    seed: number
  ): HTMLCanvasElement | null {
    if (!this.initialized || !this.gl || !this.quadBuffer || !this.texture) return null;
    const compiled = this.getOrCompileProgram(mod);
    if (!compiled) return null;

    const gl = this.gl;
    const w = Math.max(2, Math.round(targetW));
    const h = Math.max(2, Math.round(targetH));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const merged: ClipEffectSettings = {
      ...BASE_EFFECT_SETTINGS,
      ...mod.defaultSettings,
      ...settings,
    };

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(compiled.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuffer);

    const posLoc = gl.getAttribLocation(compiled.program, "a_pos");
    const uvLoc = gl.getAttribLocation(compiled.program, "a_uv");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    const u = compiled.uniforms;
    gl.uniform1i(u.u_tex, 0);
    gl.uniform1f(u.u_time, Math.max(0, localT));
    gl.uniform1f(u.u_duration, Math.max(0.1, duration));
    gl.uniform1f(u.u_intensity, Math.max(0, Math.min(1, (merged.intensity ?? 80) / 100)));
    gl.uniform1f(u.u_speed, Math.max(0.25, merged.speed ?? 1));
    gl.uniform1f(u.u_angle, merged.angle ?? 90);
    gl.uniform3fv(u.u_keyColor, hexToRgb01(merged.keyColor || "#22c55e"));
    gl.uniform1f(u.u_keyMode, merged.keyMode === "white" ? 1 : 0);
    gl.uniform1f(u.u_tolerance, Math.max(0, Math.min(1, (merged.tolerance ?? 36) / 100)));
    gl.uniform1f(u.u_softness, Math.max(0.01, Math.min(1, (merged.softness ?? 18) / 100)));
    gl.uniform1f(u.u_spill, Math.max(0, Math.min(1, (merged.spill ?? 45) / 100)));
    gl.uniform1f(u.u_seed, seed);
    gl.uniform2f(u.u_resolution, w, h);
    gl.uniform1f(u.u_aspect, w / Math.max(1, h));

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }
}

let sharedEffectEngine: SharedWebGLEffectEngine | null = null;

export function renderWebGLEffectCanvas(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  width: number,
  height: number,
  mod: EffectModuleDefinition,
  settings: Partial<ClipEffectSettings> | undefined,
  localT: number,
  duration: number,
  seed: number
): HTMLCanvasElement | null {
  if (typeof window === "undefined") return null;
  if (!sharedEffectEngine) {
    sharedEffectEngine = new SharedWebGLEffectEngine();
  }
  if (!sharedEffectEngine.isAvailable()) return null;
  return sharedEffectEngine.render(
    source,
    width,
    height,
    mod,
    settings,
    localT,
    duration,
    seed
  );
}
