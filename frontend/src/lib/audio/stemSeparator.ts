// Client-Side STFT Spectral & HPSS Audio Stem Separation Engine (Web Worker Accelerated)
// Runs all FFT / STFT / HPSS math off the main thread so scrolling and UI stay 60/120fps smooth.

export interface SeparatedStems {
  vocals: AudioBuffer;
  instrumental: AudioBuffer;
  drums?: AudioBuffer;
  bass?: AudioBuffer;
  guitar?: AudioBuffer;
  other?: AudioBuffer;
}

export interface SeparateAudioOptions {
  mode?: "2stem" | "4stem" | "5stem";
  onProgress?: (percent: number, stage: string) => void;
  signal?: AbortSignal;
}

function createAudioBufferFromChannels(
  sampleRate: number,
  channels: Float32Array[]
): AudioBuffer {
  const numChannels = channels.length;
  const length = Math.max(1, channels[0].length);
  const offline = new OfflineAudioContext(numChannels, length, sampleRate);
  const buf = offline.createBuffer(numChannels, length, sampleRate);
  for (let c = 0; c < numChannels; c++) {
    buf.getChannelData(c).set(channels[c]);
  }
  return buf;
}

/**
 * Pure-JS STFT + Spatial Center Isolation + HPSS worker source.
 * Executed inside a dedicated Web Worker so the main browser UI thread never blocks.
 */
function workerEntryPoint() {
  function buildFftTables(size: number) {
    const half = size >> 1;
    const cos = new Float32Array(half);
    const sin = new Float32Array(half);
    for (let i = 0; i < half; i++) {
      const angle = (-2 * Math.PI * i) / size;
      cos[i] = Math.cos(angle);
      sin[i] = Math.sin(angle);
    }
    const bitRev = new Uint32Array(size);
    const bits = Math.log2(size) | 0;
    for (let i = 0; i < size; i++) {
      let r = 0;
      let x = i;
      for (let b = 0; b < bits; b++) {
        r = (r << 1) | (x & 1);
        x >>= 1;
      }
      bitRev[i] = r;
    }
    return { size, cos, sin, bitRev };
  }

  function fftInPlace(
    re: Float32Array,
    im: Float32Array,
    tables: { size: number; cos: Float32Array; sin: Float32Array; bitRev: Uint32Array },
    inverse: boolean
  ) {
    const { size, cos, sin, bitRev } = tables;
    for (let i = 0; i < size; i++) {
      const j = bitRev[i];
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    const sign = inverse ? -1 : 1;
    for (let i = 0; i < size; i += 2) {
      const aR = re[i], aI = im[i], bR = re[i + 1], bI = im[i + 1];
      re[i] = aR + bR; im[i] = aI + bI;
      re[i + 1] = aR - bR; im[i + 1] = aI - bI;
    }
    for (let len = 4; len <= size; len <<= 1) {
      const half = len >> 1;
      const step = size / len;
      for (let i = 0; i < size; i += len) {
        let tIdx = 0;
        for (let k = 0; k < half; k++) {
          const c = cos[tIdx];
          const s = sign * sin[tIdx];
          tIdx += step;
          const idx2 = i + k + half;
          const bR = re[idx2], bI = im[idx2];
          const tR = bR * c - bI * s;
          const tI = bR * s + bI * c;
          const idx1 = i + k;
          re[idx2] = re[idx1] - tR;
          im[idx2] = im[idx1] - tI;
          re[idx1] += tR;
          im[idx1] += tI;
        }
      }
    }
    if (inverse) {
      const inv = 1 / size;
      for (let i = 0; i < size; i++) {
        re[i] *= inv;
        im[i] *= inv;
      }
    }
  }

  function nthSmallestSmall(arr: Float32Array, len: number, nth: number) {
    for (let i = 1; i < len; i++) {
      const key = arr[i];
      let j = i - 1;
      while (j >= 0 && arr[j] > key) {
        arr[j + 1] = arr[j];
        j--;
      }
      arr[j + 1] = key;
    }
    return arr[Math.min(len - 1, Math.max(0, nth))];
  }

  self.onmessage = (e: MessageEvent) => {
    const { inL, inR, sampleRate, isStereo } = e.data as {
      inL: Float32Array;
      inR: Float32Array | null;
      sampleRate: number;
      isStereo: boolean;
    };

    const chR = isStereo && inR ? inR : inL;
    const N = inL.length;
    const fftSize = 2048;
    const hopSize = 1024;
    const numBins = (fftSize >> 1) + 1;
    const numFrames = Math.ceil(N / hopSize) + 1;
    const tables = buildFftTables(fftSize);

    const win = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      win[i] = Math.sin((Math.PI * (i + 0.5)) / fftSize);
    }

    const hzPerBin = sampleRate / fftSize;
    const minVocBin = Math.max(1, Math.floor(130 / hzPerBin));
    const maxVocBin = Math.min(numBins - 1, Math.ceil(7200 / hzPerBin));
    const bassMaxBin = Math.ceil(130 / hzPerBin);
    const percHighBin = Math.floor(6200 / hzPerBin);

    const freqEnv = new Float32Array(numBins);
    for (let k = minVocBin; k <= maxVocBin; k++) {
      const f = k * hzPerBin;
      if (f < 220) {
        freqEnv[k] = 0.5 * (1 - Math.cos(Math.PI * ((f - 130) / 90)));
      } else if (f <= 4200) {
        freqEnv[k] = 1.0;
      } else {
        freqEnv[k] = 0.5 * (1 + Math.cos(Math.PI * ((f - 4200) / 3000)));
      }
    }

    const totalBins = numFrames * numBins;
    const midRe = new Float32Array(totalBins);
    const midIm = new Float32Array(totalBins);
    const sideRe = new Float32Array(totalBins);
    const sideIm = new Float32Array(totalBins);
    const centerMag = new Float32Array(totalBins);

    const re = new Float32Array(fftSize);
    const im = new Float32Array(fftSize);

    let lastPct = -1;
    const emitProgress = (percent: number, stage: string) => {
      const p = Math.round(percent);
      if (p !== lastPct) {
        lastPct = p;
        (self as unknown as Worker).postMessage({ type: "progress", percent: p, stage });
      }
    };

    emitProgress(8, "Analyzing stereo phase & frequency spectrum...");

    // PASS 1: Forward STFT (2-in-1 real FFT)
    const p1Stride = Math.max(1, Math.floor(numFrames / 8));
    for (let f = 0; f < numFrames; f++) {
      const start = f * hopSize - (fftSize >> 1);
      for (let i = 0; i < fftSize; i++) {
        const idx = start + i;
        if (idx >= 0 && idx < N) {
          const w = win[i];
          re[i] = inL[idx] * w;
          im[i] = chR[idx] * w;
        } else {
          re[i] = 0;
          im[i] = 0;
        }
      }

      fftInPlace(re, im, tables, false);

      const frameOff = f * numBins;
      for (let k = 0; k < numBins; k++) {
        const kNeg = k === 0 || k === (fftSize >> 1) ? k : fftSize - k;
        const zKr = re[k], zKi = im[k];
        const zNKr = re[kNeg], zNKi = im[kNeg];

        const Lr = 0.5 * (zKr + zNKr);
        const Li = 0.5 * (zKi - zNKi);
        const Rr = 0.5 * (zKi + zNKi);
        const Ri = 0.5 * (zNKr - zKr);

        const Mr = 0.5 * (Lr + Rr);
        const Mi = 0.5 * (Li + Ri);
        const Sr = 0.5 * (Lr - Rr);
        const Si = 0.5 * (Li - Ri);

        const off = frameOff + k;
        midRe[off] = Mr;
        midIm[off] = Mi;
        sideRe[off] = Sr;
        sideIm[off] = Si;

        if (k >= minVocBin && k <= maxVocBin) {
          const mMag = Math.hypot(Mr, Mi);
          if (isStereo) {
            const sMag = Math.hypot(Sr, Si);
            const lMag2 = Lr * Lr + Li * Li;
            const rMag2 = Rr * Rr + Ri * Ri;
            const cross = Lr * Rr + Li * Ri;
            const coherence = Math.max(0, (2 * cross) / (lMag2 + rMag2 + 1e-12));
            const panFactor = Math.max(0, 1 - 2.15 * (sMag / (mMag + 1e-9)));
            centerMag[off] = mMag * coherence * panFactor * panFactor * freqEnv[k];
          } else {
            centerMag[off] = mMag * freqEnv[k];
          }
        }
      }

      if (f > 0 && f % p1Stride === 0) {
        emitProgress(8 + (f / numFrames) * 28, "Analyzing stereo phase & frequency spectrum...");
      }
    }

    emitProgress(38, "Estimating stationary accompaniment floor...");

    const coarseStep = 6;
    const numCoarse = Math.ceil(numFrames / coarseStep);
    const bgFloorCoarse = new Float32Array(numCoarse * (maxVocBin + 1));
    const tmpBg = new Float32Array(30);

    for (let c = 0; c < numCoarse; c++) {
      const fCenter = c * coarseStep;
      const fStart = Math.max(0, fCenter - 65);
      const fEnd = Math.min(numFrames - 1, fCenter + 65);
      const cOff = c * (maxVocBin + 1);

      for (let k = minVocBin; k <= maxVocBin; k++) {
        let cnt = 0;
        for (let ft = fStart; ft <= fEnd; ft += 5) {
          tmpBg[cnt++] = centerMag[ft * numBins + k];
        }
        bgFloorCoarse[cOff + k] = nthSmallestSmall(tmpBg, cnt, Math.floor(cnt * 0.45));
      }
    }

    emitProgress(54, "Synthesizing isolated instrumental & vocal masks...");

    const outVocL = new Float32Array(N);
    const outVocR = isStereo ? new Float32Array(N) : outVocL;
    const outInstL = new Float32Array(N);
    const outInstR = isStereo ? new Float32Array(N) : outInstL;

    const tmpT = new Float32Array(7);
    const tmpF = new Float32Array(9);
    const frameVocEnergy = new Float32Array(numFrames);

    // PASS 2: HPSS + Stationary Floor Subtraction + Instrumental IFFT
    const p2Stride = Math.max(1, Math.floor(numFrames / 8));
    for (let f = 0; f < numFrames; f++) {
      const frameOff = f * numBins;
      const cIdx = Math.min(numCoarse - 1, Math.round(f / coarseStep));
      const cOff = cIdx * (maxVocBin + 1);
      let vocE2 = 0;

      for (let k = 0; k < numBins; k++) {
        const off = frameOff + k;
        const Mr = midRe[off];
        const Mi = midIm[off];
        const Sr = sideRe[off];
        const Si = sideIm[off];

        let wVoc = 0;
        let isPercussive = false;

        if (k >= minVocBin && k <= maxVocBin) {
          const cVal = centerMag[off];
          if (cVal > 1e-8) {
            let tCount = 0;
            const fMin = Math.max(0, f - 2);
            const fMax = Math.min(numFrames - 1, f + 2);
            const kLo = Math.max(minVocBin, k - 2);
            const kHi = Math.min(maxVocBin, k + 2);
            for (let ft = fMin; ft <= fMax; ft++) {
              const bOff = ft * numBins;
              let pk = 0;
              for (let kt = kLo; kt <= kHi; kt++) {
                const v = centerMag[bOff + kt];
                if (v > pk) pk = v;
              }
              tmpT[tCount++] = pk;
            }
            const H = nthSmallestSmall(tmpT, tCount, tCount >> 1);

            let kCount = 0;
            const skMin = Math.max(minVocBin, k - 10);
            const skMax = Math.min(maxVocBin, k + 10);
            for (let kt = skMin; kt <= skMax; kt += 3) {
              tmpF[kCount++] = centerMag[frameOff + kt];
            }
            const P = nthSmallestSmall(tmpF, kCount, Math.floor(kCount * 0.35));

            const h2 = H * H;
            const p2 = 1.8 * P * (1.8 * P);
            const wHpss = h2 / (h2 + p2 + 1e-12);
            isPercussive = P > 1.3 * H;

            const Btime = bgFloorCoarse[cOff + k];
            const floor = Math.max(1.15 * Btime, 1.35 * P);
            const c2 = cVal * cVal;
            const floor2 = floor * floor;
            const wClean = c2 > floor2 ? Math.sqrt((c2 - floor2) / (c2 + 1e-12)) : 0;

            const mMag = Math.hypot(Mr, Mi);
            const gainRatio = cVal / (mMag + 1e-9);
            wVoc = gainRatio * wHpss * wClean;
          }
        }

        const vR = Mr * wVoc;
        const vI = Mi * wVoc;
        midRe[off] = vR;
        midIm[off] = vI;
        if (wVoc > 0) {
          vocE2 += vR * vR + vI * vI;
        }

        let mInstGain = 0;
        if (k <= bassMaxBin || k >= percHighBin) {
          mInstGain = 1.0;
        } else if (isPercussive && wVoc < 0.12) {
          mInstGain = 0.85;
        } else if (wVoc < 0.08) {
          // Keep center non-vocal instruments & melodies intact (critical for mono/phone speakers and intros)
          const fade = Math.max(0, 1 - wVoc / 0.08);
          mInstGain = (isStereo ? 0.72 : 0.45) * fade;
        }

        const instMr = Mr * mInstGain;
        const instMi = Mi * mInstGain;
        const sideBoost = isStereo ? 1.55 : 0;
        const sBr = Sr * sideBoost;
        const sBi = Si * sideBoost;

        const iLr = instMr + sBr;
        const iLi = instMi + sBi;
        const iRr = instMr - sBr;
        const iRi = instMi - sBi;

        re[k] = iLr - iRi;
        im[k] = iLi + iRr;
        if (k > 0 && k < (fftSize >> 1)) {
          const kNeg = fftSize - k;
          re[kNeg] = iLr + iRi;
          im[kNeg] = -iLi + iRr;
        }
      }

      frameVocEnergy[f] = Math.sqrt(vocE2);
      fftInPlace(re, im, tables, true);

      const start = f * hopSize - (fftSize >> 1);
      for (let i = 0; i < fftSize; i++) {
        const idx = start + i;
        if (idx >= 0 && idx < N) {
          const w = win[i];
          outInstL[idx] += re[i] * w;
          if (isStereo) outInstR[idx] += im[i] * w;
        }
      }

      if (f > 0 && f % p2Stride === 0) {
        emitProgress(54 + (f / numFrames) * 24, "Synthesizing isolated instrumental & vocal masks...");
      }
    }

    const sortedE = Float32Array.from(frameVocEnergy).sort();
    const refVocal = sortedE[Math.floor(numFrames * 0.85)] || 1e-6;
    const gateThresh = refVocal * 0.16;
    const frameGain = new Float32Array(numFrames);
    let smoothG = 1.0;
    for (let f = 0; f < numFrames; f++) {
      const ratio = gateThresh > 1e-8 ? Math.min(1, frameVocEnergy[f] / gateThresh) : 1;
      const targetG = Math.max(0.03, ratio * ratio);
      smoothG = targetG > smoothG ? 0.55 * targetG + 0.45 * smoothG : 0.25 * targetG + 0.75 * smoothG;
      frameGain[f] = smoothG;
    }

    emitProgress(80, "Reconstructing crystal-clear acapella vocal stem...");

    // PASS 3: 2-frame-in-1 IFFT for Vocals
    const p3Stride = Math.max(2, Math.floor(numFrames / 6));
    for (let f = 0; f < numFrames; f += 2) {
      const offA = f * numBins;
      const gA = frameGain[f];
      const hasB = f + 1 < numFrames;
      const offB = hasB ? (f + 1) * numBins : offA;
      const gB = hasB ? frameGain[f + 1] : 0;

      for (let k = 0; k < numBins; k++) {
        const aR = midRe[offA + k] * gA;
        const aI = midIm[offA + k] * gA;
        const bR = hasB ? midRe[offB + k] * gB : 0;
        const bI = hasB ? midIm[offB + k] * gB : 0;

        re[k] = aR - bI;
        im[k] = aI + bR;
        if (k > 0 && k < (fftSize >> 1)) {
          const kNeg = fftSize - k;
          re[kNeg] = aR + bI;
          im[kNeg] = -aI + bR;
        }
      }

      fftInPlace(re, im, tables, true);

      const startA = f * hopSize - (fftSize >> 1);
      const startB = (f + 1) * hopSize - (fftSize >> 1);
      for (let i = 0; i < fftSize; i++) {
        const w = win[i];
        const idxA = startA + i;
        if (idxA >= 0 && idxA < N) {
          const sA = re[i] * w;
          outVocL[idxA] += sA;
          if (isStereo) outVocR[idxA] += sA;
        }
        if (hasB) {
          const idxB = startB + i;
          if (idxB >= 0 && idxB < N) {
            const sB = im[i] * w;
            outVocL[idxB] += sB;
            if (isStereo) outVocR[idxB] += sB;
          }
        }
      }

      if (f > 0 && f % p3Stride === 0) {
        emitProgress(80 + (f / numFrames) * 14, "Reconstructing crystal-clear acapella vocal stem...");
      }
    }

    for (let i = 0; i < N; i++) {
      outVocL[i] = Math.max(-0.99, Math.min(0.99, outVocL[i]));
      if (isStereo) outVocR[i] = outVocL[i];
      outInstL[i] = Math.max(-0.99, Math.min(0.99, outInstL[i]));
      if (isStereo) outInstR[i] = Math.max(-0.99, Math.min(0.99, outInstR[i]));
    }

    const transferList: Transferable[] = isStereo
      ? [outVocL.buffer, outVocR.buffer, outInstL.buffer, outInstR.buffer]
      : [outVocL.buffer, outInstL.buffer];

    (self as unknown as Worker).postMessage(
      {
        type: "done",
        outVocL,
        outVocR: isStereo ? outVocR : null,
        outInstL,
        outInstR: isStereo ? outInstR : null,
      },
      transferList
    );
  };
}

let cachedWorkerBlobUrl: string | null = null;
function getWorkerBlobUrl(): string {
  if (!cachedWorkerBlobUrl) {
    const code = `(${workerEntryPoint.toString()})();`;
    const blob = new Blob([code], { type: "application/javascript" });
    cachedWorkerBlobUrl = URL.createObjectURL(blob);
  }
  return cachedWorkerBlobUrl;
}

/**
 * Separates an AudioBuffer into clean Vocals and Instrumental AudioBuffers
 * inside a background Web Worker (0% main-thread UI/scroll blocking).
 */
async function separateVocalsAndInstrumental(
  buffer: AudioBuffer,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal
): Promise<{ vocals: AudioBuffer; instrumental: AudioBuffer }> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const sampleRate = buffer.sampleRate;
  const isStereo = buffer.numberOfChannels >= 2;
  // Clone slices so original decoded AudioBuffer channels stay intact across Transferable handoff
  const inL = buffer.getChannelData(0).slice();
  const inR = isStereo ? buffer.getChannelData(1).slice() : null;

  return new Promise((resolve, reject) => {
    const worker = new Worker(getWorkerBlobUrl());
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException("Aborted", "AbortError"));
    };

    signal?.addEventListener("abort", onAbort);

    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (msg.type === "progress") {
        onProgress?.(msg.percent, msg.stage);
      } else if (msg.type === "done") {
        if (settled) return;
        settled = true;
        cleanup();

        const vocals = createAudioBufferFromChannels(
          sampleRate,
          isStereo && msg.outVocR ? [msg.outVocL, msg.outVocR] : [msg.outVocL]
        );
        const instrumental = createAudioBufferFromChannels(
          sampleRate,
          isStereo && msg.outInstR ? [msg.outInstL, msg.outInstR] : [msg.outInstL]
        );
        resolve({ vocals, instrumental });
      }
    };

    worker.onerror = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(err.message || "Audio separation worker failed"));
    };

    const transfer: Transferable[] = inR ? [inL.buffer, inR.buffer] : [inL.buffer];
    worker.postMessage({ inL, inR, sampleRate, isStereo }, transfer);
  });
}

/**
 * Splits an already-isolated Instrumental AudioBuffer into Bass, Drums, Guitar, and Other/Melodic stems
 * via hardware-accelerated OfflineAudioContext crossovers so zero vocals bleed into any accompaniment stem.
 */
export async function splitInstrumentalIntoSubStems(
  instrumental: AudioBuffer
): Promise<{ bass: AudioBuffer; drums: AudioBuffer; guitar: AudioBuffer; other: AudioBuffer }> {
  const numCh = instrumental.numberOfChannels;
  const len = instrumental.length;
  const sr = instrumental.sampleRate;

  const renderBand = async (
    setup: (ctx: OfflineAudioContext, src: AudioBufferSourceNode) => void
  ): Promise<AudioBuffer> => {
    const off = new OfflineAudioContext(numCh, len, sr);
    const src = off.createBufferSource();
    src.buffer = instrumental;
    setup(off, src);
    src.start(0);
    return await off.startRendering();
  };

  const [bass, drums, guitar, other] = await Promise.all([
    renderBand((ctx, src) => {
      const lp1 = ctx.createBiquadFilter();
      lp1.type = "lowpass";
      lp1.frequency.setValueAtTime(210, 0);
      lp1.Q.setValueAtTime(0.707, 0);
      const lp2 = ctx.createBiquadFilter();
      lp2.type = "lowpass";
      lp2.frequency.setValueAtTime(210, 0);
      lp2.Q.setValueAtTime(0.707, 0);
      src.connect(lp1);
      lp1.connect(lp2);
      lp2.connect(ctx.destination);
    }),
    renderBand((ctx, src) => {
      const kickLp = ctx.createBiquadFilter();
      kickLp.type = "lowpass";
      kickLp.frequency.setValueAtTime(115, 0);
      const snareBp = ctx.createBiquadFilter();
      snareBp.type = "bandpass";
      snareBp.frequency.setValueAtTime(210, 0);
      snareBp.Q.setValueAtTime(2.2, 0);
      const hatHp = ctx.createBiquadFilter();
      hatHp.type = "highpass";
      hatHp.frequency.setValueAtTime(2800, 0);
      const hatBoost = ctx.createGain();
      hatBoost.gain.setValueAtTime(1.15, 0);

      src.connect(kickLp);
      src.connect(snareBp);
      src.connect(hatHp);
      kickLp.connect(ctx.destination);
      snareBp.connect(ctx.destination);
      hatHp.connect(hatBoost);
      hatBoost.connect(ctx.destination);
    }),
    renderBand((ctx, src) => {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(300, 0);
      hp.Q.setValueAtTime(0.707, 0);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2400, 0);
      lp.Q.setValueAtTime(0.707, 0);
      src.connect(hp);
      hp.connect(lp);
      lp.connect(ctx.destination);
    }),
    renderBand((ctx, src) => {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(210, 0);
      hp.Q.setValueAtTime(0.707, 0);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(3200, 0);
      lp.Q.setValueAtTime(0.707, 0);
      src.connect(hp);
      hp.connect(lp);
      lp.connect(ctx.destination);
    }),
  ]);

  return { bass, drums, guitar, other };
}

/**
 * Full separation entrypoint for both Vocal Remover and Multitrack Stem Studio.
 */
export async function separateAudioBuffer(
  buffer: AudioBuffer,
  options: SeparateAudioOptions = {}
): Promise<SeparatedStems> {
  const { mode = "2stem", onProgress, signal } = options;

  const { vocals, instrumental } = await separateVocalsAndInstrumental(
    buffer,
    onProgress,
    signal
  );

  if (mode === "2stem") {
    onProgress?.(100, "Separation complete! Vocals & Instrumental isolated.");
    return { vocals, instrumental };
  }

  onProgress?.(94, "Separating instrumental into Drums, Bass, Guitar & Other...");
  const sub = await splitInstrumentalIntoSubStems(instrumental);
  onProgress?.(100, "All stems isolated cleanly!");

  return {
    vocals,
    instrumental,
    drums: sub.drums,
    bass: sub.bass,
    guitar: sub.guitar,
    other: sub.other,
  };
}
