// Web Audio Context & Buffer Utilities
import { Mp3Encoder } from "@breezystack/lamejs";

let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (typeof window === "undefined") {
    throw new Error("AudioContext can only be initialized in the browser.");
  }
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioContextClass();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

/**
 * Strips malformed ID3v2 / leading junk bytes up to the first valid MPEG audio sync frame
 * so MP3 files downloaded from sites with non-standard headers still decode cleanly.
 */
function stripId3OrFindSyncFrame(bytes: Uint8Array): ArrayBuffer | null {
  if (bytes.length < 16) return null;

  // 1. Check for ID3v2 header ("ID3")
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const tagSize =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    const offset = 10 + tagSize;
    if (offset > 10 && offset < bytes.length - 4) {
      return bytes.slice(offset).buffer;
    }
  }

  // 2. Scan first 512 KB for a valid MPEG frame sync (0xFF followed by 0xE0 mask & valid layer)
  const scanLimit = Math.min(bytes.length - 4, 512 * 1024);
  for (let i = 1; i < scanLimit; i++) {
    if (
      bytes[i] === 0xff &&
      (bytes[i + 1] & 0xe0) === 0xe0 &&
      (bytes[i + 1] & 0x06) !== 0x00 && // valid layer
      (bytes[i + 2] & 0xf0) !== 0xf0 // valid bitrate index
    ) {
      return bytes.slice(i).buffer;
    }
  }

  return null;
}

/**
 * Robustly decodes any audio or video file (MP3, WAV, AAC, MP4, WebM, MOV, OGG, FLAC) into an AudioBuffer.
 * Clones the arrayBuffer to prevent neutering issues and recovers from suspended contexts or malformed ID3 tags.
 */
export async function decodeAudioFile(file: File | Blob): Promise<AudioBuffer> {
  if (!file || file.size === 0) {
    throw new Error("Audio blob is empty (0 bytes).");
  }

  const arrayBuffer = await file.arrayBuffer();
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw new Error("Audio buffer is empty.");
  }

  try {
    const ctx = getAudioContext();
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } catch (primaryErr) {
    // Fallback 1: OfflineAudioContext decodes reliably even before a user gesture resumes AudioContext
    try {
      const offline = new OfflineAudioContext(2, 1, 44100);
      return await offline.decodeAudioData(arrayBuffer.slice(0));
    } catch {
      // Fallback 2: Strip corrupt ID3v2 / junk prefix on MP3s and retry
      const stripped = stripId3OrFindSyncFrame(new Uint8Array(arrayBuffer));
      if (stripped && stripped.byteLength > 0) {
        const offline = new OfflineAudioContext(2, 1, 44100);
        return await offline.decodeAudioData(stripped);
      }
      throw primaryErr;
    }
  }
}

/**
 * Alias for decodeAudioFile
 */
export const decodeAudioFromFile = decodeAudioFile;

/**
 * Encodes an AudioBuffer into genuine MPEG-1 Layer 3 (MP3) bytes
 */
export function audioBufferToMp3(buffer: AudioBuffer, kbps = 192): Blob {
  const channels = Math.min(buffer.numberOfChannels, 2);
  const sampleRate = buffer.sampleRate;
  const mp3encoder = new Mp3Encoder(channels, sampleRate, kbps);
  const mp3Data: Uint8Array[] = [];

  const sampleBlockSize = 1152;
  const left = buffer.getChannelData(0);
  const right = channels > 1 ? buffer.getChannelData(1) : undefined;

  const numSamples = buffer.length;
  const leftInt16 = new Int16Array(numSamples);
  const rightInt16 = right ? new Int16Array(numSamples) : undefined;

  for (let i = 0; i < numSamples; i++) {
    const sL = Math.max(-1, Math.min(1, left[i]));
    leftInt16[i] = sL < 0 ? sL * 0x8000 : sL * 0x7fff;
    if (right && rightInt16) {
      const sR = Math.max(-1, Math.min(1, right[i]));
      rightInt16[i] = sR < 0 ? sR * 0x8000 : sR * 0x7fff;
    }
  }

  for (let i = 0; i < numSamples; i += sampleBlockSize) {
    const leftChunk = leftInt16.subarray(i, i + sampleBlockSize);
    const rightChunk = rightInt16 ? rightInt16.subarray(i, i + sampleBlockSize) : undefined;
    const mp3buf = mp3encoder.encodeBuffer(leftChunk, rightChunk);
    if (mp3buf.length > 0) {
      mp3Data.push(mp3buf);
    }
  }

  const end = mp3encoder.flush();
  if (end.length > 0) {
    mp3Data.push(end);
  }

  return new Blob(mp3Data as BlobPart[], { type: "audio/mpeg" });
}

/**
 * Encodes an AudioBuffer into 16-bit PCM WAV
 */
export function audioBufferToWav(buffer: AudioBuffer, opt?: { float32?: boolean }): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = opt?.float32 ? 3 : 1;
  const bitDepth = format === 3 ? 32 : 16;

  let result: Float32Array;
  if (numChannels === 2) {
    result = interleave(buffer.getChannelData(0), buffer.getChannelData(1));
  } else {
    result = buffer.getChannelData(0);
  }

  return encodeWAV(result, format, sampleRate, numChannels, bitDepth);
}

/**
 * Universal export function returning either genuine MP3 or genuine WAV based on format choice
 */
export function exportAudioBlob(buffer: AudioBuffer, format: string, kbps = 192): Blob {
  const cleanFmt = format.toLowerCase().trim();
  if (cleanFmt === "mp3") {
    return audioBufferToMp3(buffer, kbps);
  }
  // Default to WAV for lossless or uncompressed
  return audioBufferToWav(buffer);
}

const SUPPORTED_MP3_RATES = new Set([16000, 22050, 24000, 32000, 44100, 48000]);

async function ensureMp3CompatibleBuffer(buffer: AudioBuffer): Promise<AudioBuffer> {
  if (SUPPORTED_MP3_RATES.has(buffer.sampleRate)) {
    return buffer;
  }
  const targetRate = 44100;
  const targetLen = Math.max(1, Math.round(buffer.duration * targetRate));
  const offline = new OfflineAudioContext(Math.min(buffer.numberOfChannels, 2), targetLen, targetRate);
  const src = offline.createBufferSource();
  src.buffer = buffer;
  src.connect(offline.destination);
  src.start(0);
  return await offline.startRendering();
}

/**
 * Non-blocking chunked MP3/WAV exporter with progress callback so large multi-minute tracks never freeze the UI.
 */
export async function exportAudioBlobAsync(
  buffer: AudioBuffer,
  format: string,
  kbps = 192,
  onProgress?: (percent: number) => void
): Promise<Blob> {
  const cleanFmt = format.toLowerCase().trim();
  if (cleanFmt !== "mp3") {
    onProgress?.(50);
    await new Promise((r) => setTimeout(r, 0));
    const wavBlob = audioBufferToWav(buffer);
    onProgress?.(100);
    return wavBlob;
  }

  onProgress?.(5);
  const safeBuf = await ensureMp3CompatibleBuffer(buffer);
  const channels = Math.min(safeBuf.numberOfChannels, 2);
  const sampleRate = safeBuf.sampleRate;
  const mp3encoder = new Mp3Encoder(channels, sampleRate, kbps);
  const mp3Data: Uint8Array[] = [];

  const left = safeBuf.getChannelData(0);
  const right = channels > 1 ? safeBuf.getChannelData(1) : undefined;
  const numSamples = safeBuf.length;
  const leftInt16 = new Int16Array(numSamples);
  const rightInt16 = right ? new Int16Array(numSamples) : undefined;

  for (let i = 0; i < numSamples; i++) {
    const sL = Math.max(-1, Math.min(1, left[i]));
    leftInt16[i] = sL < 0 ? sL * 0x8000 : sL * 0x7fff;
    if (right && rightInt16) {
      const sR = Math.max(-1, Math.min(1, right[i]));
      rightInt16[i] = sR < 0 ? sR * 0x8000 : sR * 0x7fff;
    }
  }

  onProgress?.(15);
  await new Promise((r) => setTimeout(r, 0));

  const sampleBlockSize = 1152;
  const yieldStride = sampleBlockSize * 350; // ~400k samples (~9s audio) per yield

  for (let i = 0; i < numSamples; i += sampleBlockSize) {
    const leftChunk = leftInt16.subarray(i, i + sampleBlockSize);
    const rightChunk = rightInt16 ? rightInt16.subarray(i, i + sampleBlockSize) : undefined;
    const mp3buf = mp3encoder.encodeBuffer(leftChunk, rightChunk);
    if (mp3buf.length > 0) {
      mp3Data.push(mp3buf);
    }
    if (i > 0 && i % yieldStride === 0) {
      const pct = Math.min(96, Math.round(15 + (i / numSamples) * 81));
      onProgress?.(pct);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const end = mp3encoder.flush();
  if (end.length > 0) {
    mp3Data.push(end);
  }
  onProgress?.(100);
  return new Blob(mp3Data as BlobPart[], { type: "audio/mpeg" });
}

/**
 * Safely triggers a browser file download without premature Blob URL revocation.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.style.display = "none";
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Slices an AudioBuffer from startSeconds to endSeconds
 */
export function sliceAudioBuffer(
  buffer: AudioBuffer,
  startSeconds: number,
  endSeconds: number
): AudioBuffer {
  const ctx = getAudioContext();
  const sampleRate = buffer.sampleRate;
  const numChannels = buffer.numberOfChannels;

  const startSample = Math.max(0, Math.floor(startSeconds * sampleRate));
  const endSample = Math.min(buffer.length, Math.floor(endSeconds * sampleRate));
  const frameCount = Math.max(1, endSample - startSample);

  const sliced = ctx.createBuffer(numChannels, frameCount, sampleRate);
  for (let c = 0; c < numChannels; c++) {
    const src = buffer.getChannelData(c).subarray(startSample, endSample);
    sliced.copyToChannel(src, c, 0);
  }
  return sliced;
}

/**
 * Removes [startSeconds .. endSeconds] from an AudioBuffer and joins the remaining ends
 */
export function removeAudioSegment(
  buffer: AudioBuffer,
  startSeconds: number,
  endSeconds: number
): AudioBuffer {
  const ctx = getAudioContext();
  const sampleRate = buffer.sampleRate;
  const numChannels = buffer.numberOfChannels;

  const cutStart = Math.max(0, Math.floor(startSeconds * sampleRate));
  const cutEnd = Math.min(buffer.length, Math.floor(endSeconds * sampleRate));
  const headLen = cutStart;
  const tailLen = Math.max(0, buffer.length - cutEnd);
  const totalLen = Math.max(1, headLen + tailLen);

  const output = ctx.createBuffer(numChannels, totalLen, sampleRate);
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.01), headLen, tailLen);

  for (let c = 0; c < numChannels; c++) {
    const src = buffer.getChannelData(c);
    const dest = output.getChannelData(c);

    if (headLen > 0) {
      dest.set(src.subarray(0, headLen), 0);
      for (let i = 0; i < fadeSamples; i++) {
        const idx = headLen - fadeSamples + i;
        dest[idx] *= 1 - i / Math.max(1, fadeSamples);
      }
    }
    if (tailLen > 0) {
      dest.set(src.subarray(cutEnd), headLen);
      for (let i = 0; i < fadeSamples; i++) {
        dest[headLen + i] *= i / Math.max(1, fadeSamples);
      }
    }
  }

  return output;
}

/**
 * Applies smooth linear fade-in and fade-out envelopes to an AudioBuffer
 */
export function applyAudioFades(
  buffer: AudioBuffer,
  fadeInSeconds: number,
  fadeOutSeconds: number
): AudioBuffer {
  if (fadeInSeconds <= 0 && fadeOutSeconds <= 0) return buffer;

  const ctx = getAudioContext();
  const sampleRate = buffer.sampleRate;
  const numChannels = buffer.numberOfChannels;
  const len = buffer.length;

  const result = ctx.createBuffer(numChannels, len, sampleRate);
  const fadeInSamples = Math.min(Math.floor(len / 2), Math.max(0, Math.floor(fadeInSeconds * sampleRate)));
  const fadeOutSamples = Math.min(Math.floor(len / 2), Math.max(0, Math.floor(fadeOutSeconds * sampleRate)));

  for (let c = 0; c < numChannels; c++) {
    const src = buffer.getChannelData(c);
    const dest = result.getChannelData(c);
    dest.set(src);

    if (fadeInSamples > 0) {
      for (let i = 0; i < fadeInSamples; i++) {
        dest[i] *= i / fadeInSamples;
      }
    }
    if (fadeOutSamples > 0) {
      const startOut = len - fadeOutSamples;
      for (let i = 0; i < fadeOutSamples; i++) {
        dest[startOut + i] *= 1 - i / fadeOutSamples;
      }
    }
  }

  return result;
}

/**
 * Adjusts volume of an AudioBuffer by gain (e.g., 1.0 = 100%, 1.5 = 150%)
 */
export function adjustBufferVolume(buffer: AudioBuffer, gain: number): AudioBuffer {
  const ctx = getAudioContext();
  const sampleRate = buffer.sampleRate;
  const numChannels = buffer.numberOfChannels;
  const result = ctx.createBuffer(numChannels, buffer.length, sampleRate);

  for (let c = 0; c < numChannels; c++) {
    const src = buffer.getChannelData(c);
    const dest = result.getChannelData(c);
    for (let i = 0; i < src.length; i++) {
      dest[i] = Math.max(-1, Math.min(1, src[i] * gain));
    }
  }
  return result;
}

function interleave(inputL: Float32Array, inputR: Float32Array): Float32Array {
  const length = inputL.length + inputR.length;
  const result = new Float32Array(length);
  let index = 0;
  let inputIndex = 0;

  while (index < length) {
    result[index++] = inputL[inputIndex];
    result[index++] = inputR[inputIndex];
    inputIndex++;
  }
  return result;
}

function encodeWAV(
  samples: Float32Array,
  format: number,
  sampleRate: number,
  numChannels: number,
  bitDepth: number
): Blob {
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const buffer = new ArrayBuffer(44 + samples.length * bytesPerSample);
  const view = new DataView(buffer);

  /* RIFF identifier */
  writeString(view, 0, "RIFF");
  /* RIFF chunk length */
  view.setUint32(4, 36 + samples.length * bytesPerSample, true);
  /* RIFF type */
  writeString(view, 8, "WAVE");
  /* format chunk identifier */
  writeString(view, 12, "fmt ");
  /* format chunk length */
  view.setUint32(16, 16, true);
  /* sample format (raw) */
  view.setUint16(20, format, true);
  /* channel count */
  view.setUint16(22, numChannels, true);
  /* sample rate */
  view.setUint32(24, sampleRate, true);
  /* byte rate (sample rate * block align) */
  view.setUint32(28, sampleRate * blockAlign, true);
  /* block align (channel count * bytes per sample) */
  view.setUint16(32, blockAlign, true);
  /* bits per sample */
  view.setUint16(34, bitDepth, true);
  /* data chunk identifier */
  writeString(view, 36, "data");
  /* data chunk length */
  view.setUint32(40, samples.length * bytesPerSample, true);

  if (format === 1) {
    floatTo16BitPCM(view, 44, samples);
  } else {
    writeFloat32(view, 44, samples);
  }

  return new Blob([view], { type: "audio/wav" });
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

function floatTo16BitPCM(output: DataView, offset: number, input: Float32Array) {
  for (let i = 0; i < input.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, input[i]));
    output.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
}

function writeFloat32(output: DataView, offset: number, input: Float32Array) {
  for (let i = 0; i < input.length; i++, offset += 4) {
    output.setFloat32(offset, input[i], true);
  }
}

export function generateSilenceBuffer(durationSeconds: number, sampleRate = 44100): AudioBuffer {
  const ctx = getAudioContext();
  const buffer = ctx.createBuffer(2, sampleRate * durationSeconds, sampleRate);
  return buffer;
}

/**
 * Changes playback speed / tempo of an AudioBuffer using linear interpolation
 */
export function changeBufferSpeed(sourceBuf: AudioBuffer, speed: number): AudioBuffer {
  if (speed === 1.0) return sourceBuf;
  const ctx = getAudioContext();
  const numChannels = sourceBuf.numberOfChannels;
  const oldLength = sourceBuf.length;
  const newLength = Math.max(1, Math.floor(oldLength / speed));
  const newBuf = ctx.createBuffer(numChannels, newLength, sourceBuf.sampleRate);

  for (let c = 0; c < numChannels; c++) {
    const srcData = sourceBuf.getChannelData(c);
    const destData = newBuf.getChannelData(c);
    for (let i = 0; i < newLength; i++) {
      const srcIndex = i * speed;
      const index0 = Math.floor(srcIndex);
      const index1 = Math.min(oldLength - 1, index0 + 1);
      const frac = srcIndex - index0;
      destData[i] = srcData[index0] * (1 - frac) + srcData[index1] * frac;
    }
  }
  return newBuf;
}

/**
 * Concatenates multiple AudioBuffers end-to-end with optional smooth equal-power crossfade
 */
export function mergeAudioBuffers(buffers: AudioBuffer[], crossfadeSec = 0): AudioBuffer {
  if (buffers.length === 0) return generateSilenceBuffer(10);
  if (buffers.length === 1) return buffers[0];

  const ctx = getAudioContext();
  const sampleRate = buffers[0].sampleRate;
  const numChannels = Math.max(...buffers.map((b) => b.numberOfChannels));

  // Compute total length accounting for crossfade overlaps
  let totalLength = buffers[0].length;
  for (let i = 1; i < buffers.length; i++) {
    const maxOverlap = Math.floor(Math.min(buffers[i - 1].length, buffers[i].length) / 2);
    const overlapSamples = crossfadeSec > 0 ? Math.min(Math.floor(crossfadeSec * sampleRate), maxOverlap) : 0;
    totalLength += buffers[i].length - overlapSamples;
  }

  const merged = ctx.createBuffer(numChannels, totalLength, sampleRate);
  const mergedChannels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    mergedChannels.push(merged.getChannelData(c));
  }

  let writeOffset = 0;
  for (let i = 0; i < buffers.length; i++) {
    const buf = buffers[i];
    const bufLen = buf.length;
    const isFirst = i === 0;
    const prevBuf = i > 0 ? buffers[i - 1] : null;
    const maxOverlap = prevBuf ? Math.floor(Math.min(prevBuf.length, bufLen) / 2) : 0;
    const overlapSamples = prevBuf && crossfadeSec > 0 ? Math.min(Math.floor(crossfadeSec * sampleRate), maxOverlap) : 0;

    for (let c = 0; c < numChannels; c++) {
      const src = buf.getChannelData(Math.min(c, buf.numberOfChannels - 1));
      const dest = mergedChannels[c];

      if (isFirst || overlapSamples === 0) {
        for (let s = 0; s < bufLen; s++) {
          dest[writeOffset + s] = src[s];
        }
      } else {
        const startCrossfade = writeOffset - overlapSamples;
        for (let s = 0; s < overlapSamples; s++) {
          const t = s / overlapSamples;
          const gainIn = Math.sin(t * Math.PI * 0.5);
          const gainOut = Math.cos(t * Math.PI * 0.5);
          const existing = dest[startCrossfade + s];
          dest[startCrossfade + s] = existing * gainOut + src[s] * gainIn;
        }
        for (let s = overlapSamples; s < bufLen; s++) {
          dest[startCrossfade + s] = src[s];
        }
      }
    }

    if (isFirst) {
      writeOffset += bufLen;
    } else {
      writeOffset += bufLen - overlapSamples;
    }
  }

  return merged;
}

