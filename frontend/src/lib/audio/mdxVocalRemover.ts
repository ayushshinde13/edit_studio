// Client-Side Neural AI Vocal Remover powered by UVR MDX-Net (Kim_Vocal_2) on ONNX Runtime Web (WebGPU + WASM).
// Runs 100% locally inside the user's browser with zero server audio uploads.

const ORT_CDN_URL = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/ort.all.min.mjs";
const ORT_WASM_PATHS = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.21.0/dist/";
const KIM_VOCAL_2_MODEL_URL =
  "https://huggingface.co/seanghay/uvr_models/resolve/main/Kim_Vocal_2.onnx";
const MODEL_CACHE_NAME = "editshub-ai-models-v1";

const N_FFT = 7680;
const HOP = 1024;
const DIM_F = 3072;
const DIM_T = 256;
const HALF_FFT = N_FFT >> 1; // 3840
const CHUNK_SIZE = HOP * (DIM_T - 1); // 261120 samples (~5.92s @ 44.1kHz)
const TRIM = HALF_FFT; // 3840
const GEN_SIZE = CHUNK_SIZE - 2 * TRIM; // 253440 valid samples per chunk
const COMPENSATE = 1.009;
const TARGET_SR = 44100;

interface OrtTensor {
  data: Float32Array;
  dims: readonly number[];
  dispose?: () => void;
}

interface OrtSession {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run: (feeds: Record<string, OrtTensor>) => Promise<Record<string, OrtTensor>>;
}

interface OrtModule {
  env: {
    wasm: {
      wasmPaths?: string;
      numThreads?: number;
      proxy?: boolean;
    };
  };
  Tensor: new (type: "float32", data: Float32Array, dims: readonly number[]) => OrtTensor;
  InferenceSession: {
    create: (
      buffer: ArrayBuffer | Uint8Array,
      options?: Record<string, unknown>
    ) => Promise<OrtSession>;
  };
}

let cachedOrtPromise: Promise<OrtModule> | null = null;
let cachedSessionPromise: Promise<{ session: OrtSession; provider: "webgpu" | "wasm" }> | null =
  null;

async function loadOrt(): Promise<OrtModule> {
  if (!cachedOrtPromise) {
    cachedOrtPromise = (async () => {
      const mod = (await import(/* webpackIgnore: true */ ORT_CDN_URL)) as OrtModule;
      mod.env.wasm.wasmPaths = ORT_WASM_PATHS;
      mod.env.wasm.proxy = false;
      const hasSab = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated;
      mod.env.wasm.numThreads = hasSab
        ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))
        : 1;
      return mod;
    })().catch((err) => {
      cachedOrtPromise = null;
      throw err;
    });
  }
  return cachedOrtPromise;
}

async function fetchModelBytesWithCache(
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal
): Promise<Uint8Array> {
  // Check browser CacheStorage first so repeat uses are instant
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const hit = await cache.match(KIM_VOCAL_2_MODEL_URL);
      if (hit) {
        onProgress?.(12, "Loaded AI Vocal Model (Kim Vocal 2) from local cache...");
        const buf = await hit.arrayBuffer();
        if (buf.byteLength > 10_000_000) {
          return new Uint8Array(buf);
        }
      }
    } catch {
      // CacheStorage may be disabled in private mode; continue cleanly with fetch
    }
  }

  onProgress?.(5, "Downloading AI Vocal Model (Kim Vocal 2 • ~64 MB, cached once)...");
  const res = await fetch(KIM_VOCAL_2_MODEL_URL, { signal, mode: "cors" });
  if (!res.ok) {
    throw new Error(`AI model download failed (${res.status})`);
  }

  const total = Number(res.headers.get("content-length") || 66_759_214);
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
        `Downloading AI Vocal Model (${(received / (1024 * 1024)).toFixed(1)} MB)... ${dlPct}%`
      );
    }
  }

  const full = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    full.set(c, offset);
    offset += c.byteLength;
  }

  // Persist to browser CacheStorage for instant offline-capable reuse
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await cache.put(
        KIM_VOCAL_2_MODEL_URL,
        new Response(full.slice().buffer, {
          headers: { "Content-Type": "application/octet-stream" },
        })
      );
    } catch {
      // Non-fatal quota / private window ignore
    }
  }

  return full;
}

async function getKimVocal2Session(
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal
): Promise<{ ort: OrtModule; session: OrtSession; provider: "webgpu" | "wasm" }> {
  const ort = await loadOrt();
  if (!cachedSessionPromise) {
    cachedSessionPromise = (async () => {
      const modelBytes = await fetchModelBytesWithCache(onProgress, signal);
      onProgress?.(32, "Initializing Neural Vocal Engine (WebGPU / WASM)...");

      const hasWebGpu = typeof navigator !== "undefined" && "gpu" in navigator;
      if (hasWebGpu) {
        try {
          const session = await ort.InferenceSession.create(modelBytes, {
            executionProviders: ["webgpu", "wasm"],
            graphOptimizationLevel: "all",
          });
          return { session, provider: "webgpu" as const };
        } catch (gpuErr) {
          console.warn("WebGPU MDX session failed, falling back to WASM:", gpuErr);
        }
      }

      const session = await ort.InferenceSession.create(modelBytes, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      });
      return { session, provider: "wasm" as const };
    })().catch((err) => {
      cachedSessionPromise = null;
      throw err;
    });
  }

  const { session, provider } = await cachedSessionPromise;
  return { ort, session, provider };
}

// Precomputed 7680 = 512 * 15 Mixed-Radix FFT Tables & Hann Window
const P = 512;
const Q = 15;

interface MixedRadix7680Tables {
  hann: Float32Array;
  cos512: Float32Array;
  sin512: Float32Array;
  rev512: Uint16Array;
  twRe: Float32Array;
  twIm: Float32Array;
  qCos: Float32Array;
  qSin: Float32Array;
}

let cachedTables: MixedRadix7680Tables | null = null;

function getMixedRadix7680Tables(): MixedRadix7680Tables {
  if (cachedTables) return cachedTables;

  const hann = new Float32Array(N_FFT);
  for (let i = 0; i < N_FFT; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / N_FFT));
  }

  const cos512 = new Float32Array(256);
  const sin512 = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const ang = (-2 * Math.PI * i) / P;
    cos512[i] = Math.cos(ang);
    sin512[i] = Math.sin(ang);
  }

  const rev512 = new Uint16Array(P);
  for (let i = 0; i < P; i++) {
    let r = 0;
    let x = i;
    for (let b = 0; b < 9; b++) {
      r = (r << 1) | (x & 1);
      x >>= 1;
    }
    rev512[i] = r;
  }

  const twRe = new Float32Array(N_FFT);
  const twIm = new Float32Array(N_FFT);
  for (let n2 = 0; n2 < Q; n2++) {
    for (let k1 = 0; k1 < P; k1++) {
      const a = (-2 * Math.PI * n2 * k1) / N_FFT;
      twRe[n2 * P + k1] = Math.cos(a);
      twIm[n2 * P + k1] = Math.sin(a);
    }
  }

  const qCos = new Float32Array(Q * Q);
  const qSin = new Float32Array(Q * Q);
  for (let a = 0; a < Q; a++) {
    for (let b = 0; b < Q; b++) {
      const ang = (-2 * Math.PI * a * b) / Q;
      qCos[a * Q + b] = Math.cos(ang);
      qSin[a * Q + b] = Math.sin(ang);
    }
  }

  cachedTables = { hann, cos512, sin512, rev512, twRe, twIm, qCos, qSin };
  return cachedTables;
}

function fft512InPlace(
  re: Float32Array,
  im: Float32Array,
  off: number,
  inv: boolean,
  tables: MixedRadix7680Tables
) {
  const { cos512, sin512, rev512 } = tables;
  for (let i = 0; i < P; i++) {
    const j = rev512[i];
    if (i < j) {
      let t = re[off + i];
      re[off + i] = re[off + j];
      re[off + j] = t;
      t = im[off + i];
      im[off + i] = im[off + j];
      im[off + j] = t;
    }
  }
  const sgn = inv ? -1 : 1;
  for (let len = 2; len <= P; len <<= 1) {
    const half = len >> 1;
    const step = P / len;
    for (let i = 0; i < P; i += len) {
      for (let k = 0, ti = 0; k < half; k++, ti += step) {
        const c = cos512[ti];
        const s = sgn * sin512[ti];
        const i1 = off + i + k;
        const i2 = i1 + half;
        const br = re[i2];
        const bi = im[i2];
        const tr = br * c - bi * s;
        const tiV = br * s + bi * c;
        re[i2] = re[i1] - tr;
        im[i2] = im[i1] - tiV;
        re[i1] += tr;
        im[i1] += tiV;
      }
    }
  }
}

function createFft7680Scratch() {
  return {
    inR: new Float32Array(N_FFT),
    inI: new Float32Array(N_FFT),
    outR: new Float32Array(N_FFT),
    outI: new Float32Array(N_FFT),
    subR: new Float32Array(N_FFT),
    subI: new Float32Array(N_FFT),
  };
}

function fft7680(
  inR: Float32Array,
  inI: Float32Array,
  outR: Float32Array,
  outI: Float32Array,
  subR: Float32Array,
  subI: Float32Array,
  inv: boolean,
  tables: MixedRadix7680Tables
) {
  for (let n2 = 0; n2 < Q; n2++) {
    const b = n2 * P;
    for (let n1 = 0; n1 < P; n1++) {
      const idx = n1 * Q + n2;
      subR[b + n1] = inR[idx];
      subI[b + n1] = inI[idx];
    }
    fft512InPlace(subR, subI, b, inv, tables);
  }

  const sgn = inv ? -1 : 1;
  const { twRe, twIm, qCos, qSin } = tables;
  for (let k1 = 0; k1 < P; k1++) {
    for (let k2 = 0; k2 < Q; k2++) {
      let sumR = 0;
      let sumI = 0;
      for (let n2 = 0; n2 < Q; n2++) {
        const idxSub = n2 * P + k1;
        const sR = subR[idxSub];
        const sI = subI[idxSub];
        const wR = twRe[idxSub];
        const wI = sgn * twIm[idxSub];
        const tR = sR * wR - sI * wI;
        const tI = sR * wI + sI * wR;
        const c = qCos[n2 * Q + k2];
        const s = sgn * qSin[n2 * Q + k2];
        sumR += tR * c - tI * s;
        sumI += tR * s + tI * c;
      }
      const k = k1 + P * k2;
      outR[k] = inv ? sumR / N_FFT : sumR;
      outI[k] = inv ? sumI / N_FFT : sumI;
    }
  }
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
 * using UVR Kim_Vocal_2 MDX-Net running client-side via ONNX Runtime Web.
 */
export async function separateWithMdxAi(
  buffer: AudioBuffer,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal
): Promise<{ vocals: AudioBuffer; instrumental: AudioBuffer; provider: "webgpu" | "wasm" }> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const { ort, session, provider } = await getKimVocal2Session(onProgress, signal);
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  onProgress?.(36, "Resampling audio & computing STFT frames...");
  const { left: origL, right: origR, targetLen } = await resampleToStereo44100(buffer);
  const tables = getMixedRadix7680Tables();
  const { hann } = tables;
  const scratch = createFft7680Scratch();

  const totalPadded = TRIM + targetLen + GEN_SIZE;
  const padL = new Float32Array(totalPadded);
  const padR = new Float32Array(totalPadded);
  padL.set(origL, TRIM);
  padR.set(origR, TRIM);

  const vocOutL = new Float32Array(targetLen);
  const vocOutR = new Float32Array(targetLen);
  const instOutL = new Float32Array(targetLen);
  const instOutR = new Float32Array(targetLen);

  const planeSize = DIM_F * DIM_T;
  const tensorData = new Float32Array(4 * planeSize);
  const outChunkL = new Float32Array(CHUNK_SIZE);
  const outChunkR = new Float32Array(CHUNK_SIZE);
  const outDenom = new Float32Array(CHUNK_SIZE);

  const inputName = session.inputNames[0] || "input";
  const outputName = session.outputNames[0] || "output";
  const numChunks = Math.ceil(targetLen / GEN_SIZE);

  for (let c = 0; c < numChunks; c++) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const chunkStart = c * GEN_SIZE;
    // 1. Forward 2-in-1 Stereo STFT across DIM_T=256 frames
    for (let f = 0; f < DIM_T; f++) {
      const frameBase = chunkStart + f * HOP - TRIM;
      for (let i = 0; i < N_FFT; i++) {
        const sIdx = frameBase + i;
        const w = hann[i];
        if (sIdx >= 0 && sIdx < totalPadded) {
          scratch.inR[i] = padL[sIdx] * w;
          scratch.inI[i] = padR[sIdx] * w;
        } else {
          scratch.inR[i] = 0;
          scratch.inI[i] = 0;
        }
      }

      fft7680(
        scratch.inR,
        scratch.inI,
        scratch.outR,
        scratch.outI,
        scratch.subR,
        scratch.subI,
        false,
        tables
      );

      for (let k = 0; k < DIM_F; k++) {
        const kNeg = k === 0 ? 0 : N_FFT - k;
        const zKr = scratch.outR[k];
        const zKi = scratch.outI[k];
        const zNKr = scratch.outR[kNeg];
        const zNKi = scratch.outI[kNeg];

        const idx = k * DIM_T + f;
        tensorData[idx] = 0.5 * (zKr + zNKr); // L real
        tensorData[planeSize + idx] = 0.5 * (zKi - zNKi); // L imag
        tensorData[2 * planeSize + idx] = 0.5 * (zKi + zNKi); // R real
        tensorData[3 * planeSize + idx] = 0.5 * (zNKr - zKr); // R imag
      }
    }

    const inputTensor = new ort.Tensor("float32", tensorData, [1, 4, DIM_F, DIM_T]);
    const results = await session.run({ [inputName]: inputTensor });
    const outTensor = results[outputName] || Object.values(results)[0];
    const outArr = outTensor.data;

    // 2. Inverse 2-in-1 Stereo iSTFT
    outChunkL.fill(0);
    outChunkR.fill(0);
    outDenom.fill(0);

    for (let f = 0; f < DIM_T; f++) {
      scratch.outR.fill(0);
      scratch.outI.fill(0);

      // Zero sub-17Hz DC bins (k < 3) cleanly like UVR
      for (let k = 3; k < DIM_F; k++) {
        const idx = k * DIM_T + f;
        const Lr = outArr[idx];
        const Li = outArr[planeSize + idx];
        const Rr = outArr[2 * planeSize + idx];
        const Ri = outArr[3 * planeSize + idx];

        scratch.outR[k] = Lr - Ri;
        scratch.outI[k] = Li + Rr;
        const kNeg = N_FFT - k;
        scratch.outR[kNeg] = Lr + Ri;
        scratch.outI[kNeg] = -Li + Rr;
      }

      fft7680(
        scratch.outR,
        scratch.outI,
        scratch.inR,
        scratch.inI,
        scratch.subR,
        scratch.subI,
        true,
        tables
      );

      const frameOutBase = f * HOP - TRIM;
      for (let i = 0; i < N_FFT; i++) {
        const oIdx = frameOutBase + i;
        if (oIdx >= 0 && oIdx < CHUNK_SIZE) {
          const w = hann[i];
          outChunkL[oIdx] += scratch.inR[i] * w;
          outChunkR[oIdx] += scratch.inI[i] * w;
          outDenom[oIdx] += w * w;
        }
      }
    }

    inputTensor.dispose?.();
    outTensor.dispose?.();

    // 3. Extract valid middle [TRIM..CHUNK_SIZE - TRIM], apply compensate, subtract from mix -> Instrumental
    const writeStart = c * GEN_SIZE;
    const writeLen = Math.min(GEN_SIZE, targetLen - writeStart);
    for (let i = 0; i < writeLen; i++) {
      const cIdx = TRIM + i;
      const d = outDenom[cIdx] > 1e-8 ? outDenom[cIdx] : 1;
      const vL = Math.max(-0.999, Math.min(0.999, (outChunkL[cIdx] / d) * COMPENSATE));
      const vR = Math.max(-0.999, Math.min(0.999, (outChunkR[cIdx] / d) * COMPENSATE));
      const oIdx = writeStart + i;
      vocOutL[oIdx] = vL;
      vocOutR[oIdx] = vR;
      instOutL[oIdx] = Math.max(-0.999, Math.min(0.999, origL[oIdx] - vL));
      instOutR[oIdx] = Math.max(-0.999, Math.min(0.999, origR[oIdx] - vR));
    }

    const pct = 38 + Math.round(((c + 1) / numChunks) * 60);
    onProgress?.(
      pct,
      `Separating Vocals with Neural AI (${provider.toUpperCase()}) • Chunk ${c + 1}/${numChunks}`
    );

    // Yield one frame so UI progress bar & scrolling never stutter
    await new Promise((r) => setTimeout(r, 0));
  }

  onProgress?.(100, "AI Vocal Separation complete! Full instruments preserved.");

  return {
    vocals: createStereoAudioBuffer(TARGET_SR, vocOutL, vocOutR),
    instrumental: createStereoAudioBuffer(TARGET_SR, instOutL, instOutR),
    provider,
  };
}
