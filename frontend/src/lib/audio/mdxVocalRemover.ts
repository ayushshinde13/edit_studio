// Client-Side Neural AI Vocal Remover powered by UVR MDX-Net on ONNX Runtime Web (WebGPU FP16/FP32 + 8-Thread WASM SIMD).
// Supports:
//  - "fast": kuielab_b_vocals.onnx (29.7 MB, n_fft=6144, dim_f=2048) — ~2.5-3x faster, small download
//  - "studio": Kim_Vocal_2.fp16.onnx (33.4 MB when shader-f16 supported) or Kim_Vocal_2.onnx (66.8 MB, n_fft=7680, dim_f=3072)
// Runs 100% locally inside the user's browser with zero server uploads.

export type NeuralVocalQuality = "fast" | "studio";

const ORT_CDN_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/ort.all.min.mjs";
const ORT_WASM_PATHS = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/";

const MODELS = {
  fast: {
    id: "kuielab-b",
    label: "Fast AI",
    url: "https://huggingface.co/seanghay/uvr_models/resolve/main/kuielab_b_vocals.onnx",
    approxBytes: 29_703_204,
    nFft: 6144 as const,
    dimF: 2048,
    compensate: 1.035,
    isFp16: false,
  },
  studioFp16: {
    id: "kim-vocal-2-fp16",
    label: "Kim Vocal 2 FP16",
    url: "https://huggingface.co/diarizeapp/uvr-kim-vocal-2/resolve/main/Kim_Vocal_2.fp16.onnx",
    approxBytes: 33_398_558,
    nFft: 7680 as const,
    dimF: 3072,
    compensate: 1.009,
    isFp16: true,
  },
  studioFp32: {
    id: "kim-vocal-2",
    label: "Kim Vocal 2",
    url: "https://huggingface.co/seanghay/uvr_models/resolve/main/Kim_Vocal_2.onnx",
    approxBytes: 66_759_214,
    nFft: 7680 as const,
    dimF: 3072,
    compensate: 1.009,
    isFp16: false,
  },
} as const;

type ModelSpec = (typeof MODELS)[keyof typeof MODELS];

const MODEL_CACHE_NAME = "editshub-ai-models-v1";
const EP_PREF_KEY = "editshub-mdx-fast-ep-v1";
const HOP = 1024;
const DIM_T = 256;
const CHUNK_SIZE = HOP * (DIM_T - 1); // 261120 samples (~5.92s @ 44.1kHz)
const TARGET_SR = 44100;

interface OrtTensor {
  data: Float32Array | Uint16Array | ArrayLike<number>;
  dims: readonly number[];
  dispose?: () => void;
}

interface OrtSession {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run: (feeds: Record<string, OrtTensor>) => Promise<Record<string, OrtTensor>>;
  release?: () => Promise<void>;
}

interface OrtModule {
  env: {
    wasm: {
      wasmPaths?: string;
      numThreads?: number;
      proxy?: boolean;
    };
    webgpu?: Record<string, unknown>;
  };
  Tensor: new (
    type: "float32" | "float16",
    data: Float32Array | Uint16Array | ArrayLike<number>,
    dims: readonly number[]
  ) => OrtTensor;
  InferenceSession: {
    create: (
      buffer: ArrayBuffer | Uint8Array,
      options?: Record<string, unknown>
    ) => Promise<OrtSession>;
  };
}

let cachedOrtPromise: Promise<OrtModule> | null = null;
const sessionCache = new Map<
  string,
  Promise<{ session: OrtSession; provider: "webgpu" | "wasm"; model: ModelSpec }>
>();

async function loadOrt(): Promise<OrtModule> {
  if (!cachedOrtPromise) {
    cachedOrtPromise = (async () => {
      const mod = (await import(/* webpackIgnore: true */ ORT_CDN_URL)) as OrtModule;
      mod.env.wasm.wasmPaths = ORT_WASM_PATHS;
      mod.env.wasm.proxy = false;
      const hasSab = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated;
      mod.env.wasm.numThreads = hasSab
        ? Math.min(8, Math.max(2, navigator.hardwareConcurrency || 4))
        : 1;
      if (mod.env.webgpu) {
        mod.env.webgpu.powerPreference = "high-performance";
      }
      return mod;
    })().catch((err) => {
      cachedOrtPromise = null;
      throw err;
    });
  }
  return cachedOrtPromise;
}

async function detectGpuCapabilities(): Promise<{
  hasWebGpu: boolean;
  hasF16: boolean;
  isSoftware: boolean;
}> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) {
    return { hasWebGpu: false, hasF16: false, isSoftware: false };
  }
  try {
    const gpuObj = (
      navigator as unknown as {
        gpu?: {
          requestAdapter: (opts?: { powerPreference?: string }) => Promise<{
            features?: { has: (f: string) => boolean };
            isFallbackAdapter?: boolean;
            info?: { vendor?: string; architecture?: string; description?: string };
          } | null>;
        };
      }
    ).gpu;
    if (!gpuObj) return { hasWebGpu: false, hasF16: false, isSoftware: false };
    const adapter = await gpuObj.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) return { hasWebGpu: false, hasF16: false, isSoftware: false };
    const desc = `${adapter.info?.vendor || ""} ${adapter.info?.description || ""}`.toLowerCase();
    const isSoftware =
      !!adapter.isFallbackAdapter ||
      desc.includes("swiftshader") ||
      desc.includes("basic render");
    const hasF16 = !!adapter.features?.has("shader-f16") && !isSoftware;
    return { hasWebGpu: !isSoftware, hasF16, isSoftware };
  } catch {
    return { hasWebGpu: false, hasF16: false, isSoftware: false };
  }
}

async function fetchModelBytesWithCache(
  spec: ModelSpec,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal
): Promise<Uint8Array> {
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const hit = await cache.match(spec.url);
      if (hit) {
        onProgress?.(14, `Loaded ${spec.label} model from local cache...`);
        const buf = await hit.arrayBuffer();
        if (buf.byteLength > 10_000_000) {
          return new Uint8Array(buf);
        }
      }
    } catch {
      // CacheStorage may be disabled in private browsing
    }
  }

  const sizeMb = (spec.approxBytes / (1024 * 1024)).toFixed(0);
  onProgress?.(5, `Downloading ${spec.label} Model (~${sizeMb} MB, cached once)...`);
  const res = await fetch(spec.url, { signal, mode: "cors" });
  if (!res.ok) {
    throw new Error(`AI model download failed (${res.status})`);
  }

  const total = Number(res.headers.get("content-length") || spec.approxBytes);
  if (!res.body) {
    const ab = await res.arrayBuffer();
    return new Uint8Array(ab);
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    if (signal?.aborted) {
      await reader.cancel();
      throw new DOMException("Aborted", "AbortError");
    }
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      const dlPct = Math.min(99, Math.round((received / Math.max(1, total)) * 100));
      onProgress?.(
        5 + Math.round(dlPct * 0.25),
        `Downloading ${spec.label} (${(received / (1024 * 1024)).toFixed(1)} MB)... ${dlPct}%`
      );
    }
  }

  const full = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    full.set(c, offset);
    offset += c.byteLength;
  }

  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await cache.put(
        spec.url,
        new Response(full.slice().buffer, {
          headers: { "Content-Type": "application/octet-stream" },
        })
      );
    } catch {
      // Ignore quota errors
    }
  }

  return full;
}

function getCachedEpPreference(): "webgpu" | "wasm" | null {
  try {
    const v = localStorage.getItem(EP_PREF_KEY);
    return v === "wasm" || v === "webgpu" ? v : null;
  } catch {
    return null;
  }
}

function saveEpPreference(ep: "webgpu" | "wasm"): void {
  try {
    localStorage.setItem(EP_PREF_KEY, ep);
  } catch {}
}

async function createSessionForSpec(
  ort: OrtModule,
  spec: ModelSpec,
  forceProvider: "webgpu" | "wasm",
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal,
  preloadedBytes?: Uint8Array
): Promise<{
  session: OrtSession;
  provider: "webgpu" | "wasm";
  model: ModelSpec;
  bytes: Uint8Array;
}> {
  const bytes = preloadedBytes || (await fetchModelBytesWithCache(spec, onProgress, signal));
  onProgress?.(
    32,
    `Initializing ${spec.label} (${forceProvider === "webgpu" ? "WebGPU" : "Multi-Thread WASM"})...`
  );

  if (forceProvider === "webgpu") {
    try {
      const session = await ort.InferenceSession.create(bytes, {
        executionProviders: [{ name: "webgpu", powerPreference: "high-performance" }, "wasm"],
        graphOptimizationLevel: "all",
      });
      return { session, provider: "webgpu", model: spec, bytes };
    } catch {
      try {
        const session = await ort.InferenceSession.create(bytes, {
          executionProviders: ["webgpu", "wasm"],
          graphOptimizationLevel: "all",
        });
        return { session, provider: "webgpu", model: spec, bytes };
      } catch (gpuErr) {
        console.warn("WebGPU session failed, falling back to WASM:", gpuErr);
      }
    }
  }

  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  return { session, provider: "wasm", model: spec, bytes };
}

async function getInitialSession(
  quality: NeuralVocalQuality,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal
): Promise<{
  ort: OrtModule;
  session: OrtSession;
  provider: "webgpu" | "wasm";
  model: ModelSpec;
  modelBytes?: Uint8Array;
}> {
  const ort = await loadOrt();
  const caps = await detectGpuCapabilities();
  const pref = getCachedEpPreference();

  const useWebGpu = caps.hasWebGpu && pref !== "wasm";
  let spec: ModelSpec;
  let targetEp: "webgpu" | "wasm" = useWebGpu ? "webgpu" : "wasm";

  if (quality === "fast") {
    spec = MODELS.fast;
  } else if (useWebGpu && caps.hasF16) {
    spec = MODELS.studioFp16;
  } else {
    spec = MODELS.studioFp32;
  }

  const cacheKey = `${spec.id}:${targetEp}`;
  let pendingSess = sessionCache.get(cacheKey);
  if (!pendingSess) {
    pendingSess = (async () => {
      try {
        const created = await createSessionForSpec(ort, spec, targetEp, onProgress, signal);
        return { session: created.session, provider: created.provider, model: created.model };
      } catch (err) {
        // If studioFp16 fails on WebGPU, gracefully retry studioFp32
        if (spec.id === MODELS.studioFp16.id) {
          spec = MODELS.studioFp32;
          const fallback = await createSessionForSpec(ort, spec, targetEp, onProgress, signal);
          return { session: fallback.session, provider: fallback.provider, model: fallback.model };
        }
        throw err;
      }
    })().catch((err) => {
      sessionCache.delete(cacheKey);
      throw err;
    });
    sessionCache.set(cacheKey, pendingSess);
  }

  const resolved = await pendingSess;
  targetEp = resolved.provider;
  return { ort, session: resolved.session, provider: targetEp, model: resolved.model };
}

/**
 * Self-contained parametric STFT/iSTFT Web Worker kernel supporting BOTH:
 *  - nFft = 6144 (P=2048, Q=3) for Fast AI (kuielab_b_vocals, dimF=2048)
 *  - nFft = 7680 (P=512, Q=3x5) for Studio AI (Kim_Vocal_2 FP16/FP32, dimF=3072)
 * Handles optional IEEE-754 Float16 encoding/decoding inside the worker so main thread stays 0% blocked.
 */
function stftWorkerEntryPoint(initConfig: {
  nFft: 6144 | 7680;
  dimF: number;
  compensate: number;
  isFp16: boolean;
}) {
  const N_FFT = initConfig.nFft;
  const HOP = 1024;
  const DIM_F = initConfig.dimF;
  const DIM_T = 256;
  const HALF_FFT = N_FFT >> 1;
  const CHUNK_SIZE = HOP * (DIM_T - 1); // 261120
  const TRIM = HALF_FFT;
  const COMPENSATE = initConfig.compensate;
  const IS_FP16 = initConfig.isFp16;
  const PLANE_SIZE = DIM_F * DIM_T;

  const P = N_FFT === 6144 ? 2048 : 512;
  const P_BITS = N_FFT === 6144 ? 11 : 9;
  const Q = N_FFT === 6144 ? 3 : 15;

  const hann = new Float32Array(N_FFT);
  for (let i = 0; i < N_FFT; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / N_FFT));
  }

  const cosP = new Float32Array(P);
  const sinP = new Float32Array(P);
  for (let i = 0; i < P; i++) {
    const ang = (-2 * Math.PI * i) / P;
    cosP[i] = Math.cos(ang);
    sinP[i] = Math.sin(ang);
  }

  const revP = new Uint16Array(P);
  for (let i = 0; i < P; i++) {
    let r = 0;
    let x = i;
    for (let b = 0; b < P_BITS; b++) {
      r = (r << 1) | (x & 1);
      x >>= 1;
    }
    revP[i] = r;
  }

  const twRe = new Float32Array(N_FFT);
  const twIm = new Float32Array(N_FFT);
  for (let k1 = 0; k1 < P; k1++) {
    for (let n2 = 0; n2 < Q; n2++) {
      const a = (-2 * Math.PI * n2 * k1) / N_FFT;
      twRe[k1 * Q + n2] = Math.cos(a);
      twIm[k1 * Q + n2] = Math.sin(a);
    }
  }

  const w15R = new Float32Array(15);
  const w15I = new Float32Array(15);
  for (let a = 0; a < 3; a++) {
    for (let v = 0; v < 5; v++) {
      const ang = (-2 * Math.PI * (a * v)) / 15;
      w15R[a * 5 + v] = Math.cos(ang);
      w15I[a * 5 + v] = Math.sin(ang);
    }
  }

  const C3 = -0.5;
  const S3 = -Math.sin((2 * Math.PI) / 3);
  const C5_1 = Math.cos((2 * Math.PI) / 5);
  const S5_1 = -Math.sin((2 * Math.PI) / 5);
  const C5_2 = Math.cos((4 * Math.PI) / 5);
  const S5_2 = -Math.sin((4 * Math.PI) / 5);

  const inR = new Float32Array(N_FFT);
  const inI = new Float32Array(N_FFT);
  const outR = new Float32Array(N_FFT);
  const outI = new Float32Array(N_FFT);
  const sR = new Float32Array(N_FFT);
  const sI = new Float32Array(N_FFT);
  const tR = new Float32Array(15);
  const tI = new Float32Array(15);
  const zR = new Float32Array(15);
  const zI = new Float32Array(15);

  const outChunkL = new Float32Array(CHUNK_SIZE);
  const outChunkR = new Float32Array(CHUNK_SIZE);
  const outDenom = new Float32Array(CHUNK_SIZE);

  // IEEE-754 float32 <-> float16 bit helpers
  const f32View = new Float32Array(1);
  const u32View = new Uint32Array(f32View.buffer);
  function toF16Bits(val: number): number {
    f32View[0] = val;
    const x = u32View[0];
    const sign = (x >>> 16) & 0x8000;
    const exp = ((x >>> 23) & 0xff) - 127;
    const mant = x & 0x7fffff;
    if (exp < -24) return sign;
    if (exp < -14) {
      const shift = -14 - exp;
      return sign | ((0x800000 | mant) >>> (shift + 13));
    }
    if (exp > 15) return sign | 0x7c00;
    return sign | ((exp + 15) << 10) | (mant >>> 13);
  }
  function fromF16Bits(h: number): number {
    const sign = (h & 0x8000) << 16;
    const exp = (h >>> 10) & 0x1f;
    const mant = h & 0x03ff;
    if (exp === 0) {
      if (mant === 0) {
        u32View[0] = sign;
        return f32View[0];
      }
      let e = -14;
      let m = mant;
      while ((m & 0x0400) === 0) {
        m <<= 1;
        e--;
      }
      m &= 0x03ff;
      u32View[0] = sign | ((e + 127) << 23) | (m << 13);
      return f32View[0];
    }
    if (exp === 31) {
      u32View[0] = sign | 0x7f800000 | (mant << 13);
      return f32View[0];
    }
    u32View[0] = sign | ((exp - 15 + 127) << 23) | (mant << 13);
    return f32View[0];
  }

  function fftPow2(b: number, inv: boolean) {
    const sgn = inv ? -1 : 1;
    for (let i = 0; i < P; i += 2) {
      const r0 = sR[b + i], i0 = sI[b + i];
      const r1 = sR[b + i + 1], i1 = sI[b + i + 1];
      sR[b + i] = r0 + r1; sI[b + i] = i0 + i1;
      sR[b + i + 1] = r0 - r1; sI[b + i + 1] = i0 - i1;
    }
    for (let i = 0; i < P; i += 4) {
      const r0 = sR[b + i], i0 = sI[b + i], r2 = sR[b + i + 2], i2 = sI[b + i + 2];
      sR[b + i] = r0 + r2; sI[b + i] = i0 + i2;
      sR[b + i + 2] = r0 - r2; sI[b + i + 2] = i0 - i2;
      const r1 = sR[b + i + 1], i1 = sI[b + i + 1], r3 = sgn * sI[b + i + 3], i3 = -sgn * sR[b + i + 3];
      sR[b + i + 1] = r1 + r3; sI[b + i + 1] = i1 + i3;
      sR[b + i + 3] = r1 - r3; sI[b + i + 3] = i1 - i3;
    }
    for (let len = 8; len <= P; len <<= 1) {
      const h = len >> 1;
      const st = P / len;
      for (let i = 0; i < P; i += len) {
        for (let k = 0, ti = 0; k < h; k++, ti += st) {
          const c = cosP[ti], s = sgn * sinP[ti];
          const i1 = b + i + k, i2 = i1 + h;
          const br = sR[i2], bi = sI[i2];
          const tr = br * c - bi * s, tiV = br * s + bi * c;
          sR[i2] = sR[i1] - tr; sI[i2] = sI[i1] - tiV;
          sR[i1] += tr; sI[i1] += tiV;
        }
      }
    }
  }

  function fftMixed(
    srcR: Float32Array,
    srcI: Float32Array,
    dstR: Float32Array,
    dstI: Float32Array,
    inv: boolean
  ) {
    for (let n2 = 0; n2 < Q; n2++) {
      const b = n2 * P;
      for (let n1 = 0; n1 < P; n1++) {
        const idx = revP[n1] * Q + n2;
        sR[b + n1] = srcR[idx];
        sI[b + n1] = srcI[idx];
      }
      fftPow2(b, inv);
    }

    const sgn = inv ? -1 : 1;
    const invN = inv ? 1 / N_FFT : 1;
    const s3 = sgn * S3;

    if (Q === 3) {
      for (let k1 = 0; k1 < P; k1++) {
        const tk = k1 * 3;
        const x0r = sR[k1], x0i = sI[k1];
        const a1r = sR[P + k1], a1i = sI[P + k1], w1r = twRe[tk + 1], w1i = sgn * twIm[tk + 1];
        const x1r = a1r * w1r - a1i * w1i, x1i = a1r * w1i + a1i * w1r;
        const a2r = sR[2 * P + k1], a2i = sI[2 * P + k1], w2r = twRe[tk + 2], w2i = sgn * twIm[tk + 2];
        const x2r = a2r * w2r - a2i * w2i, x2i = a2r * w2i + a2i * w2r;
        const sr = x1r + x2r, si = x1i + x2i, dr = x1r - x2r, di = x1i - x2i;
        dstR[k1] = (x0r + sr) * invN; dstI[k1] = (x0i + si) * invN;
        dstR[k1 + P] = (x0r + C3 * sr - s3 * di) * invN; dstI[k1 + P] = (x0i + C3 * si + s3 * dr) * invN;
        dstR[k1 + 2 * P] = (x0r + C3 * sr + s3 * di) * invN; dstI[k1 + 2 * P] = (x0i + C3 * si - s3 * dr) * invN;
      }
      return;
    }

    const s5_1 = sgn * S5_1;
    const s5_2 = sgn * S5_2;
    for (let k1 = 0; k1 < P; k1++) {
      const tk = k1 * Q;
      for (let n2 = 0; n2 < 15; n2++) {
        const idx = n2 * P + k1;
        const ar = sR[idx], ai = sI[idx], wr = twRe[tk + n2], wi = sgn * twIm[tk + n2];
        tR[n2] = ar * wr - ai * wi;
        tI[n2] = ar * wi + ai * wr;
      }
      for (let a = 0; a < 3; a++) {
        const x0r = tR[a], x0i = tI[a];
        const x1r = tR[3 + a], x1i = tI[3 + a];
        const x2r = tR[6 + a], x2i = tI[6 + a];
        const x3r = tR[9 + a], x3i = tI[9 + a];
        const x4r = tR[12 + a], x4i = tI[12 + a];
        const t1r = x1r + x4r, t1i = x1i + x4i, t2r = x2r + x3r, t2i = x2i + x3i;
        const d1r = x1r - x4r, d1i = x1i - x4i, d2r = x2r - x3r, d2i = x2i - x3i;

        zR[a * 5] = x0r + t1r + t2r;
        zI[a * 5] = x0i + t1i + t2i;
        const r1r = x0r + C5_1 * t1r + C5_2 * t2r, r1i = x0i + C5_1 * t1i + C5_2 * t2i;
        const m1r = -(s5_1 * d1i + s5_2 * d2i), m1i = s5_1 * d1r + s5_2 * d2r;
        const q1r = r1r + m1r, q1i = r1i + m1i, q4r = r1r - m1r, q4i = r1i - m1i;

        const r2r = x0r + C5_2 * t1r + C5_1 * t2r, r2i = x0i + C5_2 * t1i + C5_1 * t2i;
        const m2r = -(s5_2 * d1i - s5_1 * d2i), m2i = s5_2 * d1r - s5_1 * d2r;
        const q2r = r2r + m2r, q2i = r2i + m2i, q3r = r2r - m2r, q3i = r2i - m2i;

        if (a === 0) {
          zR[1] = q1r; zI[1] = q1i; zR[2] = q2r; zI[2] = q2i;
          zR[3] = q3r; zI[3] = q3i; zR[4] = q4r; zI[4] = q4i;
        } else {
          const wOff = a * 5;
          let wr = w15R[wOff + 1], wi = sgn * w15I[wOff + 1];
          zR[wOff + 1] = q1r * wr - q1i * wi; zI[wOff + 1] = q1r * wi + q1i * wr;
          wr = w15R[wOff + 2]; wi = sgn * w15I[wOff + 2];
          zR[wOff + 2] = q2r * wr - q2i * wi; zI[wOff + 2] = q2r * wi + q2i * wr;
          wr = w15R[wOff + 3]; wi = sgn * w15I[wOff + 3];
          zR[wOff + 3] = q3r * wr - q3i * wi; zI[wOff + 3] = q3r * wi + q3i * wr;
          wr = w15R[wOff + 4]; wi = sgn * w15I[wOff + 4];
          zR[wOff + 4] = q4r * wr - q4i * wi; zI[wOff + 4] = q4r * wi + q4i * wr;
        }
      }
      for (let v = 0; v < 5; v++) {
        const y0r = zR[v], y0i = zI[v], y1r = zR[5 + v], y1i = zI[5 + v], y2r = zR[10 + v], y2i = zI[10 + v];
        const sr = y1r + y2r, si = y1i + y2i, dr = y1r - y2r, di = y1i - y2i;
        dstR[k1 + P * v] = (y0r + sr) * invN; dstI[k1 + P * v] = (y0i + si) * invN;
        dstR[k1 + P * (v + 5)] = (y0r + C3 * sr - s3 * di) * invN; dstI[k1 + P * (v + 5)] = (y0i + C3 * si + s3 * dr) * invN;
        dstR[k1 + P * (v + 10)] = (y0r + C3 * sr + s3 * di) * invN; dstI[k1 + P * (v + 10)] = (y0i + C3 * si - s3 * dr) * invN;
      }
    }
  }

  self.onmessage = (e: MessageEvent) => {
    const msg = e.data;
    if (msg.type === "forward") {
      const sliceL: Float32Array = msg.sliceL;
      const sliceR: Float32Array = msg.sliceR;
      const leftPad: number = msg.leftPad || 0;
      const sliceLen = sliceL.length;

      let peak = 0;
      for (let i = 0; i < sliceLen; i += 4) {
        const al = sliceL[i] < 0 ? -sliceL[i] : sliceL[i];
        const ar = sliceR[i] < 0 ? -sliceR[i] : sliceR[i];
        if (al > peak) peak = al;
        if (ar > peak) peak = ar;
      }

      if (peak < 1e-4) {
        self.postMessage({ type: "forward", id: msg.id, chunkIdx: msg.chunkIdx, silent: true });
        return;
      }

      const outTensorF32 = IS_FP16 ? null : new Float32Array(4 * PLANE_SIZE);
      const outTensorU16 = IS_FP16 ? new Uint16Array(4 * PLANE_SIZE) : null;

      for (let f = 0; f < DIM_T; f++) {
        const frameBase = f * HOP - leftPad;
        for (let i = 0; i < N_FFT; i++) {
          const sIdx = frameBase + i;
          const w = hann[i];
          if (sIdx >= 0 && sIdx < sliceLen) {
            inR[i] = sliceL[sIdx] * w;
            inI[i] = sliceR[sIdx] * w;
          } else {
            inR[i] = 0;
            inI[i] = 0;
          }
        }

        fftMixed(inR, inI, outR, outI, false);

        for (let k = 0; k < DIM_F; k++) {
          const kNeg = k === 0 ? 0 : N_FFT - k;
          const zKr = outR[k], zKi = outI[k];
          const zNKr = outR[kNeg], zNKi = outI[kNeg];
          const idx = k * DIM_T + f;
          const lr = 0.5 * (zKr + zNKr);
          const li = 0.5 * (zKi - zNKi);
          const rr = 0.5 * (zKi + zNKi);
          const ri = 0.5 * (zNKr - zKr);

          if (outTensorU16) {
            outTensorU16[idx] = toF16Bits(lr);
            outTensorU16[PLANE_SIZE + idx] = toF16Bits(li);
            outTensorU16[2 * PLANE_SIZE + idx] = toF16Bits(rr);
            outTensorU16[3 * PLANE_SIZE + idx] = toF16Bits(ri);
          } else if (outTensorF32) {
            outTensorF32[idx] = lr;
            outTensorF32[PLANE_SIZE + idx] = li;
            outTensorF32[2 * PLANE_SIZE + idx] = rr;
            outTensorF32[3 * PLANE_SIZE + idx] = ri;
          }
        }
      }

      const transferArr = outTensorU16 || outTensorF32!;
      (self as unknown as { postMessage: (d: unknown, t?: Transferable[]) => void }).postMessage(
        {
          type: "forward",
          id: msg.id,
          chunkIdx: msg.chunkIdx,
          silent: false,
          tensorBuf: transferArr.buffer,
          isFp16: IS_FP16,
        },
        [transferArr.buffer]
      );
    } else if (msg.type === "inverse") {
      const outF32 = msg.isFp16 ? null : new Float32Array(msg.outBuf);
      const outU16 = msg.isFp16 ? new Uint16Array(msg.outBuf) : null;
      const origSliceL: Float32Array = msg.origSliceL;
      const origSliceR: Float32Array = msg.origSliceR;
      const writeLen: number = msg.writeLen;

      outChunkL.fill(0);
      outChunkR.fill(0);
      outDenom.fill(0);

      for (let f = 0; f < DIM_T; f++) {
        outR.fill(0);
        outI.fill(0);

        for (let k = 3; k < DIM_F; k++) {
          const idx = k * DIM_T + f;
          let Lr: number, Li: number, Rr: number, Ri: number;
          if (outU16) {
            Lr = fromF16Bits(outU16[idx]);
            Li = fromF16Bits(outU16[PLANE_SIZE + idx]);
            Rr = fromF16Bits(outU16[2 * PLANE_SIZE + idx]);
            Ri = fromF16Bits(outU16[3 * PLANE_SIZE + idx]);
          } else {
            Lr = outF32![idx];
            Li = outF32![PLANE_SIZE + idx];
            Rr = outF32![2 * PLANE_SIZE + idx];
            Ri = outF32![3 * PLANE_SIZE + idx];
          }

          outR[k] = Lr - Ri;
          outI[k] = Li + Rr;
          const kNeg = N_FFT - k;
          outR[kNeg] = Lr + Ri;
          outI[kNeg] = -Li + Rr;
        }

        fftMixed(outR, outI, inR, inI, true);

        const frameOutBase = f * HOP - TRIM;
        for (let i = 0; i < N_FFT; i++) {
          const oIdx = frameOutBase + i;
          if (oIdx >= 0 && oIdx < CHUNK_SIZE) {
            const w = hann[i];
            outChunkL[oIdx] += inR[i] * w;
            outChunkR[oIdx] += inI[i] * w;
            outDenom[oIdx] += w * w;
          }
        }
      }

      const vocL = new Float32Array(writeLen);
      const vocR = new Float32Array(writeLen);
      const instL = new Float32Array(writeLen);
      const instR = new Float32Array(writeLen);

      for (let i = 0; i < writeLen; i++) {
        const cIdx = TRIM + i;
        const d = outDenom[cIdx] > 1e-8 ? outDenom[cIdx] : 1;
        const vL = Math.max(-0.999, Math.min(0.999, (outChunkL[cIdx] / d) * COMPENSATE));
        const vR = Math.max(-0.999, Math.min(0.999, (outChunkR[cIdx] / d) * COMPENSATE));
        vocL[i] = vL;
        vocR[i] = vR;
        instL[i] = Math.max(-0.999, Math.min(0.999, origSliceL[i] - vL));
        instR[i] = Math.max(-0.999, Math.min(0.999, origSliceR[i] - vR));
      }

      (self as unknown as { postMessage: (d: unknown, t?: Transferable[]) => void }).postMessage(
        {
          type: "inverse",
          id: msg.id,
          chunkIdx: msg.chunkIdx,
          writeLen,
          vocL,
          vocR,
          instL,
          instR,
        },
        [vocL.buffer, vocR.buffer, instL.buffer, instR.buffer]
      );
    }
  };
}

interface WorkerPoolHandle {
  runForward: (
    chunkIdx: number,
    sliceL: Float32Array,
    sliceR: Float32Array,
    leftPad: number
  ) => Promise<{ silent: boolean; tensorBuf?: ArrayBuffer; isFp16?: boolean }>;
  runInverse: (
    chunkIdx: number,
    outBuf: ArrayBuffer,
    isFp16: boolean,
    origSliceL: Float32Array,
    origSliceR: Float32Array,
    writeLen: number
  ) => Promise<{ vocL: Float32Array; vocR: Float32Array; instL: Float32Array; instR: Float32Array }>;
  dispose: () => void;
}

function createStftWorkerPool(
  poolSize: number,
  spec: ModelSpec
): WorkerPoolHandle {
  const cfg = JSON.stringify({
    nFft: spec.nFft,
    dimF: spec.dimF,
    compensate: spec.compensate,
    isFp16: spec.isFp16,
  });
  const code = `(${stftWorkerEntryPoint.toString()})(${cfg});`;
  const blobUrl = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
  const workers: Worker[] = [];
  const busyCounts: number[] = [];
  let nextReqId = 1;

  const pending = new Map<
    number,
    { resolve: (val: unknown) => void; reject: (err: Error) => void }
  >();

  for (let i = 0; i < poolSize; i++) {
    const w = new Worker(blobUrl);
    busyCounts.push(0);
    w.onmessage = (e: MessageEvent) => {
      busyCounts[i] = Math.max(0, busyCounts[i] - 1);
      const item = pending.get(e.data.id);
      if (item) {
        pending.delete(e.data.id);
        item.resolve(e.data);
      }
    };
    w.onerror = (err) => {
      const failure = new Error(err.message || "STFT worker error");
      for (const [, p] of pending) p.reject(failure);
      pending.clear();
    };
    workers.push(w);
  }

  const pickLeastBusyWorker = () => {
    let bestIdx = 0;
    for (let i = 1; i < workers.length; i++) {
      if (busyCounts[i] < busyCounts[bestIdx]) bestIdx = i;
    }
    return bestIdx;
  };

  return {
    runForward(chunkIdx, sliceL, sliceR, leftPad) {
      return new Promise((resolve, reject) => {
        const id = nextReqId++;
        const wIdx = pickLeastBusyWorker();
        busyCounts[wIdx]++;
        pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
        workers[wIdx].postMessage(
          { type: "forward", id, chunkIdx, sliceL, sliceR, leftPad },
          [sliceL.buffer, sliceR.buffer]
        );
      });
    },
    runInverse(chunkIdx, outBuf, isFp16, origSliceL, origSliceR, writeLen) {
      return new Promise((resolve, reject) => {
        const id = nextReqId++;
        const wIdx = pickLeastBusyWorker();
        busyCounts[wIdx]++;
        pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
        workers[wIdx].postMessage(
          { type: "inverse", id, chunkIdx, outBuf, isFp16, origSliceL, origSliceR, writeLen },
          [outBuf, origSliceL.buffer, origSliceR.buffer]
        );
      });
    },
    dispose() {
      for (const w of workers) {
        try {
          w.terminate();
        } catch {}
      }
      URL.revokeObjectURL(blobUrl);
      for (const [, p] of pending) {
        p.reject(new DOMException("Aborted", "AbortError"));
      }
      pending.clear();
    },
  };
}

function makeOrtTensorFromBuffer(
  ort: OrtModule,
  buf: ArrayBuffer,
  isFp16: boolean,
  dimF: number
): OrtTensor {
  const dims = [1, 4, dimF, DIM_T];
  if (!isFp16) {
    return new ort.Tensor("float32", new Float32Array(buf), dims);
  }
  const f16Global = (globalThis as unknown as { Float16Array?: new (b: ArrayBuffer) => ArrayLike<number> })
    .Float16Array;
  const typed = f16Global ? new f16Global(buf) : new Uint16Array(buf);
  return new ort.Tensor("float16", typed, dims);
}

function extractOutputAsTransferableBuffer(data: OrtTensor["data"], isFp16: boolean): ArrayBuffer {
  if (!isFp16) {
    return new Float32Array(data as ArrayLike<number>).buffer;
  }
  if (data instanceof Uint16Array) {
    return new Uint16Array(data).buffer;
  }
  const view = data as unknown as { buffer: ArrayBuffer; byteOffset: number; byteLength: number };
  return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength);
}

async function resampleToStereo44100(
  buffer: AudioBuffer
): Promise<{ left: Float32Array; right: Float32Array; targetLen: number }> {
  const targetLen = Math.max(1, Math.round(buffer.duration * TARGET_SR));
  if (buffer.sampleRate === TARGET_SR && buffer.numberOfChannels >= 2) {
    return {
      left: buffer.getChannelData(0),
      right: buffer.getChannelData(1),
      targetLen: buffer.length,
    };
  }
  if (buffer.sampleRate === TARGET_SR && buffer.numberOfChannels === 1) {
    const mono = buffer.getChannelData(0);
    return { left: mono, right: mono, targetLen: buffer.length };
  }

  const off = new OfflineAudioContext(2, targetLen, TARGET_SR);
  const src = off.createBufferSource();
  src.buffer = buffer;
  src.connect(off.destination);
  src.start(0);
  const rendered = await off.startRendering();
  return {
    left: rendered.getChannelData(0),
    right: rendered.getChannelData(1),
    targetLen: rendered.length,
  };
}

function createStereoAudioBuffer(
  sampleRate: number,
  left: Float32Array,
  right: Float32Array
): AudioBuffer {
  const off = new OfflineAudioContext(2, Math.max(1, left.length), sampleRate);
  const buf = off.createBuffer(2, Math.max(1, left.length), sampleRate);
  buf.getChannelData(0).set(left);
  buf.getChannelData(1).set(right);
  return buf;
}

/**
 * Separates a song AudioBuffer into studio-clean AI Vocals and full-instrument Instrumental stems
 * using Fast AI (kuielab_b_vocals, ~2.5-3x faster) or Studio AI (Kim_Vocal_2 FP16/FP32)
 * with multi-worker STFT/iSTFT pipelining and automatic WebGPU vs 8-Thread WASM-SIMD selection.
 */
export async function separateWithMdxAi(
  buffer: AudioBuffer,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal,
  quality: NeuralVocalQuality = "fast"
): Promise<{
  vocals: AudioBuffer;
  instrumental: AudioBuffer;
  provider: "webgpu" | "wasm";
  modelLabel: string;
}> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const init = await getInitialSession(quality, onProgress, signal);
  const { ort } = init;
  let activeSession = init.session;
  let activeProvider = init.provider;
  const spec = init.model;

  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  onProgress?.(35, "Preparing multi-thread audio workers & STFT pipeline...");
  const { left: origL, right: origR, targetLen } = await resampleToStereo44100(buffer);

  const TRIM = spec.nFft >> 1;
  const GEN_SIZE = CHUNK_SIZE - 2 * TRIM;
  const totalPadded = TRIM + targetLen + GEN_SIZE;
  const padL = new Float32Array(totalPadded);
  const padR = new Float32Array(totalPadded);
  padL.set(origL, TRIM);
  padR.set(origR, TRIM);

  const vocOutL = new Float32Array(targetLen);
  const vocOutR = new Float32Array(targetLen);
  const instOutL = new Float32Array(targetLen);
  const instOutR = new Float32Array(targetLen);

  let inputName = activeSession.inputNames[0] || "input";
  let outputName = activeSession.outputNames[0] || "output";
  const numChunks = Math.ceil(targetLen / GEN_SIZE);
  const sliceLen = CHUNK_SIZE + spec.nFft;

  const hardwareThreads =
    typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
  const workerCount = Math.min(4, Math.max(2, Math.floor(hardwareThreads / 2)));
  const pool = createStftWorkerPool(workerCount, spec);

  const onAbort = () => pool.dispose();
  signal?.addEventListener("abort", onAbort, { once: true });

  const forwardWindow = new Map<
    number,
    Promise<{ silent: boolean; tensorBuf?: ArrayBuffer; isFp16?: boolean }>
  >();
  const inversePromises: Promise<void>[] = [];

  const enqueueForward = (cIdx: number) => {
    if (cIdx >= numChunks || forwardWindow.has(cIdx)) return;
    const rawStart = cIdx * GEN_SIZE - TRIM;
    const leftPad = rawStart < 0 ? -rawStart : 0;
    const sliceStart = Math.max(0, rawStart);
    const sliceEnd = Math.min(totalPadded, rawStart + sliceLen);
    const len = Math.max(0, sliceEnd - sliceStart);
    const sL = new Float32Array(len);
    const sR = new Float32Array(len);
    sL.set(padL.subarray(sliceStart, sliceEnd));
    sR.set(padR.subarray(sliceStart, sliceEnd));
    forwardWindow.set(cIdx, pool.runForward(cIdx, sL, sR, leftPad));
  };

  try {
    const PREFETCH = Math.min(numChunks, workerCount + 1);
    for (let k = 0; k < PREFETCH; k++) {
      enqueueForward(k);
    }

    const runStartMs = performance.now();
    let gpuDoneCount = 0;
    let totalPostWarmupMs = 0;
    let didBenchmarkWasm = getCachedEpPreference() !== null || activeProvider === "wasm" || spec.isFp16;

    for (let c = 0; c < numChunks; c++) {
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      if (c === 0) {
        onProgress?.(
          37,
          `Warming up ${spec.label} (${activeProvider.toUpperCase()} • Chunk 1/${numChunks})...`
        );
      }

      enqueueForward(c + PREFETCH);

      const fwdPromise = forwardWindow.get(c)!;
      forwardWindow.delete(c);
      const fwdRes = await fwdPromise;

      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      const writeStart = c * GEN_SIZE;
      const writeLen = Math.min(GEN_SIZE, targetLen - writeStart);

      if (fwdRes.silent || !fwdRes.tensorBuf) {
        instOutL.set(origL.subarray(writeStart, writeStart + writeLen), writeStart);
        instOutR.set(origR.subarray(writeStart, writeStart + writeLen), writeStart);
      } else {
        const useFp16 = !!fwdRes.isFp16;
        // Adaptive GPU-vs-CPU speed probe: if WebGPU post-warmup chunk exceeds 1500ms on FP32, test 8-thread WASM once
        if (
          !didBenchmarkWasm &&
          !useFp16 &&
          activeProvider === "webgpu" &&
          gpuDoneCount === 2 &&
          totalPostWarmupMs > 1500 &&
          numChunks - c >= 6
        ) {
          didBenchmarkWasm = true;
          try {
            onProgress?.(
              38 + Math.round((c / numChunks) * 58),
              "Checking multi-thread WASM speed vs WebGPU..."
            );
            const wasmKey = `${spec.id}:wasm`;
            let wasmEntry = sessionCache.get(wasmKey);
            if (!wasmEntry) {
              wasmEntry = createSessionForSpec(ort, spec, "wasm", undefined, signal).then((r) => ({
                session: r.session,
                provider: r.provider,
                model: r.model,
              }));
              sessionCache.set(wasmKey, wasmEntry);
            }
            const { session: wasmSess } = await wasmEntry;
            const tWasm0 = performance.now();
            const probeIn = makeOrtTensorFromBuffer(ort, fwdRes.tensorBuf, false, spec.dimF);
            const wasmInName = wasmSess.inputNames[0] || "input";
            const wasmOutName = wasmSess.outputNames[0] || "output";
            const wasmRes = await wasmSess.run({ [wasmInName]: probeIn });
            const wasmOutTensor = wasmRes[wasmOutName] || Object.values(wasmRes)[0];
            const wasmMs = performance.now() - tWasm0;

            const outBuf = extractOutputAsTransferableBuffer(wasmOutTensor.data, false);
            probeIn.dispose?.();
            wasmOutTensor.dispose?.();

            const oL = origL.slice(writeStart, writeStart + writeLen);
            const oR = origR.slice(writeStart, writeStart + writeLen);
            inversePromises.push(
              pool.runInverse(c, outBuf, false, oL, oR, writeLen).then((res) => {
                vocOutL.set(res.vocL, writeStart);
                vocOutR.set(res.vocR, writeStart);
                instOutL.set(res.instL, writeStart);
                instOutR.set(res.instR, writeStart);
              })
            );

            if (wasmMs < totalPostWarmupMs * 0.85) {
              activeSession = wasmSess;
              activeProvider = "wasm";
              inputName = wasmInName;
              outputName = wasmOutName;
              totalPostWarmupMs = wasmMs;
              gpuDoneCount = 2;
              saveEpPreference("wasm");
            } else {
              saveEpPreference("webgpu");
            }
            continue;
          } catch {
            // Keep WebGPU cleanly on probe failure
          }
        }

        const tRun0 = performance.now();
        const inputTensor = makeOrtTensorFromBuffer(ort, fwdRes.tensorBuf, useFp16, spec.dimF);
        const results = await activeSession.run({ [inputName]: inputTensor });
        const outTensor = results[outputName] || Object.values(results)[0];
        const outBuf = extractOutputAsTransferableBuffer(outTensor.data, useFp16);

        inputTensor.dispose?.();
        outTensor.dispose?.();

        const runElapsed = performance.now() - tRun0;
        gpuDoneCount++;
        if (gpuDoneCount > 1) {
          totalPostWarmupMs += runElapsed;
        }

        const oL = origL.slice(writeStart, writeStart + writeLen);
        const oR = origR.slice(writeStart, writeStart + writeLen);
        inversePromises.push(
          pool.runInverse(c, outBuf, useFp16, oL, oR, writeLen).then((res) => {
            vocOutL.set(res.vocL, writeStart);
            vocOutR.set(res.vocR, writeStart);
            instOutL.set(res.instL, writeStart);
            instOutR.set(res.instR, writeStart);
          })
        );
      }

      const remainingChunks = numChunks - (c + 1);
      const avgChunkMs =
        gpuDoneCount > 1
          ? totalPostWarmupMs / (gpuDoneCount - 1)
          : (performance.now() - runStartMs) / Math.max(1, c + 1);
      const etaSec = Math.max(1, Math.round((remainingChunks * avgChunkMs) / 1000));
      const etaLabel = remainingChunks > 0 ? ` • ~${etaSec}s left` : "";

      const pct = 38 + Math.round(((c + 1) / numChunks) * 58);
      onProgress?.(
        pct,
        `${spec.label} (${activeProvider.toUpperCase()}) • Chunk ${c + 1}/${numChunks}${etaLabel}`
      );
    }

    onProgress?.(97, "Finalizing clean stereo vocals & instrumental stems...");
    await Promise.all(inversePromises);

    onProgress?.(100, "AI Vocal Separation complete! Full instruments preserved.");

    return {
      vocals: createStereoAudioBuffer(TARGET_SR, vocOutL, vocOutR),
      instrumental: createStereoAudioBuffer(TARGET_SR, instOutL, instOutR),
      provider: activeProvider,
      modelLabel: `${spec.label} (${activeProvider.toUpperCase()})`,
    };
  } finally {
    signal?.removeEventListener("abort", onAbort);
    pool.dispose();
  }
}
