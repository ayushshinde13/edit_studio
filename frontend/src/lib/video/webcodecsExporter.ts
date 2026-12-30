import {
  muxMp4VideoAndAudioWithFFmpeg,
  probeVideoFpsWithFFmpeg,
} from "./ffmpegTranscode";
import { buildAvcMp4Blob, Mp4EncodedSample, Mp4AudioInput } from "./mp4Muxer";

export type ExportFpsOption = "original" | "auto" | 30 | 60;

export const VIDEO_SPEED_PRESETS = [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2.0] as const;

const detectedFpsCache = new Map<string, number>();

type CaptureVideoElement = HTMLVideoElement & {
  captureStream?: (frameRate?: number) => MediaStream;
  mozCaptureStream?: (frameRate?: number) => MediaStream;
};

function readFourCC(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

/**
 * Parses MP4/MOV container atoms (moov -> trak[vide] -> mdhd + stts) in <2ms
 * to read the true original video frame rate without loading the whole file.
 */
async function parseMp4ContainerFps(blob: Blob): Promise<number | null> {
  try {
    let offset = 0;
    const sizeLimit = blob.size;
    let moovBuf: ArrayBuffer | null = null;
    let guard = 0;

    while (offset + 8 <= sizeLimit && guard < 128) {
      guard++;
      const hdrBuf = await blob.slice(offset, offset + 16).arrayBuffer();
      const hdrView = new DataView(hdrBuf);
      const size32 = hdrView.getUint32(0, false);
      const type = readFourCC(hdrView, 4);

      let boxSize = size32;
      let headerSize = 8;
      if (size32 === 1 && hdrBuf.byteLength >= 16) {
        const hi = hdrView.getUint32(8, false);
        const lo = hdrView.getUint32(12, false);
        boxSize = hi * 4294967296 + lo;
        headerSize = 16;
      } else if (size32 === 0) {
        boxSize = sizeLimit - offset;
      }

      if (boxSize < headerSize) break;
      if (type === "moov") {
        // Guard against malformed oversized moov (>32MB)
        if (boxSize > 32 * 1024 * 1024) return null;
        moovBuf = await blob.slice(offset + headerSize, offset + boxSize).arrayBuffer();
        break;
      }
      offset += boxSize;
    }

    if (!moovBuf) return null;
    const moovView = new DataView(moovBuf);

    const findBoxes = (
      view: DataView,
      start: number,
      end: number,
      targetType: string
    ): Array<{ start: number; end: number }> => {
      const results: Array<{ start: number; end: number }> = [];
      let pos = start;
      while (pos + 8 <= end) {
        const bSize = view.getUint32(pos, false);
        const bType = readFourCC(view, pos + 4);
        if (bSize < 8 || pos + bSize > end) break;
        if (bType === targetType) {
          results.push({ start: pos + 8, end: pos + bSize });
        }
        pos += bSize;
      }
      return results;
    };

    const tracks = findBoxes(moovView, 0, moovView.byteLength, "trak");
    for (const trak of tracks) {
      const mdias = findBoxes(moovView, trak.start, trak.end, "mdia");
      for (const mdia of mdias) {
        const hdlrs = findBoxes(moovView, mdia.start, mdia.end, "hdlr");
        let isVideoTrack = false;
        for (const h of hdlrs) {
          if (h.start + 12 <= h.end && readFourCC(moovView, h.start + 8) === "vide") {
            isVideoTrack = true;
            break;
          }
        }
        if (!isVideoTrack) continue;

        const mdhds = findBoxes(moovView, mdia.start, mdia.end, "mdhd");
        if (mdhds.length === 0) continue;
        const mdhd = mdhds[0];
        if (mdhd.start + 20 > mdhd.end) continue;
        const version = moovView.getUint8(mdhd.start);
        const timescale =
          version === 1
            ? moovView.getUint32(mdhd.start + 20, false)
            : moovView.getUint32(mdhd.start + 12, false);
        if (!timescale || timescale <= 0) continue;

        const minfs = findBoxes(moovView, mdia.start, mdia.end, "minf");
        if (minfs.length === 0) continue;
        const stbls = findBoxes(moovView, minfs[0].start, minfs[0].end, "stbl");
        if (stbls.length === 0) continue;
        const sttss = findBoxes(moovView, stbls[0].start, stbls[0].end, "stts");
        if (sttss.length === 0) continue;

        const stts = sttss[0];
        if (stts.start + 8 > stts.end) continue;
        const entryCount = moovView.getUint32(stts.start + 4, false);
        let totalSamples = 0;
        let totalTicks = 0;
        let cursor = stts.start + 8;
        for (let i = 0; i < entryCount && cursor + 8 <= stts.end; i++) {
          const sampleCount = moovView.getUint32(cursor, false);
          const sampleDelta = moovView.getUint32(cursor + 4, false);
          totalSamples += sampleCount;
          totalTicks += sampleCount * sampleDelta;
          cursor += 8;
        }

        if (totalSamples > 0 && totalTicks > 0) {
          const fps = (totalSamples * timescale) / totalTicks;
          if (Number.isFinite(fps) && fps >= 8 && fps <= 120) {
            return Math.round(fps * 1000) / 1000;
          }
        }
      }
    }
  } catch {
    // Ignore non-MP4 or truncated atom errors
  }
  return null;
}

/**
 * Inspects a loaded HTMLVideoElement synchronously to infer its native frame rate if exposed.
 */
export function detectSourceVideoFps(video: HTMLVideoElement | null | undefined): number {
  if (!video) return 30;
  const cached = video.currentSrc || video.src;
  if (cached && detectedFpsCache.has(cached)) {
    return detectedFpsCache.get(cached)!;
  }
  try {
    const cap = video as CaptureVideoElement;
    const stream =
      typeof cap.captureStream === "function"
        ? cap.captureStream()
        : typeof cap.mozCaptureStream === "function"
          ? cap.mozCaptureStream()
          : null;
    if (stream) {
      const track = stream.getVideoTracks()[0];
      const fps = track?.getSettings?.()?.frameRate;
      for (const t of stream.getTracks()) {
        try {
          t.stop();
        } catch {
          // Ignore track stop failure
        }
      }
      if (typeof fps === "number" && Number.isFinite(fps) && fps >= 8 && fps <= 120) {
        return Math.round(fps * 1000) / 1000;
      }
    }
  } catch {
    // Ignore CORS / unsupported stream inspection
  }
  return 30;
}

/**
 * Resolves "original" | "auto" | number FPS requests synchronously (prefer resolveExportFpsExact when async is allowed).
 */
export function resolveExportFps(
  requested: ExportFpsOption | number | undefined,
  video?: HTMLVideoElement | null
): number {
  if (typeof requested === "number" && Number.isFinite(requested) && requested >= 10) {
    return Math.max(10, Math.min(120, Math.round(requested * 1000) / 1000));
  }
  return detectSourceVideoFps(video);
}

/**
 * Accurately probes the source video's original FPS from MP4 atoms, MediaStreamTrack settings,
 * or FFmpeg metadata so "Original" exports match the source frame rate 1:1.
 */
export async function resolveExportFpsExact(
  requested: ExportFpsOption | number | undefined,
  video?: HTMLVideoElement | null,
  sourceBlob?: Blob | null
): Promise<number> {
  if (typeof requested === "number" && Number.isFinite(requested) && requested >= 10) {
    return Math.max(10, Math.min(120, Math.round(requested * 1000) / 1000));
  }

  const srcUrl = video?.currentSrc || video?.src || "";
  if (srcUrl && detectedFpsCache.has(srcUrl)) {
    return detectedFpsCache.get(srcUrl)!;
  }

  let blobToProbe = sourceBlob ?? null;
  if (!blobToProbe && srcUrl && srcUrl.startsWith("blob:")) {
    try {
      const res = await fetch(srcUrl);
      if (res.ok) blobToProbe = await res.blob();
    } catch {
      // Ignore revoked blob URL
    }
  }

  if (blobToProbe) {
    const mp4Fps = await parseMp4ContainerFps(blobToProbe);
    if (mp4Fps !== null) {
      if (srcUrl) detectedFpsCache.set(srcUrl, mp4Fps);
      return mp4Fps;
    }
  }

  // Fallback to live track settings
  const liveTrackFps = (() => {
    try {
      const cap = video as CaptureVideoElement | null;
      const stream =
        cap && typeof cap.captureStream === "function"
          ? cap.captureStream()
          : cap && typeof cap.mozCaptureStream === "function"
            ? cap.mozCaptureStream()
            : null;
      if (stream) {
        const fps = stream.getVideoTracks()[0]?.getSettings?.()?.frameRate;
        for (const t of stream.getTracks()) {
          try { t.stop(); } catch {}
        }
        if (typeof fps === "number" && Number.isFinite(fps) && fps >= 8 && fps <= 120) {
          return Math.round(fps * 1000) / 1000;
        }
      }
    } catch {}
    return null;
  })();

  if (liveTrackFps !== null) {
    if (srcUrl) detectedFpsCache.set(srcUrl, liveTrackFps);
    return liveTrackFps;
  }

  // Final metadata probe for WebM/MKV/MOV via FFmpeg (no network cost when muxing anyway)
  if (blobToProbe) {
    const ext = blobToProbe.type.includes("webm") ? "webm" : "mp4";
    const probed = await probeVideoFpsWithFFmpeg(blobToProbe, ext);
    if (probed !== null) {
      if (srcUrl) detectedFpsCache.set(srcUrl, probed);
      return probed;
    }
  }

  return 30;
}

/**
 * Deterministic forward-friendly seek helper that avoids redundant re-decodes
 * when the video element is already parked on the requested frame (e.g. slow-mo).
 */
export async function seekVideoFrameExact(
  video: HTMLVideoElement,
  targetSec: number,
  timeoutMs = 4000
): Promise<void> {
  const dur =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Math.max(targetSec + 0.1, 1);
  // Nudge non-zero target timestamps by +4ms past PTS quantization boundaries (e.g. 29.97fps 3003/90000 ticks)
  // so Chromium displays the intended frame instead of snapping back to the preceding frame.
  const nudgedTarget = targetSec > 0.002 ? targetSec + 0.004 : targetSec;
  const clamped = Math.max(0, Math.min(Math.max(0, dur - 0.003), nudgedTarget));

  if (Math.abs(video.currentTime - clamped) < 0.001 && video.readyState >= 2) {
    return;
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("canplay", onCanPlay);
      resolve();
    };
    const onCanPlay = () => {
      if (video.readyState >= 2) done();
    };
    const onSeeked = () => {
      if (video.readyState >= 2) {
        done();
      } else {
        video.addEventListener("canplay", onCanPlay, { once: true });
      }
    };
    const timer = setTimeout(done, timeoutMs);
    video.addEventListener("seeked", onSeeked, { once: true });
    try {
      video.currentTime = clamped;
    } catch {
      done();
    }
  });

  // Synchronize Chromium's hardware decoder compositor surface so drawImage never reads a stale frame
  if (
    typeof createImageBitmap === "function" &&
    video.readyState >= 2 &&
    video.videoWidth > 0 &&
    video.videoHeight > 0
  ) {
    try {
      const bmp = await createImageBitmap(video);
      bmp.close();
    } catch {
      // Ignore transient bitmap sync errors
    }
  }
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

export async function decodeAudioFromMediaUrl(
  url: string,
  cache?: Map<string, AudioBuffer | null>
): Promise<AudioBuffer | null> {
  if (cache?.has(url)) {
    return cache.get(url) ?? null;
  }
  const AudioCtx =
    typeof window !== "undefined"
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;
  if (!AudioCtx) return null;

  let ctx: AudioContext | null = null;
  try {
    const res = await fetch(url);
    const arr = await res.arrayBuffer();
    ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(arr);
    cache?.set(url, decoded);
    return decoded;
  } catch {
    cache?.set(url, null);
    return null;
  } finally {
    if (ctx) {
      await ctx.close().catch(() => {});
    }
  }
}

export async function renderSingleVideoOfflineAudioWav(options: {
  srcUrl: string;
  trimStart: number;
  trimEnd: number;
  playbackSpeed: number;
  muteAudio: boolean;
}): Promise<Blob | null> {
  const { srcUrl, trimStart, trimEnd, playbackSpeed, muteAudio } = options;
  if (muteAudio || !srcUrl) return null;

  const decoded = await decodeAudioFromMediaUrl(srcUrl);
  if (!decoded) return null;

  const speed = Math.max(0.25, Math.min(4.0, playbackSpeed || 1.0));
  const srcLen = Math.max(0.05, Math.min(decoded.duration - trimStart, trimEnd - trimStart));
  if (srcLen <= 0.05) return null;

  const outDur = Math.max(0.1, srcLen / speed);
  const sampleRate = 44100;
  const totalFrames = Math.max(1, Math.ceil(outDur * sampleRate));

  try {
    const offline = new OfflineAudioContext(
      Math.min(2, Math.max(1, decoded.numberOfChannels)),
      totalFrames,
      sampleRate
    );
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.playbackRate.value = speed;
    src.connect(offline.destination);
    src.start(0, Math.max(0, trimStart));
    const rendered = await offline.startRendering();
    return audioBufferToWavBlob(rendered);
  } catch {
    return null;
  }
}

export interface TimelineAudioTrackSegment {
  url: string;
  timelineStart: number;
  duration: number;
  sourceOffset: number;
  speed: number;
  volume: number; // 0..100
  muted: boolean;
  fadeIn?: number;
  fadeOut?: number;
}

export async function renderTimelineOfflineAudioWav(options: {
  segments: TimelineAudioTrackSegment[];
  totalOutputDuration: number;
  masterSpeed?: number;
}): Promise<Blob | null> {
  const { segments, totalOutputDuration, masterSpeed = 1.0 } = options;
  const activeSegments = segments.filter((s) => !s.muted && s.volume > 0 && s.duration > 0.02);
  if (activeSegments.length === 0 || totalOutputDuration <= 0.05) return null;

  const cache = new Map<string, AudioBuffer | null>();
  const buffers = await Promise.all(
    activeSegments.map(async (seg) => ({
      seg,
      buf: await decodeAudioFromMediaUrl(seg.url, cache),
    }))
  );

  const playable = buffers.filter((item): item is { seg: TimelineAudioTrackSegment; buf: AudioBuffer } =>
    Boolean(item.buf)
  );
  if (playable.length === 0) return null;

  const speedScale = Math.max(0.25, Math.min(4.0, masterSpeed || 1.0));
  const sampleRate = 44100;
  const totalSamples = Math.max(1, Math.ceil(totalOutputDuration * sampleRate));

  try {
    const offline = new OfflineAudioContext(2, totalSamples, sampleRate);

    for (const { seg, buf } of playable) {
      const startOut = Math.max(0, seg.timelineStart / speedScale);
      const durOut = Math.max(0.05, seg.duration / speedScale);
      if (startOut >= totalOutputDuration) continue;

      const src = offline.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.25, Math.min(4.0, (seg.speed || 1) * speedScale));

      const gain = offline.createGain();
      const targetVol = Math.max(0, Math.min(1.5, seg.volume / 100));
      const fIn = Math.min(durOut * 0.45, seg.fadeIn ?? 0);
      const fOut = Math.min(durOut * 0.45, seg.fadeOut ?? 0);

      if (fIn > 0.02) {
        gain.gain.setValueAtTime(0, startOut);
        gain.gain.linearRampToValueAtTime(targetVol, startOut + fIn);
      } else {
        gain.gain.setValueAtTime(targetVol, startOut);
      }
      if (fOut > 0.02) {
        gain.gain.setValueAtTime(targetVol, Math.max(startOut + fIn, startOut + durOut - fOut));
        gain.gain.linearRampToValueAtTime(0, startOut + durOut);
      }

      src.connect(gain);
      gain.connect(offline.destination);
      src.start(startOut, Math.max(0, seg.sourceOffset));
      src.stop(Math.min(totalOutputDuration, startOut + durOut));
    }

    const rendered = await offline.startRendering();
    return audioBufferToWavBlob(rendered);
  } catch {
    return null;
  }
}

async function getSupportedAvcConfigs(
  width: number,
  height: number,
  bitrate: number,
  fps: number
): Promise<VideoEncoderConfig[]> {
  if (typeof VideoEncoder === "undefined") return [];

  const isHighRes = width * height > 1920 * 1088;
  const isHighRate = fps > 40 || width * height > 1280 * 720;
  // Constrained Baseline / Main first to avoid B-frame reordering stutter across devices
  const codecs = isHighRes
    ? ["avc1.4d0033", "avc1.640033", "avc1.4d002a", "avc1.64002a"]
    : isHighRate
      ? ["avc1.42E02a", "avc1.4d002a", "avc1.64002a", "avc1.42E01F"]
      : ["avc1.42E01F", "avc1.4d001f", "avc1.4d002a", "avc1.640028"];

  const configs: VideoEncoderConfig[] = [];
  const seenKeys = new Set<string>();

  for (const hardwareAcceleration of ["prefer-hardware", "no-preference", "prefer-software"] as const) {
    for (const latencyMode of ["realtime", "quality"] as const) {
      for (const codec of codecs) {
        const cfg: VideoEncoderConfig = {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          latencyMode,
          hardwareAcceleration,
          avc: { format: "avc" },
        };
        try {
          const res = await VideoEncoder.isConfigSupported(cfg);
          if (res.supported) {
            const resolvedCfg = res.config ?? cfg;
            const key = `${resolvedCfg.codec}:${resolvedCfg.hardwareAcceleration ?? hardwareAcceleration}:${resolvedCfg.latencyMode ?? latencyMode}`;
            if (!seenKeys.has(key)) {
              seenKeys.add(key);
              configs.push(resolvedCfg);
            }
          }
        } catch {
          // Try next codec profile
        }
      }
    }
  }
  return configs;
}

export interface WebCodecsExportOptions {
  canvas: HTMLCanvasElement;
  outputDurationSec: number;
  fps: number;
  bitrate: number;
  wavAudioBlob?: Blob | null;
  renderFrameAtOutputTime: (outputTimeSec: number) => Promise<void> | void;
  onProgress?: (percent: number, outputTimeSec: number) => void;
  isCancelled?: () => boolean;
}

async function preflightVideoEncoderConfig(
  config: VideoEncoderConfig,
  canvas: HTMLCanvasElement
): Promise<boolean> {
  let errFlag = false;
  let emitted = false;
  const probe = new VideoEncoder({
    output: () => {
      emitted = true;
    },
    error: () => {
      errFlag = true;
    },
  });
  try {
    probe.configure(config);
    const vf = new VideoFrame(canvas, { timestamp: 0, duration: 33333 });
    try {
      probe.encode(vf, { keyFrame: true });
    } finally {
      vf.close();
    }
    await probe.flush();
    return !errFlag && emitted;
  } catch {
    return false;
  } finally {
    try {
      if (probe.state !== "closed") probe.close();
    } catch {}
  }
}

async function encodeWavBlobToAacWithWebCodecs(wavBlob: Blob): Promise<Mp4AudioInput | null> {
  if (
    typeof AudioEncoder === "undefined" ||
    typeof AudioData === "undefined" ||
    wavBlob.size <= 44
  ) {
    return null;
  }

  try {
    const arr = await wavBlob.arrayBuffer();
    if (arr.byteLength <= 44) return null;
    const view = new DataView(arr);
    const numChannels = view.getUint16(22, true);
    const sampleRate = view.getUint32(24, true);
    const bitsPerSample = view.getUint16(34, true);
    if (bitsPerSample !== 16 || numChannels < 1 || numChannels > 2 || sampleRate < 8000) {
      return null;
    }

    const bitrate = 128_000;
    const cfg: AudioEncoderConfig = {
      codec: "mp4a.40.2",
      sampleRate,
      numberOfChannels: numChannels,
      bitrate,
    };
    const sup = await AudioEncoder.isConfigSupported(cfg);
    if (!sup.supported) return null;

    const pcmBytes = new Int16Array(arr, 44);
    const totalFrames = Math.floor(pcmBytes.length / numChannels);
    if (totalFrames <= 0) return null;

    const aacSamples: Uint8Array[] = [];
    const ascHolder: { asc: Uint8Array | null } = { asc: null };
    let audioErr = false;

    const audioEncoder = new AudioEncoder({
      output: (chunk, metadata) => {
        if (!ascHolder.asc && metadata?.decoderConfig?.description) {
          const desc = metadata.decoderConfig.description;
          ascHolder.asc = ArrayBuffer.isView(desc)
            ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength).slice()
            : new Uint8Array(desc).slice();
        }
        const buf = new Uint8Array(chunk.byteLength);
        chunk.copyTo(buf);
        aacSamples.push(buf);
      },
      error: () => {
        audioErr = true;
      },
    });

    try {
      audioEncoder.configure(sup.config ?? cfg);

      const BLOCK = 1024;
      for (let offset = 0; offset < totalFrames; offset += BLOCK) {
        if (audioErr) return null;
        const count = Math.min(BLOCK, totalFrames - offset);
        const planar = new Float32Array(count * numChannels);
        for (let ch = 0; ch < numChannels; ch++) {
          const chBase = ch * count;
          for (let i = 0; i < count; i++) {
            planar[chBase + i] = pcmBytes[(offset + i) * numChannels + ch] / 32768;
          }
        }
        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate,
          numberOfFrames: count,
          numberOfChannels: numChannels,
          timestamp: Math.round((offset * 1_000_000) / sampleRate),
          data: planar,
        });
        try {
          audioEncoder.encode(audioData);
        } finally {
          audioData.close();
        }
      }

      await audioEncoder.flush();
      if (audioErr || aacSamples.length === 0) return null;
      return {
        samples: aacSamples,
        sampleRate,
        channelCount: numChannels,
        aacConfig: ascHolder.asc,
        bitrate,
      };
    } finally {
      try {
        if (audioEncoder.state !== "closed") audioEncoder.close();
      } catch {}
    }
  } catch {
    return null;
  }
}

/**
 * Deterministic frame-by-frame WebCodecs H.264 encoder + FFmpeg +faststart muxer.
 * Automatically preflights GPU vs software OpenH264 configs so it never falls back
 * silently to choppy MediaRecorder capture when a hardware driver rejects a profile.
 */
export async function exportCanvasDeterministicWithWebCodecs(
  options: WebCodecsExportOptions
): Promise<{ blob: Blob; mimeType: string; extension: string } | null> {
  const {
    canvas,
    outputDurationSec,
    fps,
    bitrate,
    wavAudioBlob,
    renderFrameAtOutputTime,
    onProgress,
    isCancelled,
  } = options;

  if (
    typeof window === "undefined" ||
    typeof VideoEncoder === "undefined" ||
    typeof VideoFrame === "undefined"
  ) {
    return null;
  }

  const width = Math.max(2, Math.floor(canvas.width / 2) * 2);
  const height = Math.max(2, Math.floor(canvas.height / 2) * 2);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const safeFps = Math.max(10, Math.min(120, Math.round((fps || 30) * 1000) / 1000));
  const candidateConfigs = await getSupportedAvcConfigs(width, height, bitrate, safeFps);
  if (candidateConfigs.length === 0) return null;

  // Render first frame before preflight so probe encodes valid real pixels
  await renderFrameAtOutputTime(0);
  if (isCancelled?.()) return null;

  let chosenConfig: VideoEncoderConfig | null = null;
  for (const cfg of candidateConfigs) {
    if (isCancelled?.()) return null;
    if (await preflightVideoEncoderConfig(cfg, canvas)) {
      chosenConfig = cfg;
      break;
    }
  }
  if (!chosenConfig) return null;

  const samples: Mp4EncodedSample[] = [];
  const codecHeader: { avcC: Uint8Array | null } = { avcC: null };
  let encodeError: unknown = null;

  const encoder = new VideoEncoder({
    output: (chunk, metadata) => {
      if (!codecHeader.avcC && metadata?.decoderConfig?.description) {
        const desc = metadata.decoderConfig.description;
        codecHeader.avcC = ArrayBuffer.isView(desc)
          ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength).slice()
          : new Uint8Array(desc).slice();
      }
      const buf = new Uint8Array(chunk.byteLength);
      chunk.copyTo(buf);
      samples.push({
        data: buf,
        isKeyFrame: chunk.type === "key",
        timestampUs: chunk.timestamp,
      });
    },
    error: (err) => {
      encodeError = err;
    },
  });

  try {
    encoder.configure(chosenConfig);

    const frameDurUs = Math.round(1_000_000 / safeFps);
    const totalFrames = Math.max(1, Math.round(outputDurationSec * safeFps));
    const keyInterval = Math.max(1, Math.round(safeFps));
    let lastPct = 2;

    for (let i = 0; i < totalFrames; i++) {
      if (isCancelled?.() || encodeError) return null;

      const outputT = Math.min(outputDurationSec, i / safeFps);
      await renderFrameAtOutputTime(outputT);
      if (isCancelled?.() || encodeError) return null;

      while (encoder.encodeQueueSize > 6) {
        await new Promise((r) => setTimeout(r, 8));
        if (isCancelled?.() || encodeError) return null;
      }

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurUs,
        duration: frameDurUs,
      });
      try {
        encoder.encode(frame, { keyFrame: i === 0 || i % keyInterval === 0 });
      } finally {
        frame.close();
      }

      const nextPct = Math.min(89, Math.max(4, Math.round(((i + 1) / totalFrames) * 88)));
      if (nextPct !== lastPct) {
        lastPct = nextPct;
        onProgress?.(nextPct, outputT);
      }

      if (i % 4 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    await encoder.flush();
    if (
      encodeError ||
      isCancelled?.() ||
      samples.length === 0 ||
      !codecHeader.avcC ||
      codecHeader.avcC.byteLength < 7
    ) {
      return null;
    }

    onProgress?.(91, outputDurationSec);
    // Encode audio natively via WebCodecs AAC-LC first so video + audio lock inside 1 fast MP4 pass
    let nativeAacAudio: Mp4AudioInput | null = null;
    if (wavAudioBlob && wavAudioBlob.size > 44) {
      nativeAacAudio = await encodeWavBlobToAacWithWebCodecs(wavAudioBlob);
    }

    if (nativeAacAudio || !wavAudioBlob || wavAudioBlob.size <= 44) {
      const directMp4 = buildAvcMp4Blob({
        samples,
        avcC: codecHeader.avcC,
        width,
        height,
        fps: safeFps,
        audio: nativeAacAudio,
      });
      onProgress?.(99, outputDurationSec);
      return {
        blob: directMp4,
        mimeType: "video/mp4",
        extension: "mp4",
      };
    }

    const mp4VideoBlob = buildAvcMp4Blob({
      samples,
      avcC: codecHeader.avcC,
      width,
      height,
      fps: safeFps,
    });

    const muxed = await muxMp4VideoAndAudioWithFFmpeg({
      mp4VideoBlob,
      wavAudioBlob,
      onProgress: (pct) => onProgress?.(pct, outputDurationSec),
    });
    return muxed;
  } catch (err) {
    console.warn("WebCodecs deterministic export unavailable, falling back:", err);
    return null;
  } finally {
    try {
      if (encoder.state !== "closed") {
        encoder.close();
      }
    } catch {
      // Ignore encoder cleanup error
    }
  }
}
