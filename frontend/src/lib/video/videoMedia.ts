import fixWebmDuration from "fix-webm-duration";
import { convertBlobToMp4WithFFmpeg } from "./ffmpegTranscode";
import {
  ExportFpsOption,
  resolveExportFpsExact,
  seekVideoFrameExact,
  renderSingleVideoOfflineAudioWav,
  exportCanvasDeterministicWithWebCodecs,
} from "./webcodecsExporter";

export const VIDEO_FILE_ACCEPT = "video/*,.mp4,.webm,.mov,.mkv,.m4v,.avi";
export const MIN_VIDEO_CLIP_GAP = 0.5;

/**
 * Safely plays an HTMLVideoElement while tracking the pending play() promise
 * to prevent AbortError rejections when pause() is called quickly.
 */
export async function safePlayVideo(
  video: HTMLVideoElement,
  playPromiseRef: React.MutableRefObject<Promise<void> | null>
): Promise<boolean> {
  const pending = video.play().catch((err: unknown) => {
    if (err instanceof DOMException && err.name === "AbortError") {
      return;
    }
    throw err;
  });
  playPromiseRef.current = pending;
  await pending;
  playPromiseRef.current = null;
  return !video.paused;
}

/**
 * Waits for any in-flight play() promise before pausing the video element.
 */
export async function safePauseVideo(
  video: HTMLVideoElement,
  playPromiseRef: React.MutableRefObject<Promise<void> | null>
): Promise<void> {
  if (playPromiseRef.current) {
    try {
      await playPromiseRef.current;
    } catch {
      // Ignore abort or autoplay rejections before pausing
    }
    playPromiseRef.current = null;
  }
  if (!video.paused) {
    video.pause();
  }
}

/**
 * Resolves finite video duration even for browser/OBS WebM screen recordings
 * whose metadata initially reports Infinity duration.
 */
export async function resolveVideoDuration(
  video: HTMLVideoElement,
  fallbackSeconds = 60
): Promise<number> {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return Math.round(Math.max(MIN_VIDEO_CLIP_GAP, video.duration) * 10) / 10;
  }

  if (video.duration === Infinity) {
    const computed = await new Promise<number>((resolve) => {
      let settled = false;
      const cleanup = () => {
        clearTimeout(timer);
        video.removeEventListener("timeupdate", onSeekOrDuration);
        video.removeEventListener("durationchange", onSeekOrDuration);
      };
      const finish = (val: number) => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          video.currentTime = 0;
        } catch {
          // Ignore seek reset errors
        }
        resolve(val);
      };
      const onSeekOrDuration = () => {
        if (Number.isFinite(video.duration) && video.duration > 0) {
          finish(video.duration);
        }
      };
      const timer = setTimeout(() => {
        const d = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : fallbackSeconds;
        finish(d);
      }, 1200);

      video.addEventListener("timeupdate", onSeekOrDuration);
      video.addEventListener("durationchange", onSeekOrDuration);
      try {
        video.currentTime = 1e101;
      } catch {
        finish(fallbackSeconds);
      }
    });
    return Math.round(Math.max(MIN_VIDEO_CLIP_GAP, computed) * 10) / 10;
  }

  return fallbackSeconds;
}

/**
 * Seeks a video cleanly to targetTime and waits for a decoded frame.
 */
export async function seekVideoSafely(
  video: HTMLVideoElement,
  targetTime: number,
  timeoutMs = 6000
): Promise<void> {
  const clamped = Math.max(0, targetTime);
  if (Math.abs(video.currentTime - clamped) > 0.04 || video.readyState < 2) {
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.removeEventListener("seeked", onSeeked);
        video.removeEventListener("loadeddata", onSeeked);
        resolve();
      };
      const onSeeked = () => {
        if (!video.seeking && video.readyState >= 2) {
          finish();
        }
      };
      const timer = setTimeout(finish, timeoutMs);
      video.addEventListener("seeked", onSeeked);
      video.addEventListener("loadeddata", onSeeked);
      video.currentTime = clamped;
    });
  }
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

function pickMimeCandidate(hasAudio: boolean): { mimeType: string; extension: string } {
  if (typeof MediaRecorder === "undefined") {
    return { mimeType: "", extension: "webm" };
  }
  // Record high-quality WebM (VP9/VP8) first so FFmpeg always transcodes cleanly into standard faststart H.264/AAC MP4
  const candidates: Array<{ mime: string; ext: string }> = hasAudio
    ? [
        { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
        { mime: "video/webm;codecs=vp8,opus", ext: "webm" },
        { mime: "video/webm", ext: "webm" },
        { mime: "video/mp4", ext: "mp4" },
      ]
    : [
        { mime: "video/webm;codecs=vp9", ext: "webm" },
        { mime: "video/webm;codecs=vp8", ext: "webm" },
        { mime: "video/webm", ext: "webm" },
        { mime: "video/mp4", ext: "mp4" },
      ];
  const chosen = candidates.find((c) => MediaRecorder.isTypeSupported(c.mime));
  return chosen ? { mimeType: chosen.mime, extension: chosen.ext } : { mimeType: "", extension: "webm" };
}

export interface ExportVideoOptions {
  video: HTMLVideoElement;
  playPromiseRef: React.MutableRefObject<Promise<void> | null>;
  duration: number;
  trimStart?: number;
  trimEnd?: number;
  playbackSpeed?: number;
  targetFps?: ExportFpsOption;
  muteAudio: boolean;
  videoBitsPerSecond?: number;
  /** Optional pre-rendered stage canvas (e.g. resizer or watermark remover). */
  sourceCanvas?: HTMLCanvasElement | null;
  /** Draws the current video frame onto sourceCanvas (used when sourceCanvas is supplied). */
  drawFrame?: () => void;
  onProgress?: (percent: number, currentTime: number) => void;
  isCancelled: () => boolean;
}

export interface ExportVideoResult {
  blob: Blob;
  mimeType: string;
  extension: string;
}

type AttemptMode = "canvas-with-audio" | "canvas-video-only" | "direct-stream";

type CaptureVideoElement = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
};

/**
 * Records a trimmed/processed browser video clip with automatic fallbacks
 * across canvas+audio, canvas video-only, and direct video.captureStream().
 */
export async function exportProcessedVideo(
  options: ExportVideoOptions
): Promise<ExportVideoResult | null> {
  const {
    video,
    playPromiseRef,
    duration,
    trimStart = 0,
    trimEnd = duration,
    playbackSpeed = 1.0,
    targetFps = "original",
    muteAudio,
    videoBitsPerSecond = 4_500_000,
    sourceCanvas,
    drawFrame,
    onProgress,
    isCancelled,
  } = options;

  const safeDur = Math.max(MIN_VIDEO_CLIP_GAP, duration || 10);
  const safeTrimStart = Math.max(0, Math.min(trimStart, Math.max(0, safeDur - MIN_VIDEO_CLIP_GAP)));
  const safeTrimEnd = Math.max(safeTrimStart + MIN_VIDEO_CLIP_GAP, Math.min(trimEnd || safeDur, safeDur));
  const totalTrimDuration = Math.max(MIN_VIDEO_CLIP_GAP, safeTrimEnd - safeTrimStart);
  const speed = Math.max(0.25, Math.min(4.0, playbackSpeed || 1.0));
  const resolvedFps = await resolveExportFpsExact(targetFps, video);

  // Primary deterministic path: WebCodecs H.264 frame-by-frame + OfflineAudioContext + FFmpeg +faststart
  // Guarantees zero dropped frames and exact constant FPS regardless of CPU/Canvas render cost.
  if (!isCancelled()) {
    let wcHiddenCanvas: HTMLCanvasElement | null = null;
    try {
      await safePauseVideo(video, playPromiseRef);
      const rawW = video.videoWidth || 1280;
      const rawH = video.videoHeight || 720;
      const maxEdge = 1920;
      const downscale = Math.max(rawW, rawH) > maxEdge ? maxEdge / Math.max(rawW, rawH) : 1;
      const vw = Math.max(2, Math.floor((rawW * downscale) / 2) * 2);
      const vh = Math.max(2, Math.floor((rawH * downscale) / 2) * 2);

      let activeCanvas: HTMLCanvasElement;
      let offCtx: CanvasRenderingContext2D | null = null;
      if (sourceCanvas && drawFrame) {
        activeCanvas = sourceCanvas;
      } else {
        wcHiddenCanvas = document.createElement("canvas");
        wcHiddenCanvas.width = vw;
        wcHiddenCanvas.height = vh;
        offCtx = wcHiddenCanvas.getContext("2d");
        activeCanvas = wcHiddenCanvas;
      }

      const wavAudioBlob = await renderSingleVideoOfflineAudioWav({
        srcUrl: video.currentSrc || video.src,
        trimStart: safeTrimStart,
        trimEnd: safeTrimEnd,
        playbackSpeed: speed,
        muteAudio,
      });

      if (!isCancelled()) {
        const outputDurationSec = Math.max(0.1, totalTrimDuration / speed);
        const wcResult = await exportCanvasDeterministicWithWebCodecs({
          canvas: activeCanvas,
          outputDurationSec,
          fps: resolvedFps,
          bitrate: videoBitsPerSecond,
          wavAudioBlob,
          renderFrameAtOutputTime: async (outputT) => {
            const srcT = Math.min(safeTrimEnd - 0.002, safeTrimStart + outputT * speed);
            await seekVideoFrameExact(video, srcT);
            if (sourceCanvas && drawFrame) {
              drawFrame();
            } else if (offCtx && video.readyState >= 2) {
              offCtx.drawImage(video, 0, 0, vw, vh);
            }
          },
          onProgress: (pct, outT) => {
            const srcT = Math.min(safeTrimEnd, safeTrimStart + outT * speed);
            onProgress?.(pct, srcT);
          },
          isCancelled,
        });

        if (wcResult && !isCancelled()) {
          return wcResult;
        }
      }
    } catch (err) {
      console.warn("WebCodecs export path failed, falling back to MediaRecorder:", err);
    } finally {
      if (wcHiddenCanvas && wcHiddenCanvas.parentNode) {
        wcHiddenCanvas.parentNode.removeChild(wcHiddenCanvas);
      }
    }
  }

  if (isCancelled()) return null;

  const runAttempt = async (mode: AttemptMode): Promise<ExportVideoResult | null> => {
    if (isCancelled()) return null;

    await safePauseVideo(video, playPromiseRef);
    await seekVideoSafely(video, safeTrimStart);
    if (isCancelled()) return null;

    const capVideo = video as CaptureVideoElement;
    const rawW = video.videoWidth || 1280;
    const rawH = video.videoHeight || 720;
    const maxEdge = 1920;
    const downscale = Math.max(rawW, rawH) > maxEdge ? maxEdge / Math.max(rawW, rawH) : 1;
    const vw = Math.max(2, Math.floor((rawW * downscale) / 2) * 2);
    const vh = Math.max(2, Math.floor((rawH * downscale) / 2) * 2);

    let hiddenCanvas: HTMLCanvasElement | null = null;
    let offCtx: CanvasRenderingContext2D | null = null;
    let canvasVideoTrack: (MediaStreamTrack & { requestFrame?: () => void }) | null = null;
    const streamsToCleanup: MediaStream[] = [];

    try {
      video.playbackRate = playbackSpeed;
      video.muted = muteAudio;

      try {
        await safePlayVideo(video, playPromiseRef);
      } catch {
        video.muted = true;
        await safePlayVideo(video, playPromiseRef);
      }

      if (isCancelled()) {
        await safePauseVideo(video, playPromiseRef);
        return null;
      }

      let streamToRecord: MediaStream;
      let hasAudio = false;

      if (mode === "direct-stream") {
        const directStream =
          typeof capVideo.captureStream === "function"
            ? capVideo.captureStream()
            : typeof capVideo.mozCaptureStream === "function"
              ? capVideo.mozCaptureStream()
              : null;
        if (!directStream || directStream.getVideoTracks().length === 0) {
          await safePauseVideo(video, playPromiseRef);
          return null;
        }
        streamsToCleanup.push(directStream);
        const videoTracks = directStream.getVideoTracks();
        const audioTracks = !muteAudio && !video.muted ? directStream.getAudioTracks() : [];
        hasAudio = audioTracks.length > 0;
        streamToRecord = new MediaStream([...videoTracks, ...audioTracks]);
      } else {
        let activeCanvas: HTMLCanvasElement;
        if (sourceCanvas && drawFrame) {
          activeCanvas = sourceCanvas;
          drawFrame();
        } else {
          hiddenCanvas = document.createElement("canvas");
          hiddenCanvas.width = vw;
          hiddenCanvas.height = vh;
          hiddenCanvas.style.position = "fixed";
          hiddenCanvas.style.left = "-9999px";
          hiddenCanvas.style.top = "0";
          hiddenCanvas.style.width = "2px";
          hiddenCanvas.style.height = "2px";
          hiddenCanvas.style.opacity = "0.01";
          hiddenCanvas.style.pointerEvents = "none";
          document.body.appendChild(hiddenCanvas);
          offCtx = hiddenCanvas.getContext("2d");
          if (offCtx && video.readyState >= 2) {
            offCtx.drawImage(video, 0, 0, vw, vh);
          }
          activeCanvas = hiddenCanvas;
        }

        const canvasStream = activeCanvas.captureStream(resolvedFps);
        streamsToCleanup.push(canvasStream);
        canvasVideoTrack =
          (canvasStream.getVideoTracks()[0] as MediaStreamTrack & {
            requestFrame?: () => void;
          }) ?? null;

        let audioTracks: MediaStreamTrack[] = [];
        if (mode === "canvas-with-audio" && !muteAudio && !video.muted) {
          try {
            const vStream =
              typeof capVideo.captureStream === "function"
                ? capVideo.captureStream()
                : typeof capVideo.mozCaptureStream === "function"
                  ? capVideo.mozCaptureStream()
                  : null;
            if (vStream) {
              streamsToCleanup.push(vStream);
              audioTracks = vStream
                .getAudioTracks()
                .filter((track) => track.readyState === "live");
            }
          } catch (err) {
            console.warn("Audio track capture skipped:", err);
          }
        }

        hasAudio = audioTracks.length > 0;
        streamToRecord = new MediaStream([...canvasStream.getVideoTracks(), ...audioTracks]);
      }

      const picked = pickMimeCandidate(hasAudio);
      let mimeType = picked.mimeType;
      let extension = picked.extension;

      let recorder: MediaRecorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(streamToRecord, { mimeType, videoBitsPerSecond })
          : new MediaRecorder(streamToRecord);
      } catch {
        recorder = new MediaRecorder(streamToRecord);
        mimeType = recorder.mimeType || "video/webm";
        extension = mimeType.includes("mp4") ? "mp4" : "webm";
      }

      const recordedChunks: Blob[] = [];
      let recorderFailed = false;
      let rafId = 0;
      let backupTimer: ReturnType<typeof setInterval> | null = null;
      let isStopping = false;
      let onVideoEnded: (() => void) | null = null;

      const rawResult = await new Promise<ExportVideoResult | null>((resolve) => {
        const stopRecording = () => {
          if (isStopping) return;
          isStopping = true;
          if (rafId) cancelAnimationFrame(rafId);
          if (backupTimer) clearInterval(backupTimer);
          if (onVideoEnded) video.removeEventListener("ended", onVideoEnded);
          try {
            if (recorder.state === "recording") {
              recorder.stop();
            } else if (recorder.state === "inactive") {
              resolve(null);
            }
          } catch {
            resolve(null);
          }
        };

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            recordedChunks.push(event.data);
          }
        };

        recorder.onerror = (ev) => {
          console.warn(`MediaRecorder error (${mode}):`, ev);
          recorderFailed = true;
          stopRecording();
        };

        recorder.onstop = async () => {
          if (rafId) cancelAnimationFrame(rafId);
          if (backupTimer) clearInterval(backupTimer);
          if (onVideoEnded) video.removeEventListener("ended", onVideoEnded);
          await safePauseVideo(video, playPromiseRef);

          if (isCancelled() || recorderFailed || recordedChunks.length === 0) {
            resolve(null);
            return;
          }

          const effectiveMime = recorder.mimeType || mimeType || "video/webm";
          const rawBlob = new Blob(recordedChunks, { type: effectiveMime });
          if (rawBlob.size === 0) {
            resolve(null);
            return;
          }
          const finalExt = effectiveMime.includes("mp4") ? "mp4" : extension;
          resolve({ blob: rawBlob, mimeType: effectiveMime, extension: finalExt });
        };

        const pumpFrame = () => {
          if (sourceCanvas && drawFrame) {
            drawFrame();
          } else if (offCtx && video.readyState >= 2) {
            offCtx.drawImage(video, 0, 0, vw, vh);
          }
          if (typeof canvasVideoTrack?.requestFrame === "function") {
            try {
              canvasVideoTrack.requestFrame();
            } catch {
              // Ignore if browser disallows manual requestFrame on fixed-fps stream
            }
          }
        };

        pumpFrame();
        recorder.start(150);

        const startWallTime = performance.now();
        let hasEnteredClip =
          Math.abs(video.currentTime - safeTrimStart) <=
          Math.max(1.0, Math.min(3.0, totalTrimDuration * 0.25));

        onVideoEnded = () => {
          if (hasEnteredClip) {
            stopRecording();
          }
        };
        video.addEventListener("ended", onVideoEnded);

        const evaluateProgress = (allowFramePump: boolean) => {
          if (isStopping) return false;
          if (isCancelled()) {
            stopRecording();
            return false;
          }

          if (allowFramePump) {
            pumpFrame();
          }

          const wallElapsed = performance.now() - startWallTime;
          if (!hasEnteredClip && !video.seeking) {
            const startTolerance = Math.max(1.0, Math.min(3.0, totalTrimDuration * 0.25));
            if (Math.abs(video.currentTime - safeTrimStart) <= startTolerance) {
              hasEnteredClip = true;
            } else if (
              video.currentTime > safeTrimStart + startTolerance &&
              wallElapsed < 3000
            ) {
              // If playback began well past safeTrimStart (e.g. a slow keyframe seek), snap back before arming stop
              video.currentTime = safeTrimStart;
            }
          }

          // Keep playback moving if browser momentarily paused after seek/tab switch
          if (video.paused && !video.ended && !video.seeking) {
            void video.play().catch(() => {});
          }

          const elapsed = Math.max(0, video.currentTime - safeTrimStart);
          // Reserve 90..99% for FFmpeg H.264/AAC +faststart MP4 muxing so progress never stalls
          const pct = Math.min(90, Math.max(2, Math.round((elapsed / totalTrimDuration) * 88)));
          onProgress?.(pct, video.currentTime);

          if (
            hasEnteredClip &&
            !video.seeking &&
            wallElapsed >= 250 &&
            (video.ended || video.currentTime >= safeTrimEnd - 0.03)
          ) {
            stopRecording();
            return false;
          }
          return true;
        };

        const checkAndPump = () => {
          if (evaluateProgress(true)) {
            rafId = requestAnimationFrame(checkAndPump);
          }
        };

        backupTimer = setInterval(() => {
          evaluateProgress(true);
        }, 80);

        rafId = requestAnimationFrame(checkAndPump);
      });

      return rawResult;
    } finally {
      for (const stream of streamsToCleanup) {
        for (const track of stream.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors
          }
        }
      }
      if (hiddenCanvas && hiddenCanvas.parentNode) {
        hiddenCanvas.parentNode.removeChild(hiddenCanvas);
      }
    }
  };

  // Skip direct-stream fallback if caller requires custom canvas rendering (crop/blur/watermark)
  // unless canvas attempts fail completely
  const modes: AttemptMode[] = muteAudio
    ? ["canvas-video-only", "direct-stream"]
    : ["canvas-with-audio", "canvas-video-only", "direct-stream"];

  let captured: ExportVideoResult | null = null;
  for (const mode of modes) {
    if (isCancelled()) break;
    captured = await runAttempt(mode);
    if (captured) break;
  }

  if (!captured || isCancelled()) {
    return null;
  }

  let finalBlob = captured.blob;
  let finalMime = captured.mimeType;
  let finalExt = captured.extension;
  const actualClipMs = Math.round((totalTrimDuration / Math.max(0.25, playbackSpeed)) * 1000);
  if (captured.mimeType.includes("webm")) {
    try {
      finalBlob = await Promise.race([
        fixWebmDuration(captured.blob, actualClipMs),
        new Promise<Blob>((res) => setTimeout(() => res(captured!.blob), 4000)),
      ]);
    } catch (e) {
      console.warn("Could not patch WebM duration:", e);
    }
  }

  // Always finalize MediaRecorder output (both WebM and fragmented Chrome fMP4) to true H.264/AAC +faststart MP4
  if (!isCancelled()) {
    onProgress?.(91, safeTrimEnd);
    const mp4Converted = await convertBlobToMp4WithFFmpeg(
      finalBlob,
      captured.extension,
      (pct) => onProgress?.(pct, safeTrimEnd),
      targetFps === "original" || targetFps === "auto" ? "original" : resolvedFps
    );
    if (mp4Converted && !isCancelled()) {
      finalBlob = mp4Converted.blob;
      finalMime = mp4Converted.mimeType;
      finalExt = mp4Converted.extension;
    }
  }

  return {
    blob: finalBlob,
    mimeType: finalMime,
    extension: finalExt,
  };
}

/**
 * Triggers browser download for an exported Blob URL without dropping focus.
 */
export function triggerVideoDownload(url: string, fileName: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) document.body.removeChild(a);
  }, 3000);
}
