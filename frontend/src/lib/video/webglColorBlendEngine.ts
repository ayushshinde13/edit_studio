export type BlendModeId =
  | "source-over"
  | "darken"
  | "multiply"
  | "lighten"
  | "screen"
  | "overlay";

export interface ColorAdjustParams {
  exposure: number; // -100..100 (0 neutral)
  contrast: number; // -100..100 (0 neutral)
  saturation: number; // -100..100 (0 neutral)
  temperature: number; // -100..100 (0 neutral)
}

export const DEFAULT_COLOR_ADJUST: ColorAdjustParams = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
};

const QUAD_VERTEX_SHADER = `
  attribute vec2 a_pos;
  attribute vec2 a_uv;
  varying vec2 v_uv;
  void main() {
    v_uv = a_uv;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const COLOR_ADJUST_FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;

  uniform sampler2D u_tex;
  uniform float u_exposure;
  uniform float u_contrast;
  uniform float u_saturation;
  uniform float u_temperature;

  void main() {
    vec4 tex = texture2D(u_tex, v_uv);
    vec3 rgb = tex.rgb;

    // 1. Exposure (-100..+100 -> -1.35..+1.35 EV stops)
    float ev = (u_exposure / 100.0) * 1.35;
    rgb *= pow(2.0, ev);
    rgb = clamp(rgb, 0.0, 1.0);

    // 2. Temperature (-100..+100 -> cool blue <-> warm orange)
    float tempN = u_temperature / 100.0;
    rgb.r += tempN * 0.22;
    rgb.g += tempN * 0.05;
    rgb.b -= tempN * 0.22;
    rgb = clamp(rgb, 0.0, 1.0);

    // 3. Contrast (-100..+100 -> slope 0.15..2.5)
    float conN = u_contrast / 100.0;
    float slope = conN >= 0.0 ? (1.0 + conN * 1.5) : (1.0 + conN * 0.85);
    rgb = (rgb - 0.5) * slope + 0.5;
    rgb = clamp(rgb, 0.0, 1.0);

    // 4. Saturation (-100..+100 -> factor 0.0..2.5)
    float satN = u_saturation / 100.0;
    float satFactor = satN >= 0.0 ? (1.0 + satN * 1.5) : max(0.0, 1.0 + satN);
    float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    rgb = mix(vec3(luma), rgb, satFactor);
    rgb = clamp(rgb, 0.0, 1.0);

    gl_FragColor = vec4(rgb, tex.a);
  }
`;

const BLEND_FRAGMENT_SHADER = `
  precision mediump float;
  varying vec2 v_uv;

  uniform sampler2D u_base;
  uniform sampler2D u_top;
  uniform float u_alpha;
  uniform float u_blendMode;

  void main() {
    vec4 base = texture2D(u_base, v_uv);
    vec4 top = texture2D(u_top, v_uv);
    float effAlpha = clamp(top.a * u_alpha, 0.0, 1.0);

    vec3 b = base.rgb;
    vec3 t = top.rgb;
    vec3 blended = t;

    if (u_blendMode > 4.5) {
      // 5 = Overlay
      blended = mix(
        2.0 * b * t,
        1.0 - 2.0 * (1.0 - b) * (1.0 - t),
        step(0.5, b)
      );
    } else if (u_blendMode > 3.5) {
      // 4 = Screen
      blended = 1.0 - (1.0 - b) * (1.0 - t);
    } else if (u_blendMode > 2.5) {
      // 3 = Lighten
      blended = max(b, t);
    } else if (u_blendMode > 1.5) {
      // 2 = Multiply
      blended = b * t;
    } else if (u_blendMode > 0.5) {
      // 1 = Darken
      blended = min(b, t);
    }

    vec3 outRgb = mix(b, blended, effAlpha);
    float outA = max(base.a, effAlpha);
    gl_FragColor = vec4(clamp(outRgb, 0.0, 1.0), outA);
  }
`;

function blendModeToIndex(mode: BlendModeId | GlobalCompositeOperation): number {
  switch (mode) {
    case "darken":
      return 1;
    case "multiply":
      return 2;
    case "lighten":
      return 3;
    case "screen":
      return 4;
    case "overlay":
      return 5;
    default:
      return 0;
  }
}

function compileAndLink(
  gl: WebGLRenderingContext,
  vsSrc: string,
  fsSrc: string
): WebGLProgram | null {
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn("WebGL color/blend compile error:", gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn("WebGL color/blend link error:", gl.getProgramInfoLog(prog));
    return null;
  }
  return prog;
}

class SharedWebGLColorBlendEngine {
  public readonly adjustCanvas: HTMLCanvasElement;
  public readonly blendCanvas: HTMLCanvasElement;

  private adjustGl: WebGLRenderingContext | null = null;
  private adjustProg: WebGLProgram | null = null;
  private adjustTex: WebGLTexture | null = null;
  private adjustLocs: Record<string, WebGLUniformLocation | null> = {};

  private blendGl: WebGLRenderingContext | null = null;
  private blendProg: WebGLProgram | null = null;
  private blendBaseTex: WebGLTexture | null = null;
  private blendTopTex: WebGLTexture | null = null;
  private blendLocs: Record<string, WebGLUniformLocation | null> = {};

  constructor() {
    this.adjustCanvas = document.createElement("canvas");
    this.blendCanvas = document.createElement("canvas");
    this.initAdjust();
    this.initBlend();
  }

  private setupQuad(gl: WebGLRenderingContext, prog: WebGLProgram) {
    const quadData = new Float32Array([
      -1, -1, 0, 1,
       1, -1, 1, 1,
      -1,  1, 0, 0,
       1,  1, 1, 0,
    ]);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(prog, "a_pos");
    const uvLoc = gl.getAttribLocation(prog, "a_uv");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);
  }

  private createTexture(gl: WebGLRenderingContext): WebGLTexture | null {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  private initAdjust() {
    const gl = this.adjustCanvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false,
    });
    if (!gl) return;
    const prog = compileAndLink(gl, QUAD_VERTEX_SHADER, COLOR_ADJUST_FRAGMENT_SHADER);
    if (!prog) return;
    gl.useProgram(prog);
    this.setupQuad(gl, prog);
    this.adjustTex = this.createTexture(gl);
    for (const n of ["u_tex", "u_exposure", "u_contrast", "u_saturation", "u_temperature"]) {
      this.adjustLocs[n] = gl.getUniformLocation(prog, n);
    }
    this.adjustGl = gl;
    this.adjustProg = prog;
  }

  private initBlend() {
    const gl = this.blendCanvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false,
    });
    if (!gl) return;
    const prog = compileAndLink(gl, QUAD_VERTEX_SHADER, BLEND_FRAGMENT_SHADER);
    if (!prog) return;
    gl.useProgram(prog);
    this.setupQuad(gl, prog);
    this.blendBaseTex = this.createTexture(gl);
    this.blendTopTex = this.createTexture(gl);
    for (const n of ["u_base", "u_top", "u_alpha", "u_blendMode"]) {
      this.blendLocs[n] = gl.getUniformLocation(prog, n);
    }
    this.blendGl = gl;
    this.blendProg = prog;
  }

  public renderColorAdjust(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    width: number,
    height: number,
    params: ColorAdjustParams
  ): HTMLCanvasElement | null {
    if (!this.adjustGl || !this.adjustProg || !this.adjustTex) return null;
    const gl = this.adjustGl;
    const w = Math.max(2, Math.round(width));
    const h = Math.max(2, Math.round(height));
    if (this.adjustCanvas.width !== w || this.adjustCanvas.height !== h) {
      this.adjustCanvas.width = w;
      this.adjustCanvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.useProgram(this.adjustProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.adjustTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    gl.uniform1i(this.adjustLocs.u_tex, 0);
    gl.uniform1f(this.adjustLocs.u_exposure, params.exposure);
    gl.uniform1f(this.adjustLocs.u_contrast, params.contrast);
    gl.uniform1f(this.adjustLocs.u_saturation, params.saturation);
    gl.uniform1f(this.adjustLocs.u_temperature, params.temperature);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.adjustCanvas;
  }

  public renderBlend(
    baseCanvas: HTMLCanvasElement,
    topCanvas: HTMLCanvasElement,
    width: number,
    height: number,
    alpha01: number,
    blendMode: BlendModeId | GlobalCompositeOperation
  ): HTMLCanvasElement | null {
    if (!this.blendGl || !this.blendProg || !this.blendBaseTex || !this.blendTopTex) {
      return null;
    }
    const gl = this.blendGl;
    const w = Math.max(2, Math.round(width));
    const h = Math.max(2, Math.round(height));
    if (this.blendCanvas.width !== w || this.blendCanvas.height !== h) {
      this.blendCanvas.width = w;
      this.blendCanvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.useProgram(this.blendProg);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.blendBaseTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, baseCanvas);
    gl.uniform1i(this.blendLocs.u_base, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.blendTopTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, topCanvas);
    gl.uniform1i(this.blendLocs.u_top, 1);

    gl.uniform1f(this.blendLocs.u_alpha, Math.max(0, Math.min(1, alpha01)));
    gl.uniform1f(this.blendLocs.u_blendMode, blendModeToIndex(blendMode));

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.blendCanvas;
  }
}

let sharedEngine: SharedWebGLColorBlendEngine | null = null;

function getEngine(): SharedWebGLColorBlendEngine | null {
  if (typeof window === "undefined") return null;
  if (!sharedEngine) sharedEngine = new SharedWebGLColorBlendEngine();
  return sharedEngine;
}

export function renderWebGLColorAdjustCanvas(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  width: number,
  height: number,
  params: ColorAdjustParams
): HTMLCanvasElement | null {
  return getEngine()?.renderColorAdjust(source, width, height, params) ?? null;
}

export function renderWebGLBlendCanvas(
  baseCanvas: HTMLCanvasElement,
  topCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  alpha01: number,
  blendMode: BlendModeId | GlobalCompositeOperation
): HTMLCanvasElement | null {
  return (
    getEngine()?.renderBlend(baseCanvas, topCanvas, width, height, alpha01, blendMode) ??
    null
  );
}
