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
  private progressListeners = new Set<(progress: number) => void>();

  onProgress(fn: (progress: number) => void): () => void {
    this.progressListeners.add(fn);
    return () => {
      this.progressListeners.delete(fn);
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
        const prog = (data as { progress?: number })?.progress;
        if (typeof prog === "number") {
          this.progressListeners.forEach((cb) => cb(prog));
        }
        return;
      }
      if (type === "LOG" || id === undefined) return;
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

  async writeFile(path: string, file: File): Promise<void> {
    const buffer = await file.arrayBuffer();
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

  const unsub = ffmpeg.onProgress((progress) => {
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

/**
 * Fast lossless stream-copy trim via FFmpeg WASM when trimming from 0s at 1.0x speed.
 * Completes in ~1s regardless of video length and outputs a valid MP4/WebM file.
 */
export async function fastCopyTrimWithFFmpeg(
  file: File,
  trimDurationSeconds: number,
  muteAudio: boolean
): Promise<{ blob: Blob; extension: string } | null> {
  // Guard 32-bit WASM MEMFS against large files that exceed ~500MB total allocation
  if (file.size > 250 * 1024 * 1024) {
    return null;
  }

  try {
    const ffmpeg = await getFFmpegClient();
    const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
    const inputExt = extMatch ? extMatch[1].toLowerCase() : "mp4";
    const outExt = inputExt === "webm" ? "webm" : "mp4";
    const stamp = Date.now();
    const inputName = `trim_in_${stamp}.${inputExt}`;
    const outName = `trim_out_${stamp}.${outExt}`;
    const durStr = Math.max(0.5, trimDurationSeconds).toFixed(3);

    try {
      await ffmpeg.writeFile(inputName, file);
      const args = [
        "-ss",
        "0",
        "-i",
        inputName,
        "-t",
        durStr,
        "-map",
        "0:v:0",
        "-map",
        "0:a?",
        ...(muteAudio ? ["-c:v", "copy", "-an"] : ["-c", "copy"]),
        "-avoid_negative_ts",
        "make_zero",
        ...(outExt === "mp4" ? ["-movflags", "+faststart"] : []),
        outName,
      ];

      const exitCode = await ffmpeg.exec(args);
      if (exitCode !== 0) return null;

      const data = await ffmpeg.readFile(outName);
      if (!data || data.byteLength === 0) return null;

      return {
        blob: new Blob([data.slice().buffer], {
          type: outExt === "webm" ? "video/webm" : "video/mp4",
        }),
        extension: outExt,
      };
    } finally {
      for (const f of [inputName, outName]) {
        try {
          await ffmpeg.deleteFile(f);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  } catch (err) {
    console.warn("Fast FFmpeg copy trim unavailable, falling back to browser recorder:", err);
    return null;
  }
}
