import { separateAudioBuffer, SeparatedStems } from "./stemSeparator";
import type { NeuralVocalQuality } from "./mdxVocalRemover";
import { pitchShiftAudioBuffer } from "./pitchShift";

export interface VocalRemovalStems {
    vocals: AudioBuffer;
    instrumental: AudioBuffer;
  engine?: "ai-mdx" | "spectral-fallback";
  provider?: "webgpu" | "wasm";
  modelLabel?: string;
}

/**
 * Separates a decoded song AudioBuffer into isolated Vocals (Acapella) and Instrumental (Karaoke) stems.
 * Delegates to the shared MDX-Net Neural AI engine (Fast AI or Studio Kim_Vocal_2 FP16/FP32).
 */
export async function separateVocalAndKaraoke(
  buffer: AudioBuffer,
  onProgress?: (percent: number, stage: string) => void,
  signal?: AbortSignal,
  aiQuality: NeuralVocalQuality = "fast"
): Promise<VocalRemovalStems> {
  const result: SeparatedStems = await separateAudioBuffer(buffer, {
    mode: "2stem",
    preferAi: true,
    aiQuality,
    onProgress,
    signal,
  });

  return {
    vocals: result.vocals,
    instrumental: result.instrumental,
    engine: result.engine,
    provider: result.provider,
    modelLabel: result.modelLabel,
  };
}

/**
 * Renders an offline mix of pre-separated Vocal and Instrumental AudioBuffers,
 * applying optional semitone pitch transposition without altering song tempo.
 */
export async function renderVocalAndMusicMixOffline(
    vocals: AudioBuffer,
    instrumental: AudioBuffer,
    vocalLevel: number,
    musicLevel: number,
    pitchSemitones = 0
): Promise<AudioBuffer> {
    const numChannels = Math.max(vocals.numberOfChannels, instrumental.numberOfChannels, 2);
    const length = Math.max(vocals.length, instrumental.length);
    const sampleRate = instrumental.sampleRate || vocals.sampleRate;

    const offlineCtx = new OfflineAudioContext(numChannels, length, sampleRate);
    const masterGain = offlineCtx.createGain();
    masterGain.gain.setValueAtTime(1.0, 0);
    masterGain.connect(offlineCtx.destination);

    if (vocalLevel > 0) {
        const vSrc = offlineCtx.createBufferSource();
        vSrc.buffer = vocals;
        const vGain = offlineCtx.createGain();
        vGain.gain.setValueAtTime(vocalLevel, 0);
        vSrc.connect(vGain);
        vGain.connect(masterGain);
        vSrc.start(0);
    }

    if (musicLevel > 0) {
        const mSrc = offlineCtx.createBufferSource();
        mSrc.buffer = instrumental;
        const mGain = offlineCtx.createGain();
        mGain.gain.setValueAtTime(musicLevel, 0);
        mSrc.connect(mGain);
        mGain.connect(masterGain);
        mSrc.start(0);
    }

    const rendered = await offlineCtx.startRendering();
    return pitchSemitones !== 0 ? pitchShiftAudioBuffer(rendered, pitchSemitones) : rendered;
}

