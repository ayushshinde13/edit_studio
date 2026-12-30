const FFMPEG_CORE_UMD_CDNS = [
  "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd",
  "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd",
];

// Self-contained classic Web Worker wrapping @ffmpeg/core UMD directly.
// Avoids @ffmpeg/ffmpeg's dynamic `new Worker(new URL(..., import.meta.url))`
// which breaks Next.js Turbopack static module analysis.
const FFMPEG_WORKER_SOURCE = `
let ffmpeg = null;

self.onmessage = async (event) => {
  const { id, type, data } = event.data;
  try {
    if (type === "LOAD") {
      if (!ffmpeg) {
        importScripts(data.coreURL);
        if (typeof self.createFFmpegCore !== "function") {
          throw new Error("createFFmpegCore failed to initialize");
        }
        const meta = btoa(JSON.stringify({ wasmURL: data.wasmURL, workerURL: data.coreURL }));
        ffmpeg = await self.createFFmpegCore({
          mainScriptUrlOrBlob: data.coreURL + "#" + meta,
        });
        ffmpeg.setLogger((log) => self.postMessage({ type: "LOG", data: log }));
        ffmpeg.setProgress((prog) => self.postMessage({ type: "PROGRESS", data: prog }));
      }
      self.postMessage({ id, type: "OK", data: true });
    } else if (type === "WRITE") {
      ffmpeg.FS.writeFile(data.path, new Uint8Array(data.buffer));
      self.postMessage({ id, type: "OK", data: true });
    } else if (type === "EXEC") {
      ffmpeg.setTimeout(-1);
      ffmpeg.exec(...data.args);
      const ret = ffmpeg.ret;
      ffmpeg.reset();
      self.postMessage({ id, type: "OK", data: ret });
    } else if (type === "READ") {
      const out = ffmpeg.FS.readFile(data.path);
      const copy = new Uint8Array(out.byteLength);
      copy.set(out);
      self.postMessage({ id, type: "OK", data: copy.buffer }, [copy.buffer]);
    } else if (type === "DELETE") {
      try {
        ffmpeg.FS.unlink(data.path);
      } catch (_) {}
      self.postMessage({ id, type: "OK", data: true });
    }
  } catch (err) {
    self.postMessage({
      id,
      type: "ERR",
      data: err && err.message ? err.message : String(err),
    });
  }
};
`;

async function fetchAsBlobURL(url: string, mimeType: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  const buf = await res.arrayBuffer();
  return URL.createObjectURL(new Blob([buf], { type: mimeType }));
}

class BrowserFFmpegClient {
  private worker: Worker | null = null;
  private workerUrl: string | null = null;
  private loaded = false;
  private msgId = 0;
  private pending = new Map<
    number,
    { resolve: (val: unknown) => void; reject: (err: Error) => void }
  >();
  private progressListeners = new Set<(data: { progress: number; time?: number }) => void>();
  private logListeners = new Set<(message: string) => void>();

  onProgress(fn: (data: { progress: number; time?: number }) => void): () => void {
    this.progressListeners.add(fn);
    return () => {
      this.progressListeners.delete(fn);
    };
  }

  onLog(fn: (message: string) => void): () => void {
    this.logListeners.add(fn);
    return () => {
      this.logListeners.delete(fn);
    };
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const blob = new Blob([FFMPEG_WORKER_SOURCE], { type: "text/javascript" });
    this.workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(this.workerUrl);
    worker.onmessage = (ev: MessageEvent<{ id?: number; type: string; data: unknown }>) => {
      const { id, type, data } = ev.data;
      if (type === "PROGRESS") {
        const progObj = data as { progress?: number; time?: number } | undefined;
        const prog = progObj?.progress;
        const time = progObj?.time;
        if (typeof prog === "number") {
          this.progressListeners.forEach((cb) => cb({ progress: prog, time }));
        }
        return;
      }
      if (type === "LOG") {
        const logObj = data as { message?: string } | undefined;
        if (typeof logObj?.message === "string") {
          this.logListeners.forEach((cb) => cb(logObj.message!));
        }
        return;
      }
      if (id === undefined) return;
      const entry = this.pending.get(id);
      if (!entry) return;
      this.pending.delete(id);
      if (type === "ERR") {
        entry.reject(new Error(typeof data === "string" ? data : "FFmpeg worker error"));
      } else {
        entry.resolve(data);
      }
    };
    this.worker = worker;
    return worker;
  }

  private call(type: string, data: Record<string, unknown>, transfer: Transferable[] = []) {
    const worker = this.ensureWorker();
    const id = ++this.msgId;
    return new Promise<unknown>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ id, type, data }, transfer);
    });
  }

  async load(onStatus?: (message: string, progress: number) => void): Promise<void> {
    if (this.loaded) return;
    let lastError: unknown = null;

    for (const baseURL of FFMPEG_CORE_UMD_CDNS) {
      let coreURL: string | null = null;
      let wasmURL: string | null = null;
      try {
        onStatus?.("Downloading browser video decoder (first time only)...", 12);
        [coreURL, wasmURL] = await Promise.all([
          fetchAsBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
          fetchAsBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
        ]);
        onStatus?.("Initializing FFmpeg WASM engine...", 25);
        await this.call("LOAD", { coreURL, wasmURL });
        this.loaded = true;
        return;
      } catch (err) {
        lastError = err;
        console.warn(`Failed loading FFmpeg core from ${baseURL}:`, err);
      } finally {
        if (coreURL) URL.revokeObjectURL(coreURL);
        if (wasmURL) URL.revokeObjectURL(wasmURL);
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error("Failed to load browser FFmpeg transcoder.");
  }

  async writeFile(path: string, data: Blob): Promise<void> {
    const buffer = await data.arrayBuffer();
    await this.call("WRITE", { path, buffer }, [buffer]);
  }

  async exec(args: string[]): Promise<number> {
    return (await this.call("EXEC", { args })) as number;
  }

  async readFile(path: string): Promise<Uint8Array> {
    const buf = (await this.call("READ", { path })) as ArrayBuffer;
    return new Uint8Array(buf);
  }

  async deleteFile(path: string): Promise<void> {
    await this.call("DELETE", { path });
  }
}

let clientInstance: BrowserFFmpegClient | null = null;
let loadPromise: Promise<BrowserFFmpegClient> | null = null;

async function getFFmpegClient(
  onStatus?: (message: string, progress: number) => void
): Promise<BrowserFFmpegClient> {
  if (clientInstance) {
    await clientInstance.load(onStatus);
    return clientInstance;
  }
  if (!loadPromise) {
    loadPromise = (async () => {
      const client = new BrowserFFmpegClient();
      await client.load(onStatus);
      clientInstance = client;
      return client;
    })().catch((err) => {
      loadPromise = null;
      throw err;
    });
  }
  return loadPromise;
}

export interface TranscodeResult {
  blob: Blob;
  url: string;
  mimeType: string;
  fileName: string;
}

/**
 * Converts browser-unsupported video formats (HEVC/H.265, 10-bit, ProRes MOV,
 * MKV, AVI, etc.) into a standard 8-bit H.264 MP4 (or VP8 WebM fallback) inside browser memory.
 */
export async function transcodeVideoForBrowser(
  file: File,
  onProgress?: (message: string, percent: number) => void
): Promise<TranscodeResult> {
  const ffmpeg = await getFFmpegClient(onProgress);

  const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
  const inputExt = extMatch ? extMatch[1].toLowerCase() : "mp4";
  const stamp = Date.now();
  const inputName = `input_${stamp}.${inputExt}`;
  const outMp4 = `out_${stamp}.mp4`;
  const outWebm = `out_${stamp}.webm`;

  const unsub = ffmpeg.onProgress(({ progress }) => {
    if (Number.isFinite(progress) && progress >= 0) {
      const pct = Math.min(96, Math.max(30, Math.round(30 + Math.min(1, progress) * 66)));
      onProgress?.("Converting video codec to browser-compatible H.264 MP4...", pct);
    }
  });

  try {
    onProgress?.("Reading video into browser memory...", 28);
    await ffmpeg.writeFile(inputName, file);

    onProgress?.("Converting video codec to browser-compatible H.264 MP4...", 32);
    const mp4Exit = await ffmpeg.exec([
      "-i",
      inputName,
      "-map",
      "0:v:0",
      "-map",
      "0:a?",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      "-vf",
      "scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      outMp4,
    ]);

    if (mp4Exit === 0) {
      const data = await ffmpeg.readFile(outMp4);
      if (data && data.byteLength > 0) {
        const blob = new Blob([data.slice().buffer], { type: "video/mp4" });
        const baseName = file.name.replace(/\.[^/.]+$/, "");
        onProgress?.("Ready", 100);
        return {
          blob,
          url: URL.createObjectURL(blob),
          mimeType: "video/mp4",
          fileName: `${baseName}_h264.mp4`,
        };
      }
    }

    onProgress?.("Retrying conversion to VP8 WebM...", 45);
    const webmExit = await ffmpeg.exec([
      "-i",
      inputName,
      "-map",
      "0:v:0",
      "-map",
      "0:a?",
      "-c:v",
      "libvpx",
      "-deadline",
      "realtime",
      "-cpu-used",
      "8",
      "-crf",
      "24",
      "-b:v",
      "2M",
      "-vf",
      "scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "-c:a",
      "libopus",
      outWebm,
    ]);

    if (webmExit === 0) {
      const data = await ffmpeg.readFile(outWebm);
      if (data && data.byteLength > 0) {
        const blob = new Blob([data.slice().buffer], { type: "video/webm" });
        const baseName = file.name.replace(/\.[^/.]+$/, "");
        onProgress?.("Ready", 100);
        return {
          blob,
          url: URL.createObjectURL(blob),
          mimeType: "video/webm",
          fileName: `${baseName}_vp8.webm`,
        };
      }
    }

    throw new Error("Could not transcode this video format inside browser memory.");
  } finally {
    unsub();
    for (const f of [inputName, outMp4, outWebm]) {
      try {
        await ffmpeg.deleteFile(f);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

/**
 * Fallback audio extraction via FFmpeg WASM when Web Audio decodeAudioData
 * cannot demux a container (e.g., MKV, AVI, MOV with AC3/ALAC).
 */
export async function extractAudioWithFFmpeg(
  file: File,
  format: "mp3" | "wav"
): Promise<Blob> {
  const ffmpeg = await getFFmpegClient();
  const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
  const inputExt = extMatch ? extMatch[1].toLowerCase() : "mp4";
  const stamp = Date.now();
  const inputName = `aud_in_${stamp}.${inputExt}`;
  const outName = `aud_out_${stamp}.${format}`;

  try {
    await ffmpeg.writeFile(inputName, file);
    const args =
      format === "mp3"
        ? ["-i", inputName, "-vn", "-acodec", "libmp3lame", "-b:a", "192k", outName]
        : ["-i", inputName, "-vn", "-acodec", "pcm_s16le", "-ar", "44100", outName];

    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error("FFmpeg audio extraction failed.");
    }

    const data = await ffmpeg.readFile(outName);
    return new Blob([data.slice().buffer], {
      type: format === "mp3" ? "audio/mpeg" : "audio/wav",
    });
  } finally {
    for (const f of [inputName, outName]) {
      try {
        await ffmpeg.deleteFile(f);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export interface TrimVideoFFmpegOptions {
  file: File;
  trimStart: number;
  trimEnd: number;
  playbackSpeed: number;
  muteAudio: boolean;
  targetFps?: number | "original" | "auto";
  onProgress?: (percent: number) => void;
  isCancelled?: () => boolean;
}

function buildAtempoFilter(speed: number): string {
  const filters: string[] = ["asetpts=PTS-STARTPTS"];
  let remaining = speed;
  while (remaining > 2.0 + 1e-4) {
    filters.push("atempo=2.0");
    remaining /= 2.0;
  }
  while (remaining < 0.5 - 1e-4) {
    filters.push("atempo=0.5");
    remaining /= 0.5;
  }
  filters.push(`atempo=${remaining.toFixed(4)}`);
  return filters.join(",");
}

/**
 * Accurate H.264 + AAC MP4 trim & speed export via FFmpeg WASM.
 * Produces a universally playable MP4 (yuv420p, even dimensions, +faststart moov)
 * across Windows Media Player, Chrome, mobile players, and video editors.
 */
export async function trimVideoWithFFmpeg(
  options: TrimVideoFFmpegOptions
): Promise<{ blob: Blob; mimeType: string; extension: string } | null> {
  const {
    file,
    trimStart,
    trimEnd,
    playbackSpeed,
    muteAudio,
    targetFps = "original",
    onProgress,
    isCancelled,
  } = options;

  // Guard 32-bit WASM MEMFS against huge files exceeding ~450MB combined buffers
  if (file.size > 200 * 1024 * 1024) {
    return null;
  }

  let ffmpeg: BrowserFFmpegClient | null = null;
  let unsub: (() => void) | null = null;
  const stamp = Date.now();
  const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
  const inputExt = extMatch ? extMatch[1].toLowerCase() : "mp4";
  const inputName = `trim_in_${stamp}.${inputExt}`;
  const outName = `trim_out_${stamp}.mp4`;

  try {
    ffmpeg = await getFFmpegClient((_msg, pct) => {
      onProgress?.(Math.min(14, Math.max(4, Math.round(pct * 0.5))));
    });
    if (isCancelled?.()) return null;

    const safeStart = Math.max(0, trimStart);
    const clipDur = Math.max(0.5, trimEnd - safeStart);
    const speed = Math.max(0.25, Math.min(4.0, playbackSpeed || 1.0));
    const expectedOutputDur = Math.max(0.25, clipDur / speed);

    unsub = ffmpeg.onProgress(({ progress, time }) => {
      if (isCancelled?.()) return;
      const timeSec = typeof time === "number" && Number.isFinite(time) && time > 0 ? time / 1_000_000 : 0;
      const ratio =
        timeSec > 0
          ? Math.min(1, timeSec / expectedOutputDur)
          : Number.isFinite(progress) && progress > 0
            ? Math.min(1, progress)
            : 0;
      const pct = Math.min(97, Math.max(20, Math.round(20 + ratio * 77)));
      onProgress?.(pct);
    });

    onProgress?.(16);
    await ffmpeg.writeFile(inputName, file);
    if (isCancelled?.()) return null;
    onProgress?.(20);

    const vf =
      speed === 1.0
        ? "scale=trunc(iw/2)*2:trunc(ih/2)*2,setpts=PTS-STARTPTS"
        : `scale=trunc(iw/2)*2:trunc(ih/2)*2,setpts=(PTS-STARTPTS)/${speed.toFixed(4)}`;

    const numericFps =
      typeof targetFps === "number" && Number.isFinite(targetFps)
        ? Math.max(10, Math.min(120, Math.round(targetFps * 1000) / 1000))
        : null;

    const buildArgs = (includeAudio: boolean): string[] => [
      "-ss",
      safeStart.toFixed(3),
      "-t",
      clipDur.toFixed(3),
      "-i",
      inputName,
      "-map",
      "0:v:0",
      ...(includeAudio ? ["-map", "0:a?"] : []),
      "-vf",
      vf,
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-profile:v",
      "main",
      "-level",
      "4.0",
      "-crf",
      "23",
      "-pix_fmt",
      "yuv420p",
      ...(numericFps !== null
        ? ["-r", String(numericFps), "-vsync", "cfr"]
        : ["-vsync", "vfr"]),
      ...(includeAudio
        ? [
            ...(speed !== 1.0 ? ["-af", buildAtempoFilter(speed)] : []),
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-ar",
            "44100",
            "-ac",
            "2",
          ]
        : ["-an"]),
      "-avoid_negative_ts",
      "make_zero",
      "-movflags",
      "+faststart",
      outName,
    ];

    let exitCode = await ffmpeg.exec(buildArgs(!muteAudio));
    if (isCancelled?.()) return null;

    // If audio filter failed because source file has no audio stream, retry cleanly as video-only
    if (exitCode !== 0 && !muteAudio) {
      try {
        await ffmpeg.deleteFile(outName);
      } catch {
        // Ignore missing partial file
      }
      exitCode = await ffmpeg.exec(buildArgs(false));
      if (isCancelled?.()) return null;
    }

    if (exitCode !== 0) return null;

    const data = await ffmpeg.readFile(outName);
    if (!data || data.byteLength === 0 || isCancelled?.()) return null;

    onProgress?.(99);
    return {
      blob: new Blob([data.slice().buffer], { type: "video/mp4" }),
      mimeType: "video/mp4",
      extension: "mp4",
    };
  } catch (err) {
    console.warn("FFmpeg MP4 trim unavailable, falling back to browser recorder:", err);
    return null;
  } finally {
    unsub?.();
    if (ffmpeg) {
      for (const f of [inputName, outName]) {
        try {
          await ffmpeg.deleteFile(f);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }
}

/**
 * Converts a recorded WebM/fragmented blob into a clean +faststart H.264/AAC MP4
 * so exports send and play reliably across WhatsApp, Instagram, Telegram, mobile, and desktop players.
 */
export async function convertBlobToMp4WithFFmpeg(
  blob: Blob,
  inputExtension: string,
  onProgress?: (percent: number) => void,
  targetFps: number | "original" | "auto" = "original"
): Promise<{ blob: Blob; mimeType: string; extension: string } | null> {
  if (blob.size === 0 || blob.size > 150 * 1024 * 1024) {
    return null;
  }

  let ffmpeg: BrowserFFmpegClient | null = null;
  let unsub: (() => void) | null = null;
  const stamp = Date.now();
  const safeExt = inputExtension === "mp4" ? "mp4" : "webm";
  const inputName = `conv_in_${stamp}.${safeExt}`;
  const outName = `conv_out_${stamp}.mp4`;
  const numericFps =
    typeof targetFps === "number" && Number.isFinite(targetFps)
      ? Math.max(10, Math.min(120, Math.round(targetFps * 1000) / 1000))
      : null;

  try {
    ffmpeg = await getFFmpegClient((_msg, p) => {
      if (onProgress) onProgress(Math.min(98, Math.max(91, Math.round(90 + (p / 100) * 5))));
    });
    unsub = ffmpeg.onProgress(({ progress }) => {
      if (onProgress && Number.isFinite(progress) && progress >= 0) {
        onProgress(Math.min(99, Math.max(93, Math.round(93 + Math.min(1, progress) * 6))));
      }
    });

    await ffmpeg.writeFile(inputName, blob);

    const buildArgs = (withAudio: boolean): string[] => [
      "-fflags",
      "+genpts",
      "-i",
      inputName,
      "-map",
      "0:v:0",
      ...(withAudio ? ["-map", "0:a?"] : []),
      "-vf",
      "scale=trunc(iw/2)*2:trunc(ih/2)*2,setpts=PTS-STARTPTS",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-profile:v",
      "main",
      "-level",
      "4.0",
      "-g",
      String(numericFps ? Math.round(numericFps * 2) : 60),
      "-crf",
      "21",
      "-pix_fmt",
      "yuv420p",
      ...(numericFps !== null
        ? ["-r", String(numericFps), "-vsync", "cfr"]
        : ["-vsync", "vfr"]),
      ...(withAudio
        ? ["-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2"]
        : ["-an"]),
      "-avoid_negative_ts",
      "make_zero",
      "-movflags",
      "+faststart",
      outName,
    ];

    let exitCode = await ffmpeg.exec(buildArgs(true));
    if (exitCode !== 0) {
      try {
        await ffmpeg.deleteFile(outName);
      } catch {
        // Ignore missing partial file
      }
      exitCode = await ffmpeg.exec(buildArgs(false));
    }

    if (exitCode !== 0) return null;
    const data = await ffmpeg.readFile(outName);
    if (!data || data.byteLength === 0) return null;

    return {
      blob: new Blob([data.slice().buffer], { type: "video/mp4" }),
      mimeType: "video/mp4",
      extension: "mp4",
    };
  } catch (err) {
    console.warn("Could not finalize MP4 container via FFmpeg:", err);
    return null;
  } finally {
    unsub?.();
    if (ffmpeg) {
      for (const f of [inputName, outName]) {
        try {
          await ffmpeg.deleteFile(f);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }
}

/**
 * Remuxes raw WebCodecs Annex-B H.264 video stream and optional PCM WAV audio
 * into a share-ready +faststart MP4 without re-encoding video frames (-c:v copy).
 */
export async function muxH264AndAudioToMp4WithFFmpeg(options: {
  h264Data: Uint8Array;
  fps: number;
  wavAudioBlob?: Blob | null;
  onProgress?: (percent: number) => void;
}): Promise<{ blob: Blob; mimeType: string; extension: string } | null> {
  const { h264Data, fps, wavAudioBlob, onProgress } = options;
  if (!h264Data || h264Data.byteLength === 0) return null;

  let ffmpeg: BrowserFFmpegClient | null = null;
  let unsub: (() => void) | null = null;
  const stamp = Date.now();
  const safeFps = Math.max(10, Math.min(120, Math.round((fps || 30) * 1000) / 1000));
  const videoName = `wc_in_${stamp}.h264`;
  const audioName = `wc_aud_${stamp}.wav`;
  const outName = `wc_out_${stamp}.mp4`;
  const hasAudio = Boolean(wavAudioBlob && wavAudioBlob.size > 44);

  try {
    ffmpeg = await getFFmpegClient((_msg, p) => {
      onProgress?.(Math.min(95, Math.max(91, Math.round(90 + (p / 100) * 5))));
    });
    unsub = ffmpeg.onProgress(({ progress }) => {
      if (onProgress && Number.isFinite(progress) && progress >= 0) {
        onProgress(Math.min(99, Math.max(95, Math.round(95 + Math.min(1, progress) * 4))));
      }
    });

    const h264Copy = h264Data.slice();
    await ffmpeg.writeFile(videoName, new Blob([h264Copy.buffer], { type: "video/h264" }));
    if (hasAudio && wavAudioBlob) {
      await ffmpeg.writeFile(audioName, wavAudioBlob);
    }

    const args = [
      "-fflags",
      "+genpts",
      "-framerate",
      String(safeFps),
      "-r",
      String(safeFps),
      "-f",
      "h264",
      "-i",
      videoName,
      ...(hasAudio ? ["-i", audioName] : []),
      "-c:v",
      "copy",
      ...(hasAudio
        ? [
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-shortest",
          ]
        : ["-an"]),
      "-movflags",
      "+faststart",
      outName,
    ];

    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) return null;

    const data = await ffmpeg.readFile(outName);
    if (!data || data.byteLength === 0) return null;

    onProgress?.(99);
    return {
      blob: new Blob([data.slice().buffer], { type: "video/mp4" }),
      mimeType: "video/mp4",
      extension: "mp4",
    };
  } catch (err) {
    console.warn("WebCodecs H.264 + AAC mux failed:", err);
    return null;
  } finally {
    unsub?.();
    if (ffmpeg) {
      for (const f of [videoName, audioName, outName]) {
        try {
          await ffmpeg.deleteFile(f);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }
}

/**
 * Muxes an already timestamped MP4 video container (exact stts/mdhd frame rate) with WAV audio
 * using -c:v copy + AAC +faststart, preserving exact playback speed without raw H.264 FPS drift.
 */
export async function muxMp4VideoAndAudioWithFFmpeg(options: {
  mp4VideoBlob: Blob;
  wavAudioBlob?: Blob | null;
  onProgress?: (percent: number) => void;
}): Promise<{ blob: Blob; mimeType: string; extension: string } | null> {
  const { mp4VideoBlob, wavAudioBlob, onProgress } = options;
  if (!mp4VideoBlob || mp4VideoBlob.size === 0) return null;

  const hasAudio = Boolean(wavAudioBlob && wavAudioBlob.size > 44);
  if (!hasAudio || !wavAudioBlob) {
    onProgress?.(99);
    return {
      blob: mp4VideoBlob,
      mimeType: "video/mp4",
      extension: "mp4",
    };
  }

  let ffmpeg: BrowserFFmpegClient | null = null;
  let unsub: (() => void) | null = null;
  const stamp = Date.now();
  const videoName = `wc_vid_${stamp}.mp4`;
  const audioName = `wc_aud_${stamp}.wav`;
  const outName = `wc_mux_${stamp}.mp4`;

  try {
    ffmpeg = await getFFmpegClient((_msg, p) => {
      onProgress?.(Math.min(95, Math.max(91, Math.round(90 + (p / 100) * 5))));
    });
    unsub = ffmpeg.onProgress(({ progress }) => {
      if (onProgress && Number.isFinite(progress) && progress >= 0) {
        onProgress(Math.min(99, Math.max(95, Math.round(95 + Math.min(1, progress) * 4))));
      }
    });

    await ffmpeg.writeFile(videoName, mp4VideoBlob);
    await ffmpeg.writeFile(audioName, wavAudioBlob);

    const args = [
      "-i",
      videoName,
      "-i",
      audioName,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-ar",
      "44100",
      "-ac",
      "2",
      "-shortest",
      "-movflags",
      "+faststart",
      outName,
    ];

    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) return null;

    const data = await ffmpeg.readFile(outName);
    if (!data || data.byteLength === 0) return null;

    onProgress?.(99);
    return {
      blob: new Blob([data.slice().buffer], { type: "video/mp4" }),
      mimeType: "video/mp4",
      extension: "mp4",
    };
  } catch (err) {
    console.warn("MP4 video + WAV audio mux failed:", err);
    return null;
  } finally {
    unsub?.();
    if (ffmpeg) {
      for (const f of [videoName, audioName, outName]) {
        try {
          await ffmpeg.deleteFile(f);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }
}

/**
 * Probes the true original video frame rate directly from the container metadata via FFmpeg.
 */
export async function probeVideoFpsWithFFmpeg(
  source: Blob,
  inputExtension = "mp4"
): Promise<number | null> {
  if (!source || source.size === 0 || source.size > 200 * 1024 * 1024) {
    return null;
  }

  let ffmpeg: BrowserFFmpegClient | null = null;
  let unsubLog: (() => void) | null = null;
  const stamp = Date.now();
  const safeExt = inputExtension.replace(/[^a-zA-Z0-9]/g, "") || "mp4";
  const probeName = `probe_${stamp}.${safeExt}`;

  try {
    ffmpeg = await getFFmpegClient();
    let detected: number | null = null;
    unsubLog = ffmpeg.onLog((line) => {
      if (detected !== null || !line.includes("Video:")) return;
      const fpsMatch = line.match(/(\d+(?:\.\d+)?)\s*fps\b/i);
      const tbrMatch = line.match(/(\d+(?:\.\d+)?)\s*tbr\b/i);
      const parsed = Number(fpsMatch?.[1] ?? tbrMatch?.[1]);
      if (Number.isFinite(parsed) && parsed >= 10 && parsed <= 120) {
        detected = Math.round(parsed * 1000) / 1000;
      }
    });

    await ffmpeg.writeFile(probeName, source);
    await ffmpeg.exec(["-i", probeName]);
    return detected;
  } catch {
    return null;
  } finally {
    unsubLog?.();
    if (ffmpeg) {
      try {
        await ffmpeg.deleteFile(probeName);
      } catch {
        // Ignore cleanup failure
      }
    }
  }
}
