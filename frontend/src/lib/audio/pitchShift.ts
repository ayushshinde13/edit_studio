// Pitch Transposition (Time-Preserving AudioWorklet + Offline WSOLA) & Playback Speed helpers

export function semitonesToPlaybackRate(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

export function semitonesToCents(semitones: number): number {
  return semitones * 100;
}

export const TEMPO_PRESETS = [0.75, 0.9, 1.0, 1.1, 1.25, 1.5];

export const CHORD_ROOTS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function transposeChord(chord: string, semitones: number): string {
  if (!chord || semitones === 0) return chord;

  let root = chord;
  let quality = "";

  if (chord.length > 1 && (chord[1] === "#" || chord[1] === "b")) {
    root = chord.substring(0, 2);
    quality = chord.substring(2);
  } else {
    root = chord.substring(0, 1);
    quality = chord.substring(1);
  }

  // Normalize flats to sharps for lookup
  const flatMap: Record<string, string> = {
    Db: "C#",
    Eb: "D#",
    Gb: "F#",
    Ab: "G#",
    Bb: "A#",
  };
  if (flatMap[root]) root = flatMap[root];

  const idx = CHORD_ROOTS.indexOf(root);
  if (idx === -1) return chord;

  const newIdx = (idx + semitones + 24) % 12;
  return CHORD_ROOTS[newIdx] + quality;
}

const PITCH_WORKLET_PROCESSOR_NAME = "edito-pitch-shifter";

const PITCH_WORKLET_CODE = `
class EditoPitchShifterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: "semitones",
        defaultValue: 0,
        minValue: -12,
        maxValue: 12,
        automationRate: "k-rate",
      },
    ];
  }

  constructor() {
    super();
    this.BUF_SIZE = 16384;
    this.BUF_MASK = 16383;
    this.GRAIN = 2048;
    this.rings = [new Float32Array(this.BUF_SIZE), new Float32Array(this.BUF_SIZE)];
    this.writeCount = 0;
    this.phaseA = 0;
    this.phaseB = 0.5;
    this.delayA = 512;
    this.delayB = 512;
    this.smoothedSemitones = 0;
  }

  readSample(ring, delay) {
    const pos = this.writeCount - delay;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const s0 = ring[i0 & this.BUF_MASK];
    const s1 = ring[(i0 + 1) & this.BUF_MASK];
    return s0 + (s1 - s0) * frac;
  }

  findAlignedDelay(baseDelay, refDelay) {
    const ring = this.rings[0];
    const minDelay = 96;
    const maxDelay = this.BUF_SIZE - 512;
    const clampedBase = Math.max(minDelay + 96, Math.min(maxDelay - 96, baseDelay));
    let bestDelay = clampedBase;
    let bestScore = -1e12;

    for (let d = -96; d <= 96; d += 4) {
      const cand = clampedBase + d;
      let corr = 0;
      let normA = 0;
      let normB = 0;
      for (let k = 0; k < 32; k++) {
        const a = ring[(this.writeCount - Math.round(cand) - k) & this.BUF_MASK];
        const b = ring[(this.writeCount - Math.round(refDelay) - k) & this.BUF_MASK];
        corr += a * b;
        normA += a * a;
        normB += b * b;
      }
      const denom = Math.sqrt((normA + 1e-9) * (normB + 1e-9));
      const score = corr / denom;
      if (score > bestScore) {
        bestScore = score;
        bestDelay = cand;
      }
    }
    return Math.max(minDelay, Math.min(maxDelay, bestDelay));
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const inChannels = input ? input.length : 0;
    const outChannels = output.length;
    const blockLen = output[0].length;
    const targetSemi = parameters.semitones[0] || 0;
    this.smoothedSemitones += (targetSemi - this.smoothedSemitones) * 0.25;

    const isBypass = Math.abs(targetSemi) < 0.01 && Math.abs(this.smoothedSemitones) < 0.01;
    const ratio = Math.pow(2, this.smoothedSemitones / 12);
    const delayDelta = 1 - ratio;
    const phaseStep = 1 / this.GRAIN;
    const resetBase = ratio >= 1 ? Math.ceil((ratio - 1) * this.GRAIN) + 384 : 384;

    for (let i = 0; i < blockLen; i++) {
      const wc = this.writeCount;
      const wIdx = wc & this.BUF_MASK;

      // Always keep stereo ring buffers warm so enabling pitch mid-playback is glitch-free
      const inL = inChannels > 0 ? input[0][i] : 0;
      const inR = inChannels > 1 ? input[1][i] : inL;
      this.rings[0][wIdx] = inL;
      this.rings[1][wIdx] = inR;

      if (isBypass) {
        if (outChannels > 0) output[0][i] = inL;
        if (outChannels > 1) output[1][i] = inR;
        this.writeCount = wc + 1;
        continue;
      }

      this.phaseA += phaseStep;
      if (this.phaseA >= 1) {
        this.phaseA -= 1;
        this.delayA = this.findAlignedDelay(resetBase, this.delayB);
      }

      this.phaseB += phaseStep;
      if (this.phaseB >= 1) {
        this.phaseB -= 1;
        this.delayB = this.findAlignedDelay(resetBase, this.delayA);
      }

      const wA = 0.5 * (1 - Math.cos(6.283185307179586 * this.phaseA));
      const wB = 1 - wA;

      const safeDelayA = Math.max(32, Math.min(this.BUF_SIZE - 256, this.delayA));
      const safeDelayB = Math.max(32, Math.min(this.BUF_SIZE - 256, this.delayB));

      for (let ch = 0; ch < Math.min(2, outChannels); ch++) {
        const ring = this.rings[ch];
        const sA = this.readSample(ring, safeDelayA);
        const sB = this.readSample(ring, safeDelayB);
        output[ch][i] = sA * wA + sB * wB;
      }

      this.delayA = safeDelayA + delayDelta;
      this.delayB = safeDelayB + delayDelta;
      this.writeCount = wc + 1;
    }

    return true;
  }
}

registerProcessor("${PITCH_WORKLET_PROCESSOR_NAME}", EditoPitchShifterProcessor);
`;

const workletReadyMap = new WeakMap<BaseAudioContext, Promise<boolean>>();

export function ensurePitchShiftWorklet(ctx: BaseAudioContext): Promise<boolean> {
  if (typeof window === "undefined" || !("audioWorklet" in ctx)) {
    return Promise.resolve(false);
  }
  const existing = workletReadyMap.get(ctx);
  if (existing) return existing;

  const p = (async () => {
    try {
      const blob = new Blob([PITCH_WORKLET_CODE], { type: "application/javascript" });
      const url = URL.createObjectURL(blob);
      try {
        await ctx.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      return true;
    } catch (err) {
      console.warn("PitchShift AudioWorklet load failed, falling back to passthrough:", err);
      return false;
    }
  })();

  workletReadyMap.set(ctx, p);
  return p;
}

export interface RealTimePitchShifterHandle {
  input: GainNode;
  output: GainNode;
  setSemitones: (semitones: number) => void;
  dispose: () => void;
}

export async function createRealTimePitchShifter(
  ctx: BaseAudioContext,
  initialSemitones = 0
): Promise<RealTimePitchShifterHandle> {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const ready = await ensurePitchShiftWorklet(ctx);

  if (ready) {
    try {
      const workletNode = new AudioWorkletNode(ctx, PITCH_WORKLET_PROCESSOR_NAME, {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        parameterData: { semitones: Math.max(-12, Math.min(12, initialSemitones)) },
      });
      input.connect(workletNode);
      workletNode.connect(output);

      return {
        input,
        output,
        setSemitones: (semitones: number) => {
          const param = workletNode.parameters.get("semitones");
          if (param) {
            param.setValueAtTime(Math.max(-12, Math.min(12, semitones)), ctx.currentTime);
          }
        },
        dispose: () => {
          try {
            input.disconnect();
            workletNode.disconnect();
            output.disconnect();
          } catch {}
        },
      };
    } catch {
      // Fallback below
    }
  }

  input.connect(output);
  return {
    input,
    output,
    setSemitones: () => {},
    dispose: () => {
      try {
        input.disconnect();
        output.disconnect();
      } catch {}
    },
  };
}

/**
 * Offline time-preserving WSOLA Hann-windowed pitch shifter.
 * Changes musical pitch by `semitones` WITHOUT altering audio duration or tempo speed.
 */
export function pitchShiftAudioBuffer(
  buffer: AudioBuffer,
  semitones: number
): AudioBuffer {
  if (Math.abs(semitones) < 0.01) return buffer;

  const numChannels = buffer.numberOfChannels;
  const len = buffer.length;
  const sr = buffer.sampleRate;
  const out = new AudioBuffer({
    numberOfChannels: numChannels,
    length: len,
    sampleRate: sr,
  });

  const BUF_SIZE = 16384;
  const BUF_MASK = 16383;
  const GRAIN = 2048;
  const ratio = Math.pow(2, Math.max(-12, Math.min(12, semitones)) / 12);
  const delayDelta = 1 - ratio;
  const phaseStep = 1 / GRAIN;
  const resetBase = ratio >= 1 ? Math.ceil((ratio - 1) * GRAIN) + 384 : 384;

  const rings = [new Float32Array(BUF_SIZE), new Float32Array(BUF_SIZE)];
  const inCh0 = buffer.getChannelData(0);
  const inCh1 = numChannels > 1 ? buffer.getChannelData(1) : inCh0;
  const outCh0 = out.getChannelData(0);
  const outCh1 = numChannels > 1 ? out.getChannelData(1) : null;

  let phaseA = 0;
  let phaseB = 0.5;
  let delayA = 512;
  let delayB = 512;

  const readSample = (ring: Float32Array, wc: number, delay: number) => {
    const pos = wc - delay;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const s0 = ring[i0 & BUF_MASK];
    const s1 = ring[(i0 + 1) & BUF_MASK];
    return s0 + (s1 - s0) * frac;
  };

  const findAlignedDelay = (wc: number, baseDelay: number, refDelay: number) => {
    const ring = rings[0];
    const clampedBase = Math.max(192, Math.min(BUF_SIZE - 608, baseDelay));
    let bestDelay = clampedBase;
    let bestScore = -1e12;
    for (let d = -96; d <= 96; d += 4) {
      const cand = clampedBase + d;
      let corr = 0;
      let normA = 0;
      let normB = 0;
      for (let k = 0; k < 32; k++) {
        const a = ring[(wc - Math.round(cand) - k) & BUF_MASK];
        const b = ring[(wc - Math.round(refDelay) - k) & BUF_MASK];
        corr += a * b;
        normA += a * a;
        normB += b * b;
      }
      const denom = Math.sqrt((normA + 1e-9) * (normB + 1e-9));
      const score = corr / denom;
      if (score > bestScore) {
        bestScore = score;
        bestDelay = cand;
      }
    }
    return Math.max(96, Math.min(BUF_SIZE - 512, bestDelay));
  };

  for (let i = 0; i < len; i++) {
    const wIdx = i & BUF_MASK;
    rings[0][wIdx] = inCh0[i];
    rings[1][wIdx] = inCh1[i];

    phaseA += phaseStep;
    if (phaseA >= 1) {
      phaseA -= 1;
      delayA = findAlignedDelay(i, resetBase, delayB);
    }

    phaseB += phaseStep;
    if (phaseB >= 1) {
      phaseB -= 1;
      delayB = findAlignedDelay(i, resetBase, delayA);
    }

    const wA = 0.5 * (1 - Math.cos(6.283185307179586 * phaseA));
    const wB = 1 - wA;
    const safeA = Math.max(32, Math.min(BUF_SIZE - 256, delayA));
    const safeB = Math.max(32, Math.min(BUF_SIZE - 256, delayB));

    outCh0[i] = readSample(rings[0], i, safeA) * wA + readSample(rings[0], i, safeB) * wB;
    if (outCh1) {
      outCh1[i] = readSample(rings[1], i, safeA) * wA + readSample(rings[1], i, safeB) * wB;
    }

    delayA = safeA + delayDelta;
    delayB = safeB + delayDelta;
  }

  return out;
}
