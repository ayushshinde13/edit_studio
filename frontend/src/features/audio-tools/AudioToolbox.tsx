"use client";

import * as React from "react";
import {
  Scissors,
  FileAudio,
  Play,
  Pause,
  Download,
  RotateCcw,
  Volume2,
  Sliders,
  CheckCircle2,
  Sparkles,
  RefreshCw,
  Layers,
  Minimize2,
  Gauge,
  Disc,
  Mic2,
  Video,
  Music,
  Plus,
  Trash2,
  ArrowUpDown,
  SlidersHorizontal,
  FolderArchive,
  VolumeX,
  FileText,
  Copy,
  Check,
  Search,
  ChevronDown,
  ChevronUp,
  Loader2,
  FileDown,
  Clock,
  ArrowUp,
  ArrowDown,
  AudioLines,
} from "lucide-react";
import { fetchSongLyrics, extractId3Tags, isGenericAudioFilename, parseLrc, SyncedLyricLine } from "@/lib/audio/lyrics";
import { analytics } from "@/lib/analytics/tracker";
import {
  createRealTimePitchShifter,
  type RealTimePitchShifterHandle,
} from "@/lib/audio/pitchShift";
import {
  separateVocalAndKaraoke,
  renderVocalAndMusicMixOffline,
} from "@/lib/audio/vocalSeparator";
import { downloadLyricsPdf } from "@/lib/audio/lyricsPdf";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Card } from "@/design-system/primitives/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  getAudioContext,
  decodeAudioFromFile,
  audioBufferToWav,
  audioBufferToMp3,
  exportAudioBlob,
  exportAudioBlobAsync,
  triggerBlobDownload,
  sliceAudioBuffer,
  removeAudioSegment,
  applyAudioFades,
  adjustBufferVolume,
  generateSilenceBuffer,
  changeBufferSpeed,
  mergeAudioBuffers,
} from "@/lib/audio/audioContext";
import { formatTime, formatBytes } from "@/lib/utils";
import { zipSync } from "fflate";
import { useSearchParams } from "next/navigation";
import { saveProject, getProject } from "@/lib/storage/indexeddb";

interface AudioToolboxProps {
  toolId: string;
  toolName: string;
}

export default function AudioToolbox({ toolId, toolName }: AudioToolboxProps) {
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");

  const [file, setFile] = React.useState<File | null>(null);
  const [decodedBuffer, setDecodedBuffer] = React.useState<AudioBuffer | null>(null);
  const [isDecoding, setIsDecoding] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [duration, setDuration] = React.useState(120);
  const [currentTime, setCurrentTime] = React.useState(0);

  // Lyrics and Manual Project Notes (PRD Rehearsal Teleprompter & Live Karaoke)
  const [showLyricsPanel, setShowLyricsPanel] = React.useState(true);
  const [lyricsCopied, setLyricsCopied] = React.useState(false);
  const [isFetchingLyrics, setIsFetchingLyrics] = React.useState(false);
  const [lyricsSearchInput, setLyricsSearchInput] = React.useState("");
  const [syncedLyrics, setSyncedLyrics] = React.useState<SyncedLyricLine[]>([]);
  const [lyricsTrackInfo, setLyricsTrackInfo] = React.useState<{ title: string; artist: string } | null>(null);
  const [songNotes, setSongNotes] = React.useState<string>("");
  const [lyricsMode, setLyricsMode] = React.useState<"karaoke" | "edit">("karaoke");
  const [lyricsNotFoundNotice, setLyricsNotFoundNotice] = React.useState(false);
  const [isExportingPdf, setIsExportingPdf] = React.useState(false);
  const [lyricsScript, setLyricsScript] = React.useState<"hinglish" | "hindi">("hinglish");
  const [lyricsData, setLyricsData] = React.useState<{
    hasHindiOption: boolean;
    hinglish?: { plain: string; synced: string; lines: SyncedLyricLine[] };
    hindi?: { plain: string; synced: string; lines: SyncedLyricLine[] };
  } | null>(null);

  const handleSwitchScript = React.useCallback((script: "hinglish" | "hindi") => {
    setLyricsScript(script);
    if (!lyricsData) return;
    if (script === "hindi" && lyricsData.hindi) {
      setSongNotes(lyricsData.hindi.plain);
      setSyncedLyrics(lyricsData.hindi.lines);
    } else if (script === "hinglish" && lyricsData.hinglish) {
      setSongNotes(lyricsData.hinglish.plain);
      setSyncedLyrics(lyricsData.hinglish.lines);
    }
  }, [lyricsData]);

  const handleLyricsSearch = React.useCallback(async (queryOverride?: string, sourceFile?: File) => {
    const q = (queryOverride !== undefined ? queryOverride : lyricsSearchInput) || (file ? file.name : "");
    if (!q || !q.trim()) return;
    setIsFetchingLyrics(true);
    setLyricsNotFoundNotice(false);
    try {
      const strippedFileBase = file ? file.name.replace(/\.[^/.]+$/, "") : "";
      const targetFile =
        sourceFile ??
        (file && (q.trim() === file.name || q.trim() === strippedFileBase) ? file : undefined);

      const id3Meta = targetFile ? await extractId3Tags(targetFile) : undefined;
      if (id3Meta?.title) {
        setLyricsSearchInput(
          id3Meta.artist ? `${id3Meta.title} - ${id3Meta.artist}` : id3Meta.title
        );
      }

      if (!id3Meta?.title && !id3Meta?.embeddedLyrics && isGenericAudioFilename(q)) {
        setSyncedLyrics([]);
        setLyricsTrackInfo(null);
        setLyricsData(null);
        setLyricsNotFoundNotice(true);
        return;
      }

      const result = await fetchSongLyrics(q, id3Meta);
      if (result && (result.plainLyrics.trim() || result.lines.length > 0)) {
        setSongNotes(result.plainLyrics);
        setSyncedLyrics(result.lines);
        setLyricsTrackInfo({ title: result.trackName, artist: result.artistName });
        setLyricsScript("hinglish");
        setLyricsData({
          hasHindiOption: result.hasHindiOption,
          hinglish: result.hinglishPlainLyrics ? {
            plain: result.hinglishPlainLyrics,
            synced: result.hinglishSyncedLyrics || "",
            lines: result.hinglishLines || [],
          } : undefined,
          hindi: result.hindiPlainLyrics ? {
            plain: result.hindiPlainLyrics,
            synced: result.hindiSyncedLyrics || "",
            lines: result.hindiLines || [],
          } : undefined,
        });
        setShowLyricsPanel(true);
        setLyricsNotFoundNotice(false);
      } else {
        setSyncedLyrics([]);
        setLyricsTrackInfo(null);
        setLyricsData(null);
        setLyricsNotFoundNotice(true);
      }
    } catch (e) {
      console.warn("Lyrics search notice:", e);
      setSyncedLyrics([]);
      setLyricsTrackInfo(null);
      setLyricsData(null);
      setLyricsNotFoundNotice(true);
    } finally {
      setIsFetchingLyrics(false);
    }
  }, [file, lyricsSearchInput]);

  const handleLyricsSearchRef = React.useRef<(q?: string, f?: File) => Promise<void>>(handleLyricsSearch);
  handleLyricsSearchRef.current = handleLyricsSearch;
  const restoredKeyRef = React.useRef<string | null>(null);
  const fileRef = React.useRef<File | null>(null);
  fileRef.current = file;

  // Restore Project from IndexedDB if queryProjectId is present or on page refresh
  React.useEffect(() => {
    let targetProjectId = queryProjectId;
    if (!targetProjectId && typeof window !== "undefined") {
      const perToolProjId = sessionStorage.getItem(`edito_tool_proj_${toolId}`);
      const activeProjId = sessionStorage.getItem("edito_active_project_id");
      const activeToolId = sessionStorage.getItem("edito_active_tool_id");
      if (perToolProjId) {
        targetProjectId = perToolProjId;
      } else if (activeProjId && activeToolId === toolId) {
        targetProjectId = activeProjId;
      }
    }
    if (!targetProjectId) return;

    let isMounted = true;
    getProject(targetProjectId).then(async (saved) => {
      if (!saved || !saved.audioBlob || !isMounted) return;
      if (saved.state?.toolId && saved.state.toolId !== toolId) return;
      try {
        const reconstructedFile = new File([saved.audioBlob], saved.audioFileName || `${saved.title}.mp3`, {
          type: saved.audioFileType || "audio/mpeg",
        });
        setFile(reconstructedFile);
        const buf = await decodeAudioFromFile(reconstructedFile);
        if (!isMounted) return;
        setDecodedBuffer(buf);
        setDuration(buf.duration);
        setSplitPoint(Math.round((buf.duration / 2) * 10) / 10);
        if (saved.state?.trimStart !== undefined) setTrimStart(saved.state.trimStart);
        if (saved.state?.trimEnd !== undefined) setTrimEnd(saved.state.trimEnd);
        else setTrimEnd(buf.duration);
        if (saved.state?.notes && !saved.state.notes.includes("Lost in the rhythm")) {
          setSongNotes(saved.state.notes);
        } else {
          setSongNotes("");
        }
        setLyricsSearchInput(reconstructedFile.name.replace(/\.[^/.]+$/, ""));
        if (!saved.state?.notes || saved.state.notes.includes("Lost in the rhythm")) {
          handleLyricsSearchRef.current(reconstructedFile.name, reconstructedFile);
        }
        if (toolId === "vocal-remover") {
          void startVocalSeparationRef.current(buf);
        }
      } catch (e) {
        console.error("AudioToolbox failed to restore project:", e);
      }
    });
    return () => {
      isMounted = false;
    };
  }, [queryProjectId, toolId]);

  const activeSourceRef = React.useRef<AudioBufferSourceNode | null>(null);
  const vocalGainRef = React.useRef<GainNode | null>(null);
  const musicGainRef = React.useRef<GainNode | null>(null);
  const cutterGainRef = React.useRef<GainNode | null>(null);
  const cutterWaveRef = React.useRef<HTMLDivElement | null>(null);
  const playbackStartTimeRef = React.useRef<number>(0);
  const playbackStartOffsetRef = React.useRef<number>(0);

  // 1. Cutter params
  const [trimStart, setTrimStart] = React.useState(0);
  const [trimEnd, setTrimEnd] = React.useState(90);
  const [cutterMode, setCutterMode] = React.useState<"keep" | "remove">("keep");
  const [fadeIn, setFadeIn] = React.useState(false);
  const [fadeOut, setFadeOut] = React.useState(false);
  const [fadeInDuration, setFadeInDuration] = React.useState(2);
  const [fadeOutDuration, setFadeOutDuration] = React.useState(2);
  const [cutterVolume, setCutterVolume] = React.useState(100);
  const [cutterMuted, setCutterMuted] = React.useState(false);
  const [cutterExportProgress, setCutterExportProgress] = React.useState(0);
  const [cutterDragTarget, setCutterDragTarget] = React.useState<"start" | "end" | "playhead" | "range" | null>(null);
  const [cutterActiveHandle, setCutterActiveHandle] = React.useState<"start" | "end">("start");
  const cutterDragTargetRef = React.useRef<"start" | "end" | "playhead" | "range" | null>(null);
  const cutterRangeDragRef = React.useRef<{ startClientX: number; origStart: number; origEnd: number } | null>(null);
  const cutterTrimStateRef = React.useRef({
    duration: 0,
    trimStart: 0,
    trimEnd: 90,
    currentTime: 0,
    isPlaying: false,
    playAudio: (_sec?: number) => { },
  });

  // 2. Converter params
  const [format, setFormat] = React.useState("mp3");
  const [bitrate, setBitrate] = React.useState("192");

  // 3. Speed params
  const [speedVal, setSpeedVal] = React.useState(1.0);
  const [preservePitch, setPreservePitch] = React.useState(true);

  // 4. Volume params
  const [gainDb, setGainDb] = React.useState(3);
  const [normalize, setNormalize] = React.useState(true);

  // 5. Blank generator params
  const [silenceDuration, setSilenceDuration] = React.useState(10);

  // 6. Vocal Remover params
  const [vocalVolume, setVocalVolume] = React.useState(0); // 0 = Karaoke (vocals removed)
  const [musicVolume, setMusicVolume] = React.useState(100);
  const [vocalMuted, setVocalMuted] = React.useState(true);
  const [musicMuted, setMusicMuted] = React.useState(false);
  const [pitchSemitones, setPitchSemitones] = React.useState(0);
  const [isSeparating, setIsSeparating] = React.useState(false);
  const [isSeparated, setIsSeparated] = React.useState(false);
  const [separationProgress, setSeparationProgress] = React.useState(0);
  const [separationStage, setSeparationStage] = React.useState("");
  const [separationError, setSeparationError] = React.useState<string | null>(null);
  const [separationEngineLabel, setSeparationEngineLabel] = React.useState<string | null>(null);
  const [vocalAiQuality, setVocalAiQuality] = React.useState<"fast" | "studio">("fast");
  const vocalAiQualityRef = React.useRef<"fast" | "studio">("fast");
  vocalAiQualityRef.current = vocalAiQuality;
  const separatedVocalsRef = React.useRef<AudioBuffer | null>(null);
  const separatedInstRef = React.useRef<AudioBuffer | null>(null);
  const vocalSeparatedForRef = React.useRef<AudioBuffer | null>(null);
  const separationAbortRef = React.useRef<AbortController | null>(null);
  const vocalSourcesRef = React.useRef<AudioBufferSourceNode[]>([]);
  const vocalScrubRef = React.useRef<HTMLDivElement | null>(null);
  const vocalScrubbingRef = React.useRef(false);
  const startVocalSeparationRef = React.useRef<(buf?: AudioBuffer) => Promise<void>>(async () => { });
  const playAudioRef = React.useRef<(offset?: number) => Promise<void>>(async () => { });
  const isPlayingRef = React.useRef(isPlaying);
  const currentTimeRef = React.useRef(currentTime);
  const vocalMutedRef = React.useRef(vocalMuted);
  const vocalVolumeRef = React.useRef(vocalVolume);
  const musicMutedRef = React.useRef(musicMuted);
  const musicVolumeRef = React.useRef(musicVolume);

  React.useEffect(() => {
    isPlayingRef.current = isPlaying;
    currentTimeRef.current = currentTime;
    vocalMutedRef.current = vocalMuted;
    vocalVolumeRef.current = vocalVolume;
    musicMutedRef.current = musicMuted;
    musicVolumeRef.current = musicVolume;
  }, [isPlaying, currentTime, vocalMuted, vocalVolume, musicMuted, musicVolume]);

  // 7. Video to Audio params
  const [videoChannels, setVideoChannels] = React.useState<"stereo" | "mono">("stereo");
  const [videoVolumeBoost, setVideoVolumeBoost] = React.useState(0);

  // 8. Merger params
  const [mergeFiles, setMergeFiles] = React.useState<File[]>([]);
  const [crossfadeSecs, setCrossfadeSecs] = React.useState(2);
  const [trackDurations, setTrackDurations] = React.useState<Record<number, number>>({});
  const [isMerging, setIsMerging] = React.useState(false);
  const [mergeProgress, setMergeProgress] = React.useState(0);
  const [mergeStage, setMergeStage] = React.useState("");
  const [mergeElapsedTime, setMergeElapsedTime] = React.useState(0);
  const [isMerged, setIsMerged] = React.useState(false);
  const [mergedDuration, setMergedDuration] = React.useState(0);
  const mergerScrubbingRef = React.useRef(false);
  const playTokenRef = React.useRef(0);
  const pitchShifterRef = React.useRef<RealTimePitchShifterHandle | null>(null);
  const pitchSemitonesRef = React.useRef(pitchSemitones);
  pitchSemitonesRef.current = pitchSemitones;

  // 9. Compress params
  const [compressionRatio, setCompressionRatio] = React.useState(60);
  const [compressBitrate, setCompressBitrate] = React.useState("128");

  // 10. Split params (PRD A5)
  const [splitMode, setSplitMode] = React.useState<"point" | "equal" | "silence">("point");
  const [splitPoint, setSplitPoint] = React.useState(60);
  const [splitActiveClip, setSplitActiveClip] = React.useState<0 | 1 | null>(null);
  const [equalParts, setEqualParts] = React.useState(4);
  const [silenceThresholdDb, setSilenceThresholdDb] = React.useState(-42);
  const [silenceMinSeconds, setSilenceMinSeconds] = React.useState(0.5);

  // 11. Mix params (PRD A7)
  const [mixTracks, setMixTracks] = React.useState<
    { id: string; name: string; file?: File; volume: number; offset: number; muted: boolean; solo: boolean }[]
  >([
    { id: "trk_1", name: "Primary Audio Track", volume: 85, offset: 0, muted: false, solo: false },
    { id: "trk_2", name: "Overlay / Background Sound", volume: 50, offset: 2.5, muted: false, solo: false },
  ]);

  // Export state
  const [isExporting, setIsExporting] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(0);

  const stopAudio = React.useCallback(() => {
    playTokenRef.current += 1;
    for (const vSrc of vocalSourcesRef.current) {
      try {
        vSrc.onended = null;
        vSrc.stop();
        vSrc.disconnect();
      } catch { }
    }
    vocalSourcesRef.current = [];
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.onended = null;
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch { }
      activeSourceRef.current = null;
    }
    if (pitchShifterRef.current) {
      pitchShifterRef.current.dispose();
      pitchShifterRef.current = null;
    }
    setIsPlaying(false);
    setSplitActiveClip(null);
  }, []);

  const playAudio = React.useCallback(async (offset = 0, splitClip: 0 | 1 | null = null) => {
    if (!decodedBuffer) {
      return;
    }
    stopAudio();
    setSplitActiveClip(splitClip);
    const myToken = ++playTokenRef.current;

    try {
      const ctx = getAudioContext();
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      if (myToken !== playTokenRef.current) {
        return;
      }

      const safeOffset = Math.max(0, Math.min(offset, decodedBuffer.duration - 0.05));

      if (toolId === "vocal-remover") {
        const vVol = vocalMutedRef.current || vocalVolumeRef.current === 0 ? 0 : vocalVolumeRef.current / 100;
        const mVol = musicMutedRef.current || musicVolumeRef.current === 0 ? 0 : musicVolumeRef.current / 100;

        const pitchShifter = await createRealTimePitchShifter(ctx, pitchSemitonesRef.current);
        if (myToken !== playTokenRef.current) {
          pitchShifter.dispose();
          return;
        }
        pitchShifter.output.connect(ctx.destination);
        pitchShifterRef.current = pitchShifter;

        const vocalGain = ctx.createGain();
        vocalGain.gain.setValueAtTime(vVol, ctx.currentTime);
        vocalGain.connect(pitchShifter.input);
        vocalGainRef.current = vocalGain;

        const musicGain = ctx.createGain();
        musicGain.gain.setValueAtTime(mVol, ctx.currentTime);
        musicGain.connect(pitchShifter.input);
        musicGainRef.current = musicGain;

        const sepVocals = separatedVocalsRef.current;
        const sepInst = separatedInstRef.current;

        if (sepVocals && sepInst && vocalSeparatedForRef.current === decodedBuffer) {
          // Sample-locked playback of real STFT-separated Vocals + Instrumental stems (mono-safe)
          const scheduleTime = ctx.currentTime + 0.015;
          const vSrc = ctx.createBufferSource();
          vSrc.buffer = sepVocals;
          vSrc.connect(vocalGain);

          const mSrc = ctx.createBufferSource();
          mSrc.buffer = sepInst;
          mSrc.connect(musicGain);

          vocalSourcesRef.current = [vSrc, mSrc];
          activeSourceRef.current = mSrc;
          playbackStartTimeRef.current = scheduleTime;
          playbackStartOffsetRef.current = safeOffset;

          mSrc.onended = () => {
            if (activeSourceRef.current === mSrc) {
              vocalSourcesRef.current = [];
              activeSourceRef.current = null;
              if (pitchShifterRef.current) {
                pitchShifterRef.current.dispose();
                pitchShifterRef.current = null;
              }
              setIsPlaying(false);
            }
          };

          vSrc.start(scheduleTime, safeOffset);
          mSrc.start(scheduleTime, safeOffset);
          setIsPlaying(true);
          return;
        }

        // While worker separation is still running: mono-safe fallback (zero L-R phase inversion)
        const source = ctx.createBufferSource();
        source.buffer = decodedBuffer;
        source.playbackRate.setValueAtTime(1.0, ctx.currentTime);

        const vocalFilter = ctx.createBiquadFilter();
        vocalFilter.type = "bandpass";
        vocalFilter.frequency.setValueAtTime(1250, ctx.currentTime);
        vocalFilter.Q.setValueAtTime(0.6, ctx.currentTime);
        source.connect(vocalFilter);
        vocalFilter.connect(vocalGain);

        const duckFilter = ctx.createBiquadFilter();
        duckFilter.type = "peaking";
        duckFilter.frequency.setValueAtTime(1500, ctx.currentTime);
        duckFilter.Q.setValueAtTime(0.55, ctx.currentTime);
        duckFilter.gain.setValueAtTime(-14, ctx.currentTime);
        source.connect(duckFilter);
        duckFilter.connect(musicGain);

        source.start(0, safeOffset);
        activeSourceRef.current = source;
        playbackStartTimeRef.current = ctx.currentTime;
        playbackStartOffsetRef.current = safeOffset;

        source.onended = () => {
          if (activeSourceRef.current === source) {
            activeSourceRef.current = null;
            if (pitchShifterRef.current) {
              pitchShifterRef.current.dispose();
              pitchShifterRef.current = null;
            }
            setIsPlaying(false);
          }
        };

        setIsPlaying(true);
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = decodedBuffer;

      if (toolId === "speed") {
        source.playbackRate.setValueAtTime(speedVal, ctx.currentTime);
        source.connect(ctx.destination);
      } else if (toolId === "volume") {
        const gainNode = ctx.createGain();
        const linearGain = Math.pow(10, gainDb / 20);
        gainNode.gain.setValueAtTime(linearGain, ctx.currentTime);
        source.connect(gainNode);
        gainNode.connect(ctx.destination);
      } else if (toolId === "cutter") {
        const gainNode = ctx.createGain();
        const vol = cutterMuted ? 0 : cutterVolume / 100;
        gainNode.gain.setValueAtTime(vol, ctx.currentTime);
        source.connect(gainNode);
        gainNode.connect(ctx.destination);
        cutterGainRef.current = gainNode;
      } else {
        source.connect(ctx.destination);
      }

      source.start(0, safeOffset);
      activeSourceRef.current = source;
      playbackStartTimeRef.current = ctx.currentTime;
      playbackStartOffsetRef.current = safeOffset;

      source.onended = () => {
        if (activeSourceRef.current === source) {
          activeSourceRef.current = null;
          if (pitchShifterRef.current) {
            pitchShifterRef.current.dispose();
            pitchShifterRef.current = null;
          }
          setIsPlaying(false);
        }
      };
      setIsPlaying(true);
    } catch (e) {
      console.error("Playback error:", e);
      if (pitchShifterRef.current) {
        pitchShifterRef.current.dispose();
        pitchShifterRef.current = null;
      }
      setIsPlaying(false);
    }
  }, [
    decodedBuffer,
    toolId,
    speedVal,
    gainDb,
    cutterMuted,
    cutterVolume,
    stopAudio,
  ]);
  React.useEffect(() => {
    playAudioRef.current = playAudio;
  }, [playAudio]);

  const togglePlayPause = React.useCallback(() => {
    if (isPlaying) {
      stopAudio();
    } else {
      let startAt = currentTime >= duration ? 0 : currentTime;
      if (toolId === "cutter" && cutterMode === "keep") {
        if (startAt < trimStart || startAt >= trimEnd) {
          startAt = trimStart;
          setCurrentTime(trimStart);
        }
      } else if (toolId === "cutter" && cutterMode === "remove") {
        if (startAt >= trimStart && startAt < trimEnd) {
          startAt = trimEnd < duration ? trimEnd : 0;
          setCurrentTime(startAt);
        }
      }
      playAudio(startAt);
    }
  }, [isPlaying, currentTime, duration, toolId, cutterMode, trimStart, trimEnd, playAudio, stopAudio]);

  // Clean animation frame updates without stopping audio in cleanup
  React.useEffect(() => {
    let animId: number;
    if (isPlaying && decodedBuffer) {
      const tick = () => {
        try {
          const activeDur = toolId === "merger" && mergedDuration > 0 ? mergedDuration : duration;
          const safeSplit = Math.max(0.5, Math.min(Math.max(1, activeDur - 0.5), splitPoint));
          const ctx = getAudioContext();
          const elapsed = ctx.currentTime - playbackStartTimeRef.current;
          const next = playbackStartOffsetRef.current + elapsed;
          if (toolId === "split" && splitMode === "point" && splitActiveClip !== null) {
            if (splitActiveClip === 0 && next >= safeSplit) {
              stopAudio();
              setCurrentTime(0);
              return;
            }
            if (splitActiveClip === 1 && next >= activeDur) {
              stopAudio();
              setCurrentTime(safeSplit);
              return;
            }
          } else if (toolId === "cutter" && cutterMode === "keep" && next >= trimEnd) {
            stopAudio();
            setCurrentTime(trimStart);
            return;
          } else if (toolId === "cutter" && cutterMode === "remove" && next >= trimStart && next < trimEnd) {
            if (trimEnd < activeDur - 0.05) {
              setCurrentTime(trimEnd);
              playAudio(trimEnd);
            } else {
              stopAudio();
              setCurrentTime(0);
            }
            return;
          } else if (next >= activeDur) {
            stopAudio();
            setCurrentTime(0);
            return;
          }
          if (!mergerScrubbingRef.current && !vocalScrubbingRef.current) {
            setCurrentTime(next);
          }
          animId = requestAnimationFrame(tick);
        } catch {
          animId = requestAnimationFrame(tick);
        }
      };
      animId = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(animId);
    };
  }, [isPlaying, duration, mergedDuration, trimStart, trimEnd, toolId, cutterMode, splitMode, splitPoint, splitActiveClip, decodedBuffer, playAudio, stopAudio]);

  // Component unmount cleanup
  React.useEffect(() => {
    return () => {
      separationAbortRef.current?.abort();
      for (const vSrc of vocalSourcesRef.current) {
        try {
          vSrc.stop();
          vSrc.disconnect();
        } catch { }
      }
      vocalSourcesRef.current = [];
      if (activeSourceRef.current) {
        try {
          activeSourceRef.current.stop();
          activeSourceRef.current.disconnect();
        } catch { }
        activeSourceRef.current = null;
      }
    };
  }, []);

  // Live real-time volume faders for Vocal Remover while playing
  React.useEffect(() => {
    if (toolId === "vocal-remover") {
      try {
        const ctx = getAudioContext();
        const vVol = vocalMuted || vocalVolume === 0 ? 0 : vocalVolume / 100;
        const mVol = musicMuted || musicVolume === 0 ? 0 : musicVolume / 100;
        if (vocalGainRef.current) {
          vocalGainRef.current.gain.cancelScheduledValues(ctx.currentTime);
          vocalGainRef.current.gain.setTargetAtTime(vVol, ctx.currentTime, 0.015);
        }
        if (musicGainRef.current) {
          musicGainRef.current.gain.cancelScheduledValues(ctx.currentTime);
          musicGainRef.current.gain.setTargetAtTime(mVol, ctx.currentTime, 0.015);
        }
      } catch { }
    }
  }, [vocalMuted, vocalVolume, musicMuted, musicVolume, toolId]);

  // Live real-time pitch transpose for Vocal Remover (pitch-only, zero speed change)
  React.useEffect(() => {
    if (toolId === "vocal-remover" && pitchShifterRef.current) {
      pitchShifterRef.current.setSemitones(pitchSemitones);
    }
  }, [pitchSemitones, toolId]);

  // Live real-time speed update for Speed tool
  React.useEffect(() => {
    if (toolId === "speed" && activeSourceRef.current) {
      try {
        const ctx = getAudioContext();
        activeSourceRef.current.playbackRate.setValueAtTime(speedVal, ctx.currentTime);
      } catch { }
    }
  }, [speedVal, toolId]);

  // Live real-time volume update for Cutter preview
  React.useEffect(() => {
    if (toolId === "cutter" && cutterGainRef.current) {
      try {
        const ctx = getAudioContext();
        const vol = cutterMuted ? 0 : cutterVolume / 100;
        cutterGainRef.current.gain.setTargetAtTime(vol, ctx.currentTime, 0.015);
      } catch { }
    }
  }, [cutterMuted, cutterVolume, toolId]);

  // Compute mirrored waveform peaks from decoded audio buffer across all channels
  const cutterWaveBars = React.useMemo(() => {
    const barCount = 180;
    if (!decodedBuffer) {
      return Array.from({ length: barCount }, (_, idx) => {
        const wave = Math.abs(Math.sin(idx * 0.27) * 0.55 + Math.cos(idx * 0.13) * 0.3);
        return Math.max(12, Math.min(92, Math.round(wave * 85)));
      });
    }
    const channels: Float32Array[] = [];
    for (let c = 0; c < decodedBuffer.numberOfChannels; c++) {
      channels.push(decodedBuffer.getChannelData(c));
    }
    const totalLen = decodedBuffer.length;
    const step = Math.max(1, Math.floor(totalLen / barCount));
    const bars: number[] = [];
    let maxVal = 0.01;
    for (let i = 0; i < barCount; i++) {
      const start = i * step;
      const end = Math.min(totalLen, start + step);
      let peak = 0;
      const stride = Math.max(1, Math.floor((end - start) / 200));
      for (let s = start; s < end; s += stride) {
        for (let c = 0; c < channels.length; c++) {
          const v = Math.abs(channels[c][s]);
          if (v > peak) peak = v;
        }
      }
      if (peak > maxVal) maxVal = peak;
      bars.push(peak);
    }
    return bars.map((p) => Math.max(4, Math.min(98, Math.round((p / maxVal) * 96))));
  }, [decodedBuffer]);

  const safeMergedDur = Math.max(0.01, mergedDuration || duration || 0.01);
  const mergedPlayheadPct = Math.max(0, Math.min(100, (currentTime / safeMergedDur) * 100));

  const mergedTrackSegments = React.useMemo(() => {
    const segments: { idx: number; name: string; startPct: number; widthPct: number; startSec: number }[] = [];
    let segCursor = 0;
    mergeFiles.forEach((mf, idx) => {
      const dur = trackDurations[idx] || 0;
      if (dur <= 0) return;
      const startSec = segCursor;
      const endSec = Math.min(safeMergedDur, startSec + dur);
      const startPct = (startSec / safeMergedDur) * 100;
      const widthPct = Math.max(2, ((endSec - startSec) / safeMergedDur) * 100);
      segments.push({ idx, name: mf.name, startPct, widthPct, startSec });
      segCursor = Math.max(0, endSec - crossfadeSecs);
    });
    return segments;
  }, [mergeFiles, trackDurations, crossfadeSecs, safeMergedDur]);

  const calcMergerSeekSec = React.useCallback(
    (clientX: number, rect: DOMRect) => {
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      return Math.round(ratio * safeMergedDur * 100) / 100;
    },
    [safeMergedDur]
  );

  React.useEffect(() => {
    cutterTrimStateRef.current = {
      duration,
      trimStart,
      trimEnd,
      currentTime,
      isPlaying,
      playAudio,
    };
  }, [duration, trimStart, trimEnd, currentTime, isPlaying, playAudio]);

  const applyCutterDragClientX = React.useCallback((clientX: number) => {
    const target = cutterDragTargetRef.current;
    const el = cutterWaveRef.current;
    const st = cutterTrimStateRef.current;
    if (!target || !el || st.duration <= 0) return;

    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const sec = Math.round(ratio * st.duration * 100) / 100;
    const minGap = Math.min(0.5, st.duration * 0.05);

    if (target === "range" && cutterRangeDragRef.current) {
      const rDrag = cutterRangeDragRef.current;
      const dxSec = ((clientX - rDrag.startClientX) / rect.width) * st.duration;
      const span = Math.max(minGap, rDrag.origEnd - rDrag.origStart);
      const nextStart = Math.round(Math.max(0, Math.min(st.duration - span, rDrag.origStart + dxSec)) * 100) / 100;
      const nextEnd = Math.round(Math.min(st.duration, nextStart + span) * 100) / 100;
      cutterTrimStateRef.current.trimStart = nextStart;
      cutterTrimStateRef.current.trimEnd = nextEnd;
      cutterTrimStateRef.current.currentTime = nextStart;
      setTrimStart(nextStart);
      setTrimEnd(nextEnd);
      setCurrentTime(nextStart);
      return;
    }

    if (target === "start") {
      const clamped = Math.max(0, Math.min(sec, st.trimEnd - minGap));
      cutterTrimStateRef.current.trimStart = clamped;
      cutterTrimStateRef.current.currentTime = clamped;
      setTrimStart(clamped);
      setCurrentTime(clamped);
    } else if (target === "end") {
      const clamped = Math.min(st.duration, Math.max(sec, st.trimStart + minGap));
      cutterTrimStateRef.current.trimEnd = clamped;
      setTrimEnd(clamped);
    } else {
      cutterTrimStateRef.current.currentTime = sec;
      setCurrentTime(sec);
    }
  }, []);

  // Permanent pointer drag handling for Cutter waveform handles & scrub playhead (zero listener thrashing on touch/mouse)
  React.useEffect(() => {
    let rafId = 0;
    let latestX: number | null = null;

    const flushMove = () => {
      rafId = 0;
      if (latestX === null || !cutterDragTargetRef.current) return;
      applyCutterDragClientX(latestX);
    };

    const onMove = (e: PointerEvent) => {
      if (!cutterDragTargetRef.current) return;
      latestX = e.clientX;
      if (!rafId) {
        rafId = requestAnimationFrame(flushMove);
      }
    };

    const onUp = () => {
      if (!cutterDragTargetRef.current) return;
      if (rafId) {
        cancelAnimationFrame(rafId);
        flushMove();
      }
      const finishedTarget = cutterDragTargetRef.current;
      cutterDragTargetRef.current = null;
      cutterRangeDragRef.current = null;
      setCutterDragTarget(null);
      latestX = null;

      const st = cutterTrimStateRef.current;
      if (st.isPlaying && (finishedTarget === "playhead" || finishedTarget === "start" || finishedTarget === "range")) {
        st.playAudio(st.currentTime);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [applyCutterDragClientX]);

  const processFile = async (f: File) => {
    separationAbortRef.current?.abort();
    separatedVocalsRef.current = null;
    separatedInstRef.current = null;
    vocalSeparatedForRef.current = null;
    setFile(f);
    stopAudio();
    setSongNotes("");
    setSyncedLyrics([]);
    setLyricsTrackInfo(null);
    setLyricsData(null);
    setLyricsNotFoundNotice(false);
    setSeparationError(null);
    setSeparationEngineLabel(null);
    setIsSeparated(false);
    setIsDecoding(true);

    const projId = `audio_${toolId}`;
    void saveProject({
      id: projId,
      type: "audio_tool",
      category: "audio",
      toolName,
      route: `/audio/${toolId}`,
      title: `${f.name.replace(/\.[^/.]+$/, "")} (${toolName})`,
      updatedAt: Date.now(),
      sizeBytes: f.size,
      audioBlob: f,
      audioFileName: f.name,
      audioFileType: f.type,
      state: {
        toolId,
        notes: songNotes,
      },
    });

    let decodedBuf: AudioBuffer | null = null;
    try {
      decodedBuf = await decodeAudioFromFile(f);
      setDecodedBuffer(decodedBuf);
      setDuration(decodedBuf.duration);
      setSplitPoint(Math.round((decodedBuf.duration / 2) * 10) / 10);
      setTrimStart(0);
      setTrimEnd(decodedBuf.duration);
      setCurrentTime(0);

      // Update with decoded duration once ready
      try {
        await saveProject({
          id: projId,
          type: "audio_tool",
          category: "audio",
          toolName,
          route: `/audio/${toolId}`,
          title: `${f.name.replace(/\.[^/.]+$/, "")} (${toolName})`,
          updatedAt: Date.now(),
          sizeBytes: f.size,
          audioBlob: f,
          audioFileName: f.name,
          audioFileType: f.type,
          state: {
            toolId,
            duration: decodedBuf.duration,
            trimStart: 0,
            trimEnd: decodedBuf.duration,
            notes: songNotes,
          },
        });
      } catch (dbErr) {
        console.error("Failed to auto-save audio session to IndexedDB:", dbErr);
      }
    } catch (err) {
      console.warn("Direct file decoding notice:", err);
      if (toolId === "vocal-remover") {
        setSeparationError("Could not decode this audio or video file. Please upload a valid MP3, WAV, AAC, FLAC, or MP4.");
      }
    } finally {
      setIsDecoding(false);
    }

    if (toolId === "vocal-remover") {
      setLyricsSearchInput(f.name.replace(/\.[^/.]+$/, ""));
      handleLyricsSearch(f.name, f);
      if (decodedBuf) {
        void startVocalSeparation(decodedBuf);
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      processFile(f);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) {
      processFile(f);
    }
  };

  const getEstimatedWaitText = (files: File[]) => {
    const totalBytes = files.reduce((acc, f) => acc + f.size, 0);
    const totalMB = totalBytes / (1024 * 1024);
    if (totalMB > 25) return "2 to 3 minutes";
    if (totalMB > 8) return "1 to 2 minutes";
    return "30 to 60 seconds";
  };

  const loadTrackDuration = (f: File, index: number) => {
    try {
      const url = URL.createObjectURL(f);
      const a = new Audio();
      a.preload = "metadata";
      a.onloadedmetadata = () => {
        setTrackDurations((prev) => ({ ...prev, [index]: a.duration }));
        URL.revokeObjectURL(url);
      };
      a.onerror = () => {
        URL.revokeObjectURL(url);
      };
      a.src = url;
    } catch { }
  };

  const handleAddMergeFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      const currentLen = mergeFiles.length;
      setMergeFiles((prev) => [...prev, ...files]);
      if (!file) setFile(files[0]);
      setIsMerged(false);
      files.forEach((f, idx) => {
        loadTrackDuration(f, currentLen + idx);
      });
    }
    e.target.value = "";
  };

  const removeMergeFile = (index: number) => {
    setMergeFiles((prev) => prev.filter((_, i) => i !== index));
    setTrackDurations((prev) => {
      const next: Record<number, number> = {};
      let nextIdx = 0;
      for (let i = 0; i < mergeFiles.length; i++) {
        if (i !== index) {
          if (prev[i] !== undefined) next[nextIdx] = prev[i];
          nextIdx++;
        }
      }
      return next;
    });
    setIsMerged(false);
  };

  const moveMergeFile = (fromIdx: number, direction: -1 | 1) => {
    const toIdx = fromIdx + direction;
    if (toIdx < 0 || toIdx >= mergeFiles.length) return;
    setMergeFiles((prev) => {
      const copy = [...prev];
      const temp = copy[fromIdx];
      copy[fromIdx] = copy[toIdx];
      copy[toIdx] = temp;
      return copy;
    });
    setTrackDurations((prev) => {
      const copy = { ...prev };
      const temp = copy[fromIdx];
      copy[fromIdx] = copy[toIdx];
      copy[toIdx] = temp;
      return copy;
    });
    setIsMerged(false);
  };

  const executeMerge = async (autoDownload = false) => {
    if (mergeFiles.length === 0) return;
    setIsMerging(true);
    setMergeProgress(5);
    setMergeElapsedTime(0);
    const estWait = getEstimatedWaitText(mergeFiles);
    setMergeStage(`Initializing audio merger... Estimated wait: ${estWait}`);

    const startTime = Date.now();
    const timerInterval = setInterval(() => {
      setMergeElapsedTime(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    try {
      const mergeBuffers: AudioBuffer[] = [];
      for (let i = 0; i < mergeFiles.length; i++) {
        const mf = mergeFiles[i];
        const stepProgress = Math.floor(10 + (i / mergeFiles.length) * 70);
        setMergeProgress(stepProgress);
        setMergeStage(
          `Decoding Track #${i + 1} of ${mergeFiles.length}: "${mf.name}" (${formatBytes(mf.size)})... Please wait (${estWait}).`
        );
        await new Promise((r) => setTimeout(r, 60));

        try {
          const b = await decodeAudioFromFile(mf);
          mergeBuffers.push(b);
          setTrackDurations((prev) => ({ ...prev, [i]: b.duration }));
        } catch (decErr) {
          console.error("Failed to decode merge track:", mf.name, decErr);
        }
      }

      if (mergeBuffers.length === 0) {
        throw new Error("Could not decode audio tracks. Please verify file formats.");
      }

      setMergeProgress(85);
      setMergeStage(`Applying ${crossfadeSecs}s smooth crossfade & joining tracks...`);
      await new Promise((r) => setTimeout(r, 100));

      const merged = mergeAudioBuffers(mergeBuffers, crossfadeSecs);

      setMergeProgress(95);
      setMergeStage("Finalizing merged audio buffer...");
      await new Promise((r) => setTimeout(r, 80));

      stopAudio();
      setDecodedBuffer(merged);
      setDuration(merged.duration);
      setMergedDuration(merged.duration);
      setTrimStart(0);
      setTrimEnd(merged.duration);
      setCurrentTime(0);
      setIsMerged(true);

      setMergeProgress(100);
      setMergeStage(`Successfully merged ${mergeBuffers.length} tracks! Total length: ${formatTime(merged.duration)}.`);

      if (autoDownload) {
        const effectiveExt = format.toLowerCase().trim() === "wav" ? "wav" : "mp3";
        const effectiveKbps = parseInt(bitrate || compressBitrate || "192", 10);
        setIsExporting(true);
        setExportProgress(5);
        try {
          const blob = await exportAudioBlobAsync(merged, effectiveExt, effectiveKbps, setExportProgress);
          triggerBlobDownload(blob, `editshub_merged_tracks_${Date.now()}.${effectiveExt}`);
        } finally {
          setIsExporting(false);
          setExportProgress(0);
        }
      }
    } catch (err: any) {
      console.error("Merge error:", err);
      alert("Error merging audio tracks: " + (err?.message || "Please check files and try again."));
    } finally {
      clearInterval(timerInterval);
      setIsMerging(false);
    }
  };

  const startVocalSeparation = React.useCallback(async (targetBuffer?: AudioBuffer, qualityOverride?: "fast" | "studio") => {
    const buf = targetBuffer || decodedBuffer;
    if (!buf) {
      setSeparationError("No decoded audio buffer available yet.");
      return;
    }

    const activeQuality = qualityOverride ?? vocalAiQualityRef.current;
    separationAbortRef.current?.abort();
    const controller = new AbortController();
    separationAbortRef.current = controller;

    separatedVocalsRef.current = null;
    separatedInstRef.current = null;
    vocalSeparatedForRef.current = null;
    setSeparationError(null);
    setSeparationEngineLabel(null);
    setIsSeparated(false);
    setIsSeparating(true);
    setSeparationProgress(4);
    setSeparationStage(
      activeQuality === "fast"
        ? "Initializing Fast Neural AI Vocal Remover..."
        : "Initializing Kim Vocal 2 Studio AI..."
    );

    try {
      const { vocals, instrumental, engine, provider, modelLabel } = await separateVocalAndKaraoke(
        buf,
        (pct, stage) => {
          if (controller.signal.aborted) return;
          setSeparationProgress(Math.max(4, Math.min(99, pct)));
          setSeparationStage(stage);
        },
        controller.signal,
        activeQuality
      );

      if (controller.signal.aborted) return;

      separatedVocalsRef.current = vocals;
      separatedInstRef.current = instrumental;
      vocalSeparatedForRef.current = buf;
      setSeparationEngineLabel(
        engine === "ai-mdx"
          ? modelLabel || `AI MDX (${(provider || "wasm").toUpperCase()})`
          : "Spectral DSP"
      );
      setSeparationProgress(100);
      setSeparationStage(
        engine === "ai-mdx"
          ? "Neural AI separation complete! Clean Vocals & Karaoke Instrumental ready."
          : "Separation complete! Clean Vocals & Karaoke Instrumental ready."
      );
      setIsSeparating(false);
      setIsSeparated(true);
      setVocalVolume(0);
      setVocalMuted(true);
      setMusicVolume(100);
      setMusicMuted(false);
      analytics.track({ action: "tool_process", tool: toolId, category: "audio" });

      if (isPlayingRef.current) {
        void playAudioRef.current(currentTimeRef.current);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (controller.signal.aborted) return;
      console.error("Vocal separation failed:", err);
      setIsSeparating(false);
      setSeparationError(
        err instanceof Error ? err.message : "Failed to separate vocals from this track."
      );
    }
  }, [decodedBuffer, toolId]);
  React.useEffect(() => {
    startVocalSeparationRef.current = startVocalSeparation;
  }, [startVocalSeparation]);

  const getSplitRanges = React.useCallback(
    (totalDuration: number): { label: string; startSec: number; endSec: number }[] => {
      if (splitMode === "point") {
        const minSplit = Math.min(0.5, totalDuration * 0.1);
        const maxSplit = Math.max(minSplit + 0.5, totalDuration - minSplit);
        const safeSplit = Math.max(minSplit, Math.min(maxSplit, splitPoint));
        return [
          { label: "audio_1", startSec: 0, endSec: safeSplit },
          { label: "audio_2", startSec: safeSplit, endSec: totalDuration },
        ];
      }
      const partsCount = splitMode === "equal" ? equalParts : 3;
      const segmentDuration = totalDuration / partsCount;
      return Array.from({ length: partsCount }, (_, i) => ({
        label: `part_${String(i + 1).padStart(2, "0")}`,
        startSec: i * segmentDuration,
        endSec: Math.min(totalDuration, (i + 1) * segmentDuration),
      }));
    },
    [splitMode, splitPoint, equalParts]
  );

  const handleSplitSingleDownload = async (
    startSec: number,
    endSec: number,
    ext: "mp3" | "wav",
    clipLabel: string
  ) => {
    setIsExporting(true);
    setExportProgress(5);
    await new Promise((r) => setTimeout(r, 40));
    try {
      let sourceBuf = decodedBuffer;
      if (!sourceBuf && file) {
        sourceBuf = await decodeAudioFromFile(file);
        setDecodedBuffer(sourceBuf);
      }
      if (!sourceBuf) {
        throw new Error("Please upload an audio file first.");
      }
      const kbps = parseInt(bitrate || compressBitrate || "192", 10);
      const baseName = file?.name.replace(/\.[^/.]+$/, "") || "audio";
      const segBuf = sliceAudioBuffer(sourceBuf, startSec, endSec);
      const blob = await exportAudioBlobAsync(segBuf, ext, kbps, setExportProgress);
      triggerBlobDownload(blob, `${baseName}_${clipLabel}.${ext}`);
      analytics.track({ action: "tool_export", tool: toolId, category: "audio" });
    } catch (err: any) {
      console.error("Split single export error:", err);
      alert("Error exporting audio clip. Please try again.");
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  const handleSplitDownloadAll = async (ext: "mp3" | "wav") => {
    setIsExporting(true);
    setExportProgress(5);
    await new Promise((r) => setTimeout(r, 40));
    try {
      let sourceBuf = decodedBuffer;
      if (!sourceBuf && file) {
        sourceBuf = await decodeAudioFromFile(file);
        setDecodedBuffer(sourceBuf);
      }
      if (!sourceBuf) {
        throw new Error("Please upload an audio file first.");
      }
      const kbps = parseInt(bitrate || compressBitrate || "192", 10);
      const baseName = file?.name.replace(/\.[^/.]+$/, "") || "audio";
      const ranges = getSplitRanges(sourceBuf.duration);

      for (let i = 0; i < ranges.length; i++) {
        const range = ranges[i];
        const segBuf = sliceAudioBuffer(sourceBuf, range.startSec, range.endSec);
        const blob = await exportAudioBlobAsync(segBuf, ext, kbps, (clipPct) => {
          const overall = Math.min(99, Math.round(((i + clipPct / 100) / ranges.length) * 100));
          setExportProgress(overall);
        });
        triggerBlobDownload(blob, `${baseName}_${range.label}.${ext}`);
        if (i < ranges.length - 1) {
          await new Promise((r) => setTimeout(r, 240));
        }
      }
      setExportProgress(100);
      analytics.track({ action: "tool_export", tool: toolId, category: "audio" });
    } catch (err: any) {
      console.error("Split batch export error:", err);
      alert("Error exporting split clips. Please try again.");
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  const handleExport = async (customStem?: "instrumental" | "vocal") => {
    setIsExporting(true);
    setExportProgress(5);
    await new Promise((r) => setTimeout(r, 60));

    try {
      let sourceBuf = decodedBuffer;
      if (!sourceBuf && file) {
        try {
          sourceBuf = await decodeAudioFromFile(file);
          setDecodedBuffer(sourceBuf);
        } catch (e) {
          console.warn("Decode on export error:", e);
        }
      }

      const effectiveFormat = format.toLowerCase().trim();
      const exportExt = effectiveFormat === "wav" ? "wav" : "mp3";
      const kbps = parseInt(bitrate || compressBitrate || "192", 10);

      if (toolId === "split") {
        // Build ZIP containing split segments (PRD A5)
        const zipData: Record<string, Uint8Array> = {};
        const baseName = file?.name.replace(/\.[^/.]+$/, "") || "audio";
        const totalDuration = sourceBuf ? sourceBuf.duration : duration;
        const ranges = getSplitRanges(totalDuration);

        for (let i = 0; i < ranges.length; i++) {
          const range = ranges[i];
          const segBuf = sourceBuf
            ? sliceAudioBuffer(sourceBuf, range.startSec, range.endSec)
            : generateSilenceBuffer(Math.max(1, range.endSec - range.startSec));
          const segBlob = await exportAudioBlobAsync(segBuf, exportExt, kbps, (clipPct) => {
            const overall = Math.min(95, Math.round(((i + clipPct / 100) / ranges.length) * 95));
            setExportProgress(overall);
          });
          const segArrayBuf = await segBlob.arrayBuffer();
          zipData[`${baseName}_${range.label}.${exportExt}`] = new Uint8Array(segArrayBuf);
        }

        setExportProgress(98);
        const zipped = zipSync(zipData);
        const zipBlob = new Blob([zipped.buffer as ArrayBuffer], { type: "application/zip" });
        triggerBlobDownload(zipBlob, `${baseName}_split_segments.zip`);
        setExportProgress(100);
        analytics.track({ action: "tool_export", tool: toolId, category: "audio" });
        return;
      }

      let exportBuf: AudioBuffer;
      if (toolId === "blank" || !sourceBuf) {
        const len = toolId === "blank" ? silenceDuration : Math.max(5, duration);
        exportBuf = generateSilenceBuffer(len);
      } else {
        // Real audio processing for all tools
        if (toolId === "cutter") {
          setCutterExportProgress(35);
          await new Promise((r) => setTimeout(r, 80));
          const baseSlice =
            cutterMode === "remove"
              ? removeAudioSegment(sourceBuf, trimStart, trimEnd)
              : sliceAudioBuffer(sourceBuf, trimStart, trimEnd);
          setCutterExportProgress(70);
          exportBuf = applyAudioFades(
            baseSlice,
            fadeIn ? fadeInDuration : 0,
            fadeOut ? fadeOutDuration : 0
          );
          setCutterExportProgress(95);
        } else if (toolId === "volume") {
          const gain = Math.pow(10, gainDb / 20);
          exportBuf = adjustBufferVolume(sourceBuf, gain);
        } else if (toolId === "speed") {
          exportBuf = changeBufferSpeed(sourceBuf, speedVal);
        } else if (toolId === "merger" && mergeFiles.length > 0) {
          if (decodedBuffer && isMerged) {
            exportBuf = decodedBuffer;
          } else {
            await executeMerge(true);
            return;
          }
        } else if (toolId === "vocal-remover") {
          let vLevel = vocalMuted || vocalVolume === 0 ? 0 : vocalVolume / 100;
          let mLevel = musicMuted || musicVolume === 0 ? 0 : musicVolume / 100;

          if (customStem === "instrumental") {
            vLevel = 0;
            mLevel = 1.0;
          } else if (customStem === "vocal") {
            vLevel = 1.0;
            mLevel = 0;
          }

          let vocBuf = separatedVocalsRef.current;
          let instBuf = separatedInstRef.current;

          if (!vocBuf || !instBuf || vocalSeparatedForRef.current !== sourceBuf) {
            setIsSeparating(true);
            setSeparationError(null);
            setSeparationEngineLabel(null);
            const separated = await separateVocalAndKaraoke(sourceBuf, (pct, stg) => {
              setSeparationProgress(pct);
              setSeparationStage(stg);
              setExportProgress(Math.max(5, Math.round(pct * 0.55)));
            }, undefined, vocalAiQualityRef.current);
            vocBuf = separated.vocals;
            instBuf = separated.instrumental;
            separatedVocalsRef.current = vocBuf;
            separatedInstRef.current = instBuf;
            vocalSeparatedForRef.current = sourceBuf;
            setSeparationEngineLabel(
              separated.engine === "ai-mdx"
                ? separated.modelLabel || `AI MDX (${(separated.provider || "wasm").toUpperCase()})`
                : "Spectral DSP"
            );
            setIsSeparating(false);
            setIsSeparated(true);
          }

          exportBuf = await renderVocalAndMusicMixOffline(
            vocBuf,
            instBuf,
            vLevel,
            mLevel,
            pitchSemitones
          );
        } else {
          // video-to-audio, converter, compress, mix
          exportBuf = sourceBuf;
        }
      }

      let effectiveExt = exportExt;
      let effectiveKbps = kbps;
      if (toolId === "compress") {
        effectiveExt = "mp3";
        effectiveKbps = parseInt(compressBitrate || "128", 10);
      }

      // Export genuine sound as MP3 or WAV (chunked non-blocking with progress)
      const blob = await exportAudioBlobAsync(exportBuf, effectiveExt, effectiveKbps, (pct) => {
        setExportProgress(pct);
        if (toolId === "cutter") {
          setCutterExportProgress(pct);
        }
      });

      let filename = `editshub_${toolId}_${Date.now()}.${effectiveExt}`;
      if (toolId === "vocal-remover") {
        if (customStem === "instrumental" || vocalMuted || vocalVolume === 0) {
          filename = `${file?.name.replace(/\.[^/.]+$/, "") || "song"}_Karaoke_Instrumental.${exportExt}`;
        } else if (customStem === "vocal") {
          filename = `${file?.name.replace(/\.[^/.]+$/, "") || "song"}_Acapella_Vocals.${exportExt}`;
        } else {
          filename = `${file?.name.replace(/\.[^/.]+$/, "") || "song"}_VocalRemover_Mix.${exportExt}`;
        }
      } else if (toolId === "video-to-audio") {
        filename = `${file?.name.replace(/\.[^/.]+$/, "") || "video"}_audio.${exportExt}`;
      } else if (toolId === "cutter") {
        filename = `${file?.name.replace(/\.[^/.]+$/, "") || "audio"}_cut.${exportExt}`;
      } else if (toolId === "converter") {
        filename = `${file?.name.replace(/\.[^/.]+$/, "") || "audio"}_converted.${exportExt}`;
      } else if (toolId === "merger") {
        filename = `editshub_merged_tracks_${Date.now()}.${exportExt}`;
      } else if (toolId === "compress") {
        filename = `${file?.name.replace(/\.[^/.]+$/, "") || "audio"}_compressed.${effectiveExt}`;
      } else if (toolId === "mix") {
        filename = `editshub_multitrack_mix_${Date.now()}.${exportExt}`;
      }

      triggerBlobDownload(blob, filename);
      analytics.track({
        action: "tool_export",
        tool: toolId === "video-to-audio" ? "video-to-audio" : toolId,
        category: toolId === "video-to-audio" ? "video" : "audio",
      });
    } catch (err) {
      console.error("Export error:", err);
      alert("Error exporting audio file. Please try again.");
    } finally {
      setIsExporting(false);
      setExportProgress(0);
      setCutterExportProgress(0);
    }
  };

  return (
    <div className="space-y-4">
      {/* File Upload Zone */}
      {toolId !== "blank" && toolId !== "merger" && (
        <Card className="p-4 glass-card">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            className="flex items-center justify-between p-3 rounded-[6px] border border-dashed border-[#d1d5db] dark:border-[var(--border)] hover:border-[#fb6b6a] dark:hover:border-[var(--bg-maroon)] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className="h-7 w-7 rounded-[4px] bg-[#fb6b6a]/10 text-[#fb6b6a] flex items-center justify-center">
                {toolId === "video-to-audio" ? (
                  <Video className="h-4 w-4" />
                ) : toolId === "vocal-remover" ? (
                  <Mic2 className="h-4 w-4" />
                ) : toolId === "cutter" ? (
                  <Scissors className="h-4 w-4" />
                ) : toolId === "converter" ? (
                  <RefreshCw className="h-4 w-4" />
                ) : toolId === "speed" ? (
                  <Gauge className="h-4 w-4" />
                ) : toolId === "volume" ? (
                  <Volume2 className="h-4 w-4" />
                ) : toolId === "compress" ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <FileAudio className="h-4 w-4" />
                )}
              </div>
              <div>
                <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  {file
                    ? file.name
                    : toolId === "video-to-audio"
                      ? "Select or drag a video file (MP4, WebM, MOV, MKV)"
                      : toolId === "vocal-remover"
                        ? "Select or drag any song to remove vocals"
                        : "Select or drag an audio file"}
                </span>
                <span className="block text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  {file
                    ? `${formatBytes(file.size)} • Ready for processing`
                    : toolId === "video-to-audio"
                      ? "MP4, WebM, MOV, AVI, MKV • Instant In-Browser Audio Extraction"
                      : "MP3, WAV, AAC, FLAC, M4A, OGG • 100% Client-Side DSP"}
                </span>
              </div>
            </div>
            <span className="text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] border border-[#e5e7eb] dark:border-[var(--border)] px-2 py-0.5 rounded-[4px]">
              Browser Only
            </span>
            <input
              type="file"
              accept={toolId === "video-to-audio" ? "video/*,audio/*" : "audio/*,video/*"}
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </Card>
      )}

      {/* Main Tool Editor Card */}
      <Card className="p-4 glass-card space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#e5e7eb] dark:border-[var(--border)]">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#fb6b6a]" />
            <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
              {toolName} Workspace
            </span>
          </div>
          {toolId !== "split" && (
            <Button
              size="sm"
              onClick={() => {
                if (toolId === "merger") {
                  if (decodedBuffer && isMerged) {
                    handleExport();
                  } else {
                    executeMerge(true);
                  }
                } else {
                  handleExport();
                }
              }}
              disabled={
                isExporting ||
                isMerging ||
                (!file && toolId !== "blank" && toolId !== "merger" && toolId !== "mix") ||
                (toolId === "merger" && mergeFiles.length === 0)
              }
              className="h-7 text-xs px-3"
            >
              <Download className="h-3 w-3 mr-1" />
              {isExporting || isMerging
                ? "Rendering..."
                : toolId === "video-to-audio"
                  ? "Extract & Download"
                  : toolId === "vocal-remover"
                    ? "Download Karaoke"
                    : toolId === "merger"
                      ? "Merge & Export"
                      : toolId === "compress"
                        ? "Compress & Save"
                        : toolId === "mix"
                          ? "Export Master Mix"
                          : "Export File"}
            </Button>
          )}
        </div>

        {/* ========================================================================= */}
        {/* 1. VOCAL REMOVER TOOL WORKSPACE */}
        {/* ========================================================================= */}
        {toolId === "vocal-remover" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                Neural Engine Mode ({vocalAiQuality === "fast" ? "~3x faster processing" : "Kim Vocal 2 Ultra-Clean"})
              </span>
              <div className="flex items-center p-0.5 rounded-[6px] border glass-subtle">
                <button
                  type="button"
                  onClick={() => {
                    if (vocalAiQuality !== "fast") {
                      setVocalAiQuality("fast");
                      vocalAiQualityRef.current = "fast";
                      if (decodedBuffer) void startVocalSeparation(decodedBuffer, "fast");
                    }
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-[4px] transition-colors ${
                    vocalAiQuality === "fast" ? "bg-[#fb6b6a] text-white" : "text-[#6b7280] dark:text-[var(--text-muted)]"
                  }`}
                >
                  Fast AI (~3x)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (vocalAiQuality !== "studio") {
                      setVocalAiQuality("studio");
                      vocalAiQualityRef.current = "studio";
                      if (decodedBuffer) void startVocalSeparation(decodedBuffer, "studio");
                    }
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-[4px] transition-colors ${
                    vocalAiQuality === "studio" ? "bg-[#fb6b6a] text-white" : "text-[#6b7280] dark:text-[var(--text-muted)]"
                  }`}
                >
                  Studio AI (Ultra)
                </button>
              </div>
            </div>

            {separationError && (
              <div className="p-3 rounded-[6px] border border-red-500/30 bg-red-500/10 text-xs text-red-400 flex items-center justify-between gap-2">
                <span>{separationError}</span>
                {decodedBuffer && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void startVocalSeparation(decodedBuffer)}
                    className="h-7 text-[11px] px-2.5 shrink-0"
                  >
                    Retry
                  </Button>
                )}
              </div>
            )}

            {isSeparating && (
              <div className="p-4 rounded-[6px] border glass-subtle space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#fb6b6a] animate-spin" />
                    Separating Vocals & Instrumental
                  </span>
                  <span className="font-mono text-[#fb6b6a]">{separationProgress}%</span>
                </div>
                <div className="w-full bg-[#e5e7eb] dark:bg-[var(--border)] h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-[#fb6b6a] h-full transition-all duration-300"
                    style={{ width: `${separationProgress}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] font-mono">
                  {separationStage}
                </p>
              </div>
            )}

            {/* Seekable Interactive Waveform Scrub Bar */}
            {decodedBuffer && (
              <div className="p-3 rounded-[6px] border glass-subtle space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#111827] dark:text-[var(--text-primary)]">
                    Interactive Song Timeline (Click or Drag to Seek)
                  </span>
                  <span className="font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>
                <div
                  ref={vocalScrubRef}
                  onPointerDown={(e) => {
                    const el = vocalScrubRef.current;
                    if (!el || duration <= 0) return;
                    vocalScrubbingRef.current = true;
                    const rect = el.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                    const sec = ratio * duration;
                    setCurrentTime(sec);
                    try {
                      el.setPointerCapture(e.pointerId);
                    } catch { }
                  }}
                  onPointerMove={(e) => {
                    if (!vocalScrubbingRef.current || !vocalScrubRef.current || duration <= 0) return;
                    const rect = vocalScrubRef.current.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                    setCurrentTime(ratio * duration);
                  }}
                  onPointerUp={(e) => {
                    if (!vocalScrubbingRef.current) return;
                    vocalScrubbingRef.current = false;
                    const el = vocalScrubRef.current;
                    if (el && duration > 0) {
                      const rect = el.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                      const sec = ratio * duration;
                      setCurrentTime(sec);
                      if (isPlayingRef.current) {
                        void playAudio(sec);
                      }
                    }
                    try {
                      vocalScrubRef.current?.releasePointerCapture(e.pointerId);
                    } catch { }
                  }}
                  className="relative h-14 rounded-[4px] bg-black/[0.03] dark:bg-black/30 border border-black/[0.06] dark:border-white/[0.06] flex items-center gap-[1px] px-1.5 cursor-pointer select-none touch-none overflow-hidden"
                >
                  {cutterWaveBars.map((h, i) => {
                    const barRatio = i / cutterWaveBars.length;
                    const playRatio = duration > 0 ? currentTime / duration : 0;
                    const passed = barRatio <= playRatio;
                    return (
                      <div
                        key={i}
                        className={`flex-1 rounded-[1px] transition-colors ${passed
                          ? "bg-[#fb6b6a]"
                          : "bg-[#9ca3af]/40 dark:bg-white/20"
                          }`}
                        style={{ height: `${Math.max(12, Math.round(h * 0.78))}%` }}
                      />
                    );
                  })}
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-[#111827] dark:bg-white shadow"
                    style={{ left: `${Math.max(0, Math.min(100, (currentTime / Math.max(0.01, duration)) * 100))}%` }}
                  />
                </div>
              </div>
            )}

            {/* Dual Stem Faders (Vocals vs Music/Karaoke) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Vocal Stem Track */}
              <div className="p-3.5 rounded-[6px] border glass-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-[4px] bg-[#fb6b6a]/10 text-[#fb6b6a] flex items-center justify-center">
                      <Mic2 className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                        Vocals / Acapella
                      </span>
                      <span className="block text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                        {vocalMuted || vocalVolume === 0 ? "MUTED (Karaoke Mode)" : `${vocalVolume}% Level`}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !vocalMuted;
                        setVocalMuted(next);
                        if (next) setVocalVolume(0);
                        else setVocalVolume(80);
                      }}
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] border transition-colors ${vocalMuted || vocalVolume === 0
                        ? "bg-[#fb6b6a] text-white border-transparent"
                        : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
                        }`}
                    >
                      {vocalMuted || vocalVolume === 0 ? "Muted" : "Mute"}
                    </button>
                  </div>
                </div>

                <Slider
                  value={[vocalMuted ? 0 : vocalVolume]}
                  min={0}
                  max={100}
                  step={1}
                  onValueChange={(v) => {
                    setVocalVolume(v[0]);
                    if (v[0] > 0) setVocalMuted(false);
                  }}
                  className="mt-1"
                />
              </div>

              {/* Music / Instrumental Track */}
              <div className="p-3.5 rounded-[6px] border glass-subtle space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-6 rounded-[4px] bg-[#38bdf8]/10 text-[#38bdf8] flex items-center justify-center">
                      <Music className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                        Instrumental / Music
                      </span>
                      <span className="block text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                        {musicMuted ? "MUTED" : `${musicVolume}% Level`}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMusicMuted(!musicMuted)}
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] border transition-colors ${musicMuted
                        ? "bg-[#38bdf8] text-white border-transparent"
                        : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
                        }`}
                    >
                      {musicMuted ? "Muted" : "Mute"}
                    </button>
                  </div>
                </div>

                <Slider
                  value={[musicMuted ? 0 : musicVolume]}
                  min={0}
                  max={100}
                  step={1}
                  onValueChange={(v) => {
                    setMusicVolume(v[0]);
                    if (v[0] > 0) setMusicMuted(false);
                  }}
                  className="mt-1"
                />
              </div>
            </div>

            {/* Karaoke Key Transpose */}
            <div className="flex items-center justify-between p-3 rounded-[6px] border glass-subtle">
              <div className="space-y-0.5">
                <Label className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  Sing in Your Key (Pitch Transpose)
                </Label>
                <span className="block text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  Adjust semitones to fit your vocal range without altering song tempo.
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-xs">
                {[-3, -2, -1, 0, 1, 2, 3].map((st) => (
                  <button
                    key={st}
                    onClick={() => setPitchSemitones(st)}
                    className={`h-7 px-2 rounded-[3px] border transition-colors ${pitchSemitones === st
                      ? "bg-[#fb6b6a] text-white border-transparent"
                      : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
                      }`}
                  >
                    {st > 0 ? `+${st}` : st}
                  </button>
                ))}
              </div>
            </div>

            {/* Song Notes & Lyrics (PRD Rehearsal Teleprompter & Live Karaoke) */}
            <div className="p-4 rounded-[6px] border glass-subtle space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-[#fb6b6a]" />
                    Song Notes & Lyrics
                  </span>
                  {lyricsTrackInfo && (
                    <span className="hidden sm:inline-flex text-[10px] font-mono text-[#fb6b6a] border border-[#fb6b6a]/30 bg-[#fb6b6a]/10 px-2 py-0.5 rounded-[3px]">
                      {lyricsTrackInfo.title} {lyricsTrackInfo.artist ? `• ${lyricsTrackInfo.artist}` : ""}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {showLyricsPanel && syncedLyrics.length > 0 && (
                    <div className="flex rounded-[4px] border border-[#e5e7eb] dark:border-[var(--border)] p-0.5 bg-white dark:bg-[var(--bg-card)]">
                      <button
                        type="button"
                        onClick={() => setLyricsMode("karaoke")}
                        className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] transition-colors ${lyricsMode === "karaoke"
                          ? "bg-[#fb6b6a] text-white"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a]"
                          }`}
                      >
                        Karaoke Sync
                      </button>
                      <button
                        type="button"
                        onClick={() => setLyricsMode("edit")}
                        className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] transition-colors cursor-pointer ${lyricsMode === "edit"
                          ? "bg-[#fb6b6a] text-white"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a]"
                          }`}
                      >
                        Full / Edit
                      </button>
                    </div>
                  )}
                  {showLyricsPanel && lyricsData?.hasHindiOption && (
                    <div className="flex rounded-[4px] border border-[#e5e7eb] dark:border-[var(--border)] p-0.5 bg-white dark:bg-[var(--bg-card)]">
                      <button
                        type="button"
                        onClick={() => handleSwitchScript("hinglish")}
                        className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] transition-colors cursor-pointer ${lyricsScript === "hinglish"
                          ? "bg-[#fb6b6a] text-white font-medium"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a]"
                          }`}
                      >
                        Hinglish
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchScript("hindi")}
                        className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] transition-colors cursor-pointer ${lyricsScript === "hindi"
                          ? "bg-[#fb6b6a] text-white font-medium"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a]"
                          }`}
                      >
                        हिंदी (Hindi)
                      </button>
                    </div>
                  )}
                  {showLyricsPanel && (songNotes || syncedLyrics.length > 0) && (
                    <button
                      type="button"
                      disabled={isExportingPdf}
                      onClick={async () => {
                        const content = songNotes || syncedLyrics.map((l) => l.text).join("\n");
                        if (!content) return;
                        setIsExportingPdf(true);
                        try {
                          await downloadLyricsPdf({
                            title: lyricsTrackInfo?.title || file?.name || "Song Lyrics",
                            artist: lyricsTrackInfo?.artist || "",
                            lyrics: content,
                            syncedLyrics,
                            includeTimestamps: lyricsMode === "karaoke" && syncedLyrics.length > 0,
                          });
                        } finally {
                          setIsExportingPdf(false);
                        }
                      }}
                      className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono rounded-[3px] border glass-card text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a] hover:text-[#fb6b6a] transition-colors cursor-pointer disabled:opacity-50"
                      title="Download printable PDF of lyrics"
                    >
                      {isExportingPdf ? (
                        <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      ) : (
                        <FileDown className="h-2.5 w-2.5 text-[#fb6b6a]" />
                      )}
                      <span>PDF</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowLyricsPanel(!showLyricsPanel)}
                    className="flex items-center gap-1 text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a] transition-colors cursor-pointer"
                  >
                    {showLyricsPanel ? (
                      <>
                        <span>Collapse</span>
                        <ChevronUp className="h-3 w-3" />
                      </>
                    ) : (
                      <>
                        <span>Expand</span>
                        <ChevronDown className="h-3 w-3" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Quick Online Lyrics Search Bar */}
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6b7280] dark:text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={lyricsSearchInput}
                    onChange={(e) => {
                      setLyricsSearchInput(e.target.value);
                      if (lyricsNotFoundNotice) setLyricsNotFoundNotice(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleLyricsSearch();
                      }
                    }}
                    placeholder="Search song title or artist for real lyrics (e.g. Kesariya, Shape of You, Tum Hi Ho)..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[4px] border glass-card text-[#111827] dark:text-[var(--text-primary)] focus:outline-none focus:border-[#fb6b6a]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleLyricsSearch()}
                  disabled={isFetchingLyrics}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[4px] bg-[#fb6b6a] text-white text-xs hover:bg-[#ea5857] transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  {isFetchingLyrics ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Searching...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3 w-3" />
                      Fetch Lyrics
                    </>
                  )}
                </button>
              </div>

              {lyricsNotFoundNotice && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-[4px] flex items-center justify-between">
                  <span>
                    {isGenericAudioFilename(lyricsSearchInput || file?.name || "")
                      ? `Uploaded file "${file?.name || lyricsSearchInput}" has no song title tags. Type the exact song name above (e.g. "3:59 AM Divine") and click Fetch Lyrics.`
                      : `No online lyrics found for "${lyricsSearchInput || file?.name}". Try editing the song title and artist above, or paste lyrics manually below.`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLyricsNotFoundNotice(false)}
                    className="text-amber-600 dark:text-amber-400 hover:opacity-75 text-xs ml-2"
                  >
                    ✕
                  </button>
                </div>
              )}

              {showLyricsPanel ? (
                <div className="space-y-2">
                  {lyricsMode === "karaoke" && syncedLyrics.length > 0 ? (
                    <div className="max-h-60 overflow-y-auto space-y-1 p-2 rounded-[6px] border glass-card">
                      {syncedLyrics.map((line, idx) => {
                        const nextTime = syncedLyrics[idx + 1]?.time ?? Infinity;
                        const isActive = currentTime >= line.time && currentTime < nextTime;
                        return (
                          <div
                            key={idx}
                            onClick={() => playAudio(line.time)}
                            className={`px-2.5 py-1.5 rounded-[4px] cursor-pointer transition-all text-xs flex items-center justify-between ${isActive
                              ? "bg-[#fb6b6a]/15 text-[#fb6b6a] font-bold text-sm scale-[1.01] border-l-2 border-[#fb6b6a]"
                              : "text-[#6b7280] dark:text-[var(--text-muted)] hover:bg-[#fb6b6a]/5 hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                              }`}
                          >
                            <span>{line.text}</span>
                            <span className="font-mono text-[10px] opacity-60 ml-2 shrink-0">{formatTime(line.time)}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <textarea
                      value={songNotes}
                      onChange={(e) => setSongNotes(e.target.value)}
                      placeholder="Paste song lyrics, chords, or rehearsal notes here..."
                      rows={7}
                      className="w-full text-xs font-mono p-2.5 rounded-[6px] border glass-card text-[#111827] dark:text-[var(--text-primary)] focus:outline-none focus:border-[#fb6b6a] resize-y leading-relaxed"
                    />
                  )}

                  <div className="flex items-center justify-between pt-1 text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    <span>
                      {syncedLyrics.length > 0
                        ? `${syncedLyrics.length} synchronized lines • tap line to jump`
                        : "Lyrics auto-persist with your project in browser IndexedDB."}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isExportingPdf || (!songNotes && syncedLyrics.length === 0)}
                        onClick={async () => {
                          const content = songNotes || syncedLyrics.map((l) => l.text).join("\n");
                          if (!content) return;
                          setIsExportingPdf(true);
                          try {
                            await downloadLyricsPdf({
                              title: lyricsTrackInfo?.title || file?.name || "Song Lyrics",
                              artist: lyricsTrackInfo?.artist || "",
                              lyrics: content,
                              syncedLyrics,
                              includeTimestamps: lyricsMode === "karaoke" && syncedLyrics.length > 0,
                            });
                          } finally {
                            setIsExportingPdf(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border glass-card text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a] hover:text-[#fb6b6a] transition-colors cursor-pointer disabled:opacity-40"
                        title="Download formatted printable PDF of these lyrics"
                      >
                        {isExportingPdf ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>Generating PDF...</span>
                          </>
                        ) : (
                          <>
                            <FileDown className="h-3 w-3 text-[#fb6b6a]" />
                            <span>Download PDF</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={!songNotes && syncedLyrics.length === 0}
                        onClick={() => {
                          if (!songNotes) return;
                          navigator.clipboard.writeText(songNotes);
                          setLyricsCopied(true);
                          setTimeout(() => setLyricsCopied(false), 2000);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border glass-card text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a] hover:text-[#fb6b6a] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        {lyricsCopied ? (
                          <>
                            <Check className="h-3 w-3 text-green-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy Lyrics</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <p
                  onClick={() => setShowLyricsPanel(true)}
                  className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] line-clamp-2 italic leading-relaxed cursor-pointer hover:text-[#111827] dark:hover:text-[var(--text-primary)] transition-colors"
                >
                  {songNotes || "No lyrics loaded yet. Click to expand or type song name above to fetch real lyrics."}
                </p>
              )}
            </div>

            {/* One-Click Download Actions */}
            <div className="pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                  Export Vocal Remover Results
                </Label>
                <div className="flex items-center gap-1 rounded-[4px] border border-[#e5e7eb] dark:border-[var(--border)] p-0.5 glass-subtle">
                  {(["mp3", "wav"] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[3px] transition-colors ${format === fmt
                        ? "bg-[#fb6b6a] text-white"
                        : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                        }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <Button
                  onClick={() => handleExport("instrumental")}
                  disabled={isExporting || !file}
                  className="text-xs h-8 bg-[#fb6b6a] text-white hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)]"
                >
                  <Music className="h-3.5 w-3.5 mr-1" />
                  {isExporting ? `Exporting ${exportProgress}%` : "Download Karaoke"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleExport("vocal")}
                  disabled={isExporting || !file}
                  className="text-xs h-8"
                >
                  <Mic2 className="h-3.5 w-3.5 mr-1 text-[#fb6b6a]" />
                  Download Acapella
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => handleExport()}
                  disabled={isExporting || !file}
                  className="text-xs h-8"
                >
                  <Download className="h-3.5 w-3.5 mr-1" />
                  Download Custom Mix
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 2. VIDEO TO AUDIO CONVERTER WORKSPACE */}
        {/* ========================================================================= */}
        {toolId === "video-to-audio" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">Output Audio Format</Label>
                <div className="grid grid-cols-5 gap-1.5 mt-1.5">
                  {["mp3", "wav", "aac", "flac", "ogg"].map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={`py-1 text-xs font-mono uppercase rounded-[4px] border transition-colors ${format === fmt
                        ? "bg-[#fb6b6a] text-white border-transparent"
                        : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                        }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">Audio Bitrate (Quality)</Label>
                <div className="grid grid-cols-4 gap-1.5 mt-1.5">
                  {["128", "192", "256", "320"].map((br) => (
                    <button
                      key={br}
                      type="button"
                      onClick={() => setBitrate(br)}
                      className={`py-1 text-xs font-mono rounded-[4px] border transition-colors ${bitrate === br
                        ? "bg-[#fb6b6a] text-white border-transparent"
                        : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                        }`}
                    >
                      {br}k
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#e5e7eb] dark:border-[var(--border)]">
              <div>
                <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">Channel Configuration</Label>
                <div className="flex gap-2 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setVideoChannels("stereo")}
                    className={`flex-1 py-1 text-xs font-mono rounded-[4px] border transition-colors ${videoChannels === "stereo"
                      ? "bg-[#fb6b6a] text-white border-transparent"
                      : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                      }`}
                  >
                    Stereo (2.0)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoChannels("mono")}
                    className={`flex-1 py-1 text-xs font-mono rounded-[4px] border transition-colors ${videoChannels === "mono"
                      ? "bg-[#fb6b6a] text-white border-transparent"
                      : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                      }`}
                  >
                    Mono (1.0)
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">Volume Boost</Label>
                  <span className="font-mono text-[#fb6b6a]">{videoVolumeBoost > 0 ? `+${videoVolumeBoost} dB` : "0 dB (Original)"}</span>
                </div>
                <Slider
                  value={[videoVolumeBoost]}
                  min={0}
                  max={12}
                  step={1}
                  onValueChange={(v) => setVideoVolumeBoost(v[0])}
                  className="mt-2"
                />
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 3. CUTTER TOOL */}
        {/* ========================================================================= */}
        {toolId === "cutter" && (() => {
          const safeDur = Math.max(0.01, duration);
          const startPct = Math.max(0, Math.min(100, (trimStart / safeDur) * 100));
          const endPct = Math.max(startPct, Math.min(100, (trimEnd / safeDur) * 100));
          const playheadPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));
          const minGap = Math.min(0.5, safeDur * 0.05);

          const nudgeHandle = (which: "start" | "end", delta: number) => {
            if (which === "start") {
              const next = Math.max(0, Math.min(trimEnd - minGap, Math.round((trimStart + delta) * 100) / 100));
              setTrimStart(next);
              setCurrentTime(next);
              setCutterActiveHandle("start");
            } else {
              const next = Math.min(safeDur, Math.max(trimStart + minGap, Math.round((trimEnd + delta) * 100) / 100));
              setTrimEnd(next);
              setCutterActiveHandle("end");
            }
          };

          return (
            <div
              className="space-y-4 focus:outline-none"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") {
                  e.preventDefault();
                  nudgeHandle(cutterActiveHandle, -0.5);
                } else if (e.key === "ArrowRight") {
                  e.preventDefault();
                  nudgeHandle(cutterActiveHandle, 0.5);
                }
              }}
            >
              {/* Top Heading + Selection Bracket Label (matches reference UI #1) */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm sm:text-base font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  <Scissors className="h-4 w-4 text-[#fb6b6a]" />
                  <span>Select the part to trim</span>
                </div>

                {/* Horizontal selection bracket spanning [trimStart .. trimEnd] — draggable on mobile/tab/desktop to slide range aagey-piche */}
                <div className="relative h-7 w-full select-none touch-none">
                  <div
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch { }
                      cutterRangeDragRef.current = {
                        startClientX: e.clientX,
                        origStart: trimStart,
                        origEnd: trimEnd,
                      };
                      cutterDragTargetRef.current = "range";
                      setCutterDragTarget("range");
                    }}
                    className="absolute top-0 bottom-0 flex items-center cursor-grab active:cursor-grabbing touch-none"
                    style={{ left: `${startPct}%`, width: `${Math.max(8, endPct - startPct)}%` }}
                    title="Drag left or right to slide selected trim window"
                  >
                    <div className="h-[2px] flex-1 bg-[#d1d5db] dark:bg-[var(--border)]" />
                    <span className="px-2.5 py-0.5 rounded-full bg-[#f4f4f5] dark:bg-[var(--bg-elevated)] border border-[#e5e7eb] dark:border-[var(--border)] text-[11px] font-medium lowercase text-[#6b7280] dark:text-[var(--text-primary)]">
                      {cutterMode}
                    </span>
                    <div className="h-[2px] flex-1 bg-[#d1d5db] dark:bg-[var(--border)]" />
                  </div>
                </div>
              </div>

              {/* Interactive Mirrored Waveform Stage with Touch-Friendly Handles & Time Badges */}
              <div
                ref={cutterWaveRef}
                className="relative h-32 sm:h-36 bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] overflow-visible select-none touch-none cursor-pointer"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch { }
                  const rect = e.currentTarget.getBoundingClientRect();
                  const relX = e.clientX - rect.left;
                  const startX = (startPct / 100) * rect.width;
                  const endX = (endPct / 100) * rect.width;
                  const distStart = Math.abs(relX - startX);
                  const distEnd = Math.abs(relX - endX);

                  const proxPx = e.pointerType === "touch" ? 32 : 24;
                  // Smart touch proximity: if finger taps near a trim pin, grab the closest handle
                  if (Math.min(distStart, distEnd) <= proxPx) {
                    const chosen =
                      distStart < distEnd
                        ? "start"
                        : distEnd < distStart
                          ? "end"
                          : cutterActiveHandle;
                    cutterDragTargetRef.current = chosen;
                    setCutterActiveHandle(chosen);
                    setCutterDragTarget(chosen);
                    applyCutterDragClientX(e.clientX);
                    return;
                  }

                  const ratio = Math.max(0, Math.min(1, relX / Math.max(1, rect.width)));
                  const clickSec = Math.round(ratio * safeDur * 100) / 100;
                  cutterDragTargetRef.current = "playhead";
                  cutterTrimStateRef.current.currentTime = clickSec;
                  setCurrentTime(clickSec);
                  setCutterDragTarget("playhead");
                }}
              >
                {/* Selection Shaded Band */}
                <div
                  className="absolute top-0 bottom-0 pointer-events-none"
                  style={{
                    left: `${startPct}%`,
                    width: `${Math.max(0.5, endPct - startPct)}%`,
                    backgroundColor:
                      cutterMode === "keep" ? "rgba(251, 107, 106, 0.16)" : "rgba(251, 107, 106, 0.10)",
                  }}
                />

                {/* Mirrored Audio Waveform Bars (Top + Bottom mirror like reference UI) */}
                <div className="absolute inset-0 px-1 flex flex-col justify-center gap-[1px] pointer-events-none overflow-hidden rounded-[6px]">
                  {/* Upper half */}
                  <div className="flex-1 flex items-end gap-[2px]">
                    {cutterWaveBars.map((h, idx) => {
                      const barPct = ((idx + 0.5) / cutterWaveBars.length) * 100;
                      const inSelection = barPct >= startPct && barPct <= endPct;
                      const isKept = cutterMode === "keep" ? inSelection : !inSelection;
                      return (
                        <div
                          key={`u-${idx}`}
                          className="flex-1 rounded-t-[1px] transition-colors"
                          style={{
                            height: `${h}%`,
                            backgroundColor: isKept ? "#fb6b6a" : "var(--border)",
                            opacity: isKept ? 0.95 : 0.45,
                          }}
                        />
                      );
                    })}
                  </div>
                  {/* Lower mirrored reflection */}
                  <div className="h-[34%] flex items-start gap-[2px]">
                    {cutterWaveBars.map((h, idx) => {
                      const barPct = ((idx + 0.5) / cutterWaveBars.length) * 100;
                      const inSelection = barPct >= startPct && barPct <= endPct;
                      const isKept = cutterMode === "keep" ? inSelection : !inSelection;
                      return (
                        <div
                          key={`l-${idx}`}
                          className="flex-1 rounded-b-[1px] transition-colors"
                          style={{
                            height: `${Math.max(10, Math.round(h * 0.72))}%`,
                            backgroundColor: isKept ? "#fb6b6a" : "var(--border)",
                            opacity: isKept ? 0.42 : 0.25,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Start Handle Pin (Wide 44px Touch Hit Target for Mobile & Tablet) */}
                <div
                  role="slider"
                  aria-label="Trim start handle"
                  aria-valuemin={0}
                  aria-valuemax={trimEnd}
                  aria-valuenow={trimStart}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch { }
                    cutterDragTargetRef.current = "start";
                    setCutterActiveHandle("start");
                    setCutterDragTarget("start");
                  }}
                  className={`absolute top-0 bottom-0 w-11 -translate-x-1/2 touch-none cursor-ew-resize group ${cutterActiveHandle === "start" ? "z-30" : "z-20"}`}
                  style={{ left: `${startPct}%` }}
                >
                  {cutterDragTarget === "start" && (
                    <span className="absolute -top-8 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#fb6b6a] text-white font-mono text-[10px] font-semibold shadow whitespace-nowrap pointer-events-none">
                      {formatTime(trimStart)}
                    </span>
                  )}
                  <div className="w-[2px] h-full bg-[#fb6b6a] mx-auto pointer-events-none" />
                  <div
                    className={`absolute -top-3 left-1/2 -translate-x-1/2 w-6 h-7 sm:w-5 sm:h-6 bg-[#fb6b6a] shadow-md flex items-center justify-center rounded-t-[4px] transition-transform pointer-events-none ${cutterActiveHandle === "start" ? "ring-2 ring-white/80 scale-110 sm:scale-105" : "group-hover:scale-105"
                      }`}
                    style={{ clipPath: "polygon(0 0, 100% 0, 100% 68%, 50% 100%, 0 68%)" }}
                  />
                </div>

                {/* End Handle Pin (Wide 44px Touch Hit Target for Mobile & Tablet) */}
                <div
                  role="slider"
                  aria-label="Trim end handle"
                  aria-valuemin={trimStart}
                  aria-valuemax={safeDur}
                  aria-valuenow={trimEnd}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch { }
                    cutterDragTargetRef.current = "end";
                    setCutterActiveHandle("end");
                    setCutterDragTarget("end");
                  }}
                  className={`absolute top-0 bottom-0 w-11 -translate-x-1/2 touch-none cursor-ew-resize group ${cutterActiveHandle === "end" ? "z-30" : "z-20"}`}
                  style={{ left: `${endPct}%` }}
                >
                  {cutterDragTarget === "end" && (
                    <span className="absolute -top-8 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#fb6b6a] text-white font-mono text-[10px] font-semibold shadow whitespace-nowrap pointer-events-none">
                      {formatTime(trimEnd)}
                    </span>
                  )}
                  <div className="w-[2px] h-full bg-[#fb6b6a] mx-auto pointer-events-none" />
                  <div
                    className={`absolute -top-3 left-1/2 -translate-x-1/2 w-6 h-7 sm:w-5 sm:h-6 bg-[#fb6b6a] shadow-md flex items-center justify-center rounded-t-[4px] transition-transform pointer-events-none ${cutterActiveHandle === "end" ? "ring-2 ring-white/80 scale-110 sm:scale-105" : "group-hover:scale-105"
                      }`}
                    style={{ clipPath: "polygon(0 0, 100% 0, 100% 68%, 50% 100%, 0 68%)" }}
                  />
                </div>

                {/* Playhead Line + Live Time Badge */}
                <div
                  className="absolute top-0 bottom-0 w-[1.5px] bg-[#111827] dark:bg-white z-10 pointer-events-none"
                  style={{ left: `${playheadPct}%` }}
                >
                  <span className="absolute bottom-2 left-1.5 px-1.5 py-0.5 rounded-[3px] bg-[#111827] text-white dark:bg-[var(--bg-secondary)] dark:text-[var(--text-primary)] border border-[#27272a] font-mono text-[10px] leading-none shadow-sm whitespace-nowrap">
                    {formatTime(currentTime)}
                  </span>
                </div>

                {/* Total Duration Corner Badge */}
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-[3px] bg-white/90 dark:bg-[var(--bg-card)]/90 border border-[#e5e7eb] dark:border-[var(--border)] text-[#111827] dark:text-[var(--text-primary)] font-mono text-[10px] leading-none pointer-events-none">
                  {formatTime(duration)}
                </span>
              </div>

              {/* Transport & Volume Row (matches reference UI #1) */}
              <div className="flex items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    disabled={isDecoding}
                    aria-label={isPlaying ? "Pause audio" : "Play audio"}
                    className="h-10 w-10 rounded-full bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white flex items-center justify-center shadow-sm transition-colors"
                  >
                    {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
                  </button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 rounded-full"
                    onClick={() => {
                      stopAudio();
                      setCurrentTime(cutterMode === "keep" ? trimStart : 0);
                    }}
                    title="Reset playhead"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {/* Volume Control */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCutterMuted((m) => !m)}
                    className="text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a] transition-colors"
                    title={cutterMuted ? "Unmute" : "Mute"}
                  >
                    {cutterMuted || cutterVolume === 0 ? (
                      <VolumeX className="h-4 w-4 text-[#fb6b6a]" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <div className="w-24">
                    <Slider
                      value={[cutterMuted ? 0 : cutterVolume]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={(v) => {
                        setCutterVolume(v[0]);
                        if (v[0] > 0 && cutterMuted) setCutterMuted(false);
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Single-Row Control Strip (Mode | Start -/+ | End -/+ | Fade In - fade - Fade Out | Output Format) */}
              <div className="flex flex-wrap items-center justify-between gap-3 py-2.5 px-3 rounded-[6px] border glass-subtle">
                {/* Mode Toggle: KEEP / REMOVE */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#6b7280] dark:text-[var(--text-muted)]">Mode:</span>
                  <div className="inline-flex rounded-full border glass-card p-0.5">
                    {(["keep", "remove"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setCutterMode(m)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase transition-colors ${cutterMode === m
                          ? "bg-[#fb6b6a] text-white"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                          }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Start: - [ input ] + */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-[#6b7280] dark:text-[var(--text-muted)]">Start:</span>
                  <div className="inline-flex items-center rounded-[4px] overflow-hidden border border-[#e5e7eb] dark:border-[var(--border)]">
                    <button
                      type="button"
                      onClick={() => nudgeHandle("start", -0.5)}
                      className="h-7 w-7 bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white text-sm font-bold flex items-center justify-center transition-colors"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      step={0.1}
                      min={0}
                      max={Math.max(0, trimEnd - minGap)}
                      value={Number(trimStart.toFixed(2))}
                      onFocus={() => setCutterActiveHandle("start")}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (!Number.isNaN(val)) {
                          const clamped = Math.max(0, Math.min(val, trimEnd - minGap));
                          setTrimStart(clamped);
                          setCurrentTime(clamped);
                        }
                      }}
                      className="w-20 h-7 px-1.5 text-center font-mono text-xs bg-white dark:bg-[var(--bg-card)] text-[#111827] dark:text-[var(--text-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => nudgeHandle("start", 0.5)}
                      className="h-7 w-7 bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white text-sm font-bold flex items-center justify-center transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* End: - [ input ] + */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-[#6b7280] dark:text-[var(--text-muted)]">End:</span>
                  <div className="inline-flex items-center rounded-[4px] overflow-hidden border border-[#e5e7eb] dark:border-[var(--border)]">
                    <button
                      type="button"
                      onClick={() => nudgeHandle("end", -0.5)}
                      className="h-7 w-7 bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white text-sm font-bold flex items-center justify-center transition-colors"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      step={0.1}
                      min={trimStart + minGap}
                      max={safeDur}
                      value={Number(trimEnd.toFixed(2))}
                      onFocus={() => setCutterActiveHandle("end")}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (!Number.isNaN(val)) {
                          const clamped = Math.min(safeDur, Math.max(val, trimStart + minGap));
                          setTrimEnd(clamped);
                        }
                      }}
                      className="w-20 h-7 px-1.5 text-center font-mono text-xs bg-white dark:bg-[var(--bg-card)] text-[#111827] dark:text-[var(--text-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => nudgeHandle("end", 0.5)}
                      className="h-7 w-7 bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white text-sm font-bold flex items-center justify-center transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Fade In (up to 5s) — fade — Fade Out (up to 5s) */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1" title="Fade In duration (up to 5s)">
                    <Switch checked={fadeIn} onCheckedChange={setFadeIn} />
                    <select
                      aria-label="Fade in duration"
                      value={fadeInDuration}
                      onChange={(e) => {
                        setFadeInDuration(Number(e.target.value));
                        setFadeIn(true);
                      }}
                      className={`h-6 px-1 rounded-[4px] border glass-card text-[11px] font-mono focus:outline-none focus:border-[#fb6b6a] ${fadeIn
                        ? "text-[#111827] dark:text-[var(--text-primary)]"
                        : "text-[#6b7280] dark:text-[var(--text-muted)] opacity-60"
                        }`}
                    >
                      {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((sec) => (
                        <option key={`fi-${sec}`} value={sec}>
                          {sec}s
                        </option>
                      ))}
                    </select>
                  </div>
                  <span className="text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                    - fade -
                  </span>
                  <div className="flex items-center gap-1" title="Fade Out duration (up to 5s)">
                    <Switch checked={fadeOut} onCheckedChange={setFadeOut} />
                    <select
                      aria-label="Fade out duration"
                      value={fadeOutDuration}
                      onChange={(e) => {
                        setFadeOutDuration(Number(e.target.value));
                        setFadeOut(true);
                      }}
                      className={`h-6 px-1 rounded-[4px] border glass-card text-[11px] font-mono focus:outline-none focus:border-[#fb6b6a] ${fadeOut
                        ? "text-[#111827] dark:text-[var(--text-primary)]"
                        : "text-[#6b7280] dark:text-[var(--text-muted)] opacity-60"
                        }`}
                    >
                      {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((sec) => (
                        <option key={`fo-${sec}`} value={sec}>
                          {sec}s
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Output Format Selector */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#6b7280] dark:text-[var(--text-muted)]">
                    Output Format
                  </span>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                    className="h-7 px-2 rounded-[4px] border glass-card text-xs font-mono uppercase text-[#111827] dark:text-[var(--text-primary)] focus:outline-none focus:border-[#fb6b6a]"
                  >
                    <option value="mp3">MP3</option>
                    <option value="wav">WAV</option>
                  </select>
                </div>
              </div>

              {/* Bottom Export Progress + Helper Text + Crop Button (matches reference UI #1) */}
              <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 pt-1">
                <div className="flex-1 w-full space-y-2">
                  {(isDecoding || isExporting) && (
                    <div className="space-y-1 max-w-md">
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                        <span>{isDecoding ? "Loading waveform..." : "Exporting audio..."}</span>
                        <span>{isDecoding ? "..." : `${cutterExportProgress}%`}</span>
                      </div>
                      <div className="w-full h-3.5 rounded-[4px] bg-[#f4f4f5] dark:bg-[var(--bg-elevated)] border border-[#e5e7eb] dark:border-[var(--border)] overflow-hidden">
                        <div
                          className="h-full bg-[#fb6b6a] transition-all duration-200 flex items-center justify-center text-[9px] font-mono font-semibold text-white"
                          style={{ width: `${isDecoding ? 45 : Math.max(10, cutterExportProgress)}%` }}
                        >
                          {!isDecoding && `${cutterExportProgress}%`}
                        </div>
                      </div>
                    </div>
                  )}
                  <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] leading-relaxed">
                    Click and drag the handles to define the part you want to {cutterMode}. Fine tune your selection using your keyboard&apos;s arrow keys or input boxes above. When you are ready, press Crop!
                  </p>
                </div>

                <Button
                  onClick={() => handleExport()}
                  disabled={isExporting || isDecoding || !file}
                  className="h-9 px-5 text-xs font-semibold shrink-0"
                >
                  {isExporting ? "Cropping..." : "Crop »"}
                </Button>
              </div>
            </div>
          );
        })()}

        {/* ========================================================================= */}
        {/* 4. CONVERTER TOOL */}
        {/* ========================================================================= */}
        {toolId === "converter" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">Output Audio Format</Label>
              <div className="grid grid-cols-5 gap-1.5 mt-1.5">
                {["mp3", "wav", "aac", "flac", "ogg"].map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={`py-1 text-xs font-mono uppercase rounded-[4px] border transition-colors ${format === fmt
                      ? "bg-[#fb6b6a] text-white border-transparent"
                      : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                      }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">Bitrate Quality</Label>
              <div className="grid grid-cols-4 gap-1.5 mt-1.5">
                {["128", "192", "256", "320"].map((br) => (
                  <button
                    key={br}
                    type="button"
                    onClick={() => setBitrate(br)}
                    className={`py-1 text-xs font-mono rounded-[4px] border transition-colors ${bitrate === br
                      ? "bg-[#fb6b6a] text-white border-transparent"
                      : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                      }`}
                  >
                    {br}k
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 5. MERGER TOOL (Song Joiner & Crossfade) */}
        {/* ========================================================================= */}
        {toolId === "merger" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  Audio Tracks to Merge ({mergeFiles.length})
                </Label>
                <span className="block text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  Add 2 or more songs to join sequentially with smooth crossfades.
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] bg-[#fb6b6a] text-white text-xs font-medium cursor-pointer hover:bg-[#ea5857] transition-colors">
                <Plus className="h-3.5 w-3.5" />
                <span>Add Track(s)</span>
                <input
                  type="file"
                  multiple
                  accept="audio/*"
                  onChange={handleAddMergeFile}
                  className="hidden"
                />
              </label>
            </div>

            {mergeFiles.length === 0 ? (
              <label className="block p-6 text-center rounded-[6px] border border-dashed border-[#d1d5db] dark:border-[var(--border)] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] cursor-pointer hover:border-[#fb6b6a] transition-colors">
                <input
                  type="file"
                  multiple
                  accept="audio/*"
                  onChange={handleAddMergeFile}
                  className="hidden"
                />
                <Layers className="h-6 w-6 text-[#6b7280] dark:text-[var(--text-muted)] mx-auto mb-1.5" />
                <span className="text-xs text-[#111827] dark:text-[var(--text-primary)] font-medium block">
                  Click or drag audio tracks here to merge
                </span>
                <span className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5 block">
                  Supports multiple MP3, WAV, AAC, FLAC files.
                </span>
              </label>
            ) : (
              <div className="space-y-2">
                {(() => {
                  let cumulativeSec = 0;
                  return mergeFiles.map((f, idx) => {
                    const dur = trackDurations[idx] || 0;
                    const startSec = cumulativeSec;
                    const endSec = dur > 0 ? startSec + dur : 0;
                    if (dur > 0) {
                      cumulativeSec = Math.max(0, endSec - crossfadeSecs);
                    }
                    return (
                      <div
                        key={`${f.name}_${idx}`}
                        className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 rounded-[6px] border glass-subtle gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="font-mono text-[10px] text-[#fb6b6a] px-1.5 py-0.5 rounded bg-[#fb6b6a]/10 font-bold shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <span className="text-xs text-[#111827] dark:text-[var(--text-primary)] font-medium truncate block">
                              {f.name}
                            </span>
                            <div className="flex items-center gap-2 text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
                              <span>{formatBytes(f.size)}</span>
                              {dur > 0 && (
                                <>
                                  <span>•</span>
                                  <span className="font-mono text-[#10b981]">⏱ {formatTime(dur)}</span>
                                  <span>•</span>
                                  <span className="font-mono text-[#38bdf8]">
                                    Timeline: {formatTime(startSec)} - {formatTime(endSec)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                          <button
                            type="button"
                            onClick={() => moveMergeFile(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 rounded text-[#6b7280] hover:text-[#fb6b6a] disabled:opacity-30 disabled:hover:text-[#6b7280] transition-colors"
                            title="Move Up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveMergeFile(idx, 1)}
                            disabled={idx === mergeFiles.length - 1}
                            className="p-1 rounded text-[#6b7280] hover:text-[#fb6b6a] disabled:opacity-30 disabled:hover:text-[#6b7280] transition-colors"
                            title="Move Down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeMergeFile(idx)}
                            className="p-1 rounded text-[#6b7280] hover:text-[#ef4444] transition-colors ml-1"
                            title="Remove track"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            )}

            {/* Crossfade Settings */}
            <div className="p-3 rounded-[6px] border glass-subtle space-y-1">
              <div className="flex items-center justify-between text-xs">
                <Label className="text-xs text-[#111827] dark:text-[var(--text-primary)]">Crossfade Overlap Duration</Label>
                <span className="font-mono text-[#fb6b6a] font-semibold">{crossfadeSecs}s</span>
              </div>
              <Slider
                value={[crossfadeSecs]}
                min={0}
                max={6}
                step={0.5}
                onValueChange={(v) => {
                  setCrossfadeSecs(v[0]);
                  setIsMerged(false);
                }}
                className="mt-1"
              />
              <span className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] block pt-0.5">
                Smoothly blends the ending of each track into the beginning of the next track.
              </span>
            </div>

            {/* Estimated Wait Time Banner */}
            {mergeFiles.length > 0 && (
              <div className="flex items-center justify-between p-3 rounded-[6px] border glass-subtle text-xs">
                <div className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 text-[#fb6b6a] shrink-0" />
                  <div>
                    <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)] block">
                      Estimated Processing Wait Time: ~{getEstimatedWaitText(mergeFiles)}
                    </span>
                    <span className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] block">
                      {mergeFiles.length} tracks ({formatBytes(mergeFiles.reduce((acc, f) => acc + f.size, 0))}) • 100% processed securely in your browser.
                    </span>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-bold text-[#fb6b6a] bg-[#fb6b6a]/10 px-2 py-0.5 rounded shrink-0">
                  {getEstimatedWaitText(mergeFiles)}
                </span>
              </div>
            )}

            {/* Live Progress & Wait Timer (Active while merging) */}
            {isMerging && (
              <div className="p-4 rounded-[6px] border border-[#fb6b6a]/40 bg-[#fb6b6a]/5 dark:bg-[var(--bg-burgundy)] space-y-3 animate-in fade-in">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 text-[#fb6b6a] animate-spin" />
                    <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                      Merging Audio Tracks in Progress...
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-[#fb6b6a] font-bold">
                    <span className="bg-white dark:bg-[var(--bg-elevated)] px-2 py-0.5 rounded border border-[#fb6b6a]/30">
                      ⏱️ Expected Wait: {getEstimatedWaitText(mergeFiles)}
                    </span>
                    <span className="bg-white dark:bg-[var(--bg-elevated)] px-2 py-0.5 rounded border border-[#fb6b6a]/30">
                      ⏳ Elapsed: {formatTime(mergeElapsedTime)}
                    </span>
                  </div>
                </div>

                <div className="w-full bg-[#e5e7eb] dark:bg-[var(--border)] h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-[#fb6b6a] h-full transition-all duration-300 rounded-full"
                    style={{ width: `${mergeProgress}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  <span className="truncate max-w-[280px] sm:max-w-md font-mono">{mergeStage}</span>
                  <span className="font-mono font-bold text-[#fb6b6a]">{mergeProgress}%</span>
                </div>
              </div>
            )}

            {/* Merged Success Panel + Interactive Merged Audio Track */}
            {isMerged && !isMerging && (
              <div className="p-4 rounded-[6px] border border-[#10b981]/40 bg-[#10b981]/5 dark:bg-[#10b981]/10 space-y-3 animate-in fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[#10b981]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                      All Tracks Merged Successfully!
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#10b981] bg-[#10b981]/15 px-2 py-0.5 rounded font-bold">
                    Total Duration: {formatTime(mergedDuration)}
                  </span>
                </div>

                {/* Interactive Merged Audio Track Waveform */}
                <div className="p-3 rounded-[6px] border glass-card space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <AudioLines className="h-3.5 w-3.5 text-[#10b981]" />
                      <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                        Merged Audio Track
                      </span>
                      <span className="text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                        ({mergeFiles.length} tracks joined)
                      </span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-[#10b981]">
                      {formatTime(currentTime)} / {formatTime(safeMergedDur)}
                    </span>
                  </div>

                  {/* Track Segment Timeline Bar */}
                  {mergedTrackSegments.length > 0 && (
                    <div className="relative h-5 w-full rounded-[4px] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] border border-[#e5e7eb] dark:border-[var(--border)] overflow-hidden flex items-center">
                      {mergedTrackSegments.map((seg) => (
                        <button
                          key={`seg-${seg.idx}`}
                          type="button"
                          onClick={() => {
                            setCurrentTime(seg.startSec);
                            playAudio(seg.startSec);
                          }}
                          title={`Jump to #${seg.idx + 1} ${seg.name} (${formatTime(seg.startSec)})`}
                          className="absolute top-0 bottom-0 flex items-center px-1.5 text-[9px] font-mono truncate border-r border-[#fb6b6a]/40 hover:bg-[#10b981]/15 transition-colors text-[#6b7280] dark:text-[var(--text-muted)]"
                          style={{
                            left: `${seg.startPct}%`,
                            width: `${Math.min(100 - seg.startPct, seg.widthPct)}%`,
                          }}
                        >
                          <span className="font-bold text-[#fb6b6a] mr-1">#{seg.idx + 1}</span>
                          <span className="truncate">{seg.name}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Scrubbable Waveform Track (Explicit height + crisp SVG bars) */}
                  <div
                    className="relative w-full rounded-[6px] border glass-subtle overflow-hidden select-none cursor-pointer touch-none"
                    style={{ height: "96px", minHeight: "96px" }}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      mergerScrubbingRef.current = true;
                      const sec = calcMergerSeekSec(e.clientX, e.currentTarget.getBoundingClientRect());
                      setCurrentTime(sec);
                    }}
                    onPointerMove={(e) => {
                      if (!mergerScrubbingRef.current) return;
                      const sec = calcMergerSeekSec(e.clientX, e.currentTarget.getBoundingClientRect());
                      setCurrentTime(sec);
                    }}
                    onPointerUp={(e) => {
                      if (!mergerScrubbingRef.current) return;
                      mergerScrubbingRef.current = false;
                      try {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      } catch { }
                      const sec = calcMergerSeekSec(e.clientX, e.currentTarget.getBoundingClientRect());
                      setCurrentTime(sec);
                      playAudio(sec);
                    }}
                    onPointerCancel={() => {
                      mergerScrubbingRef.current = false;
                    }}
                  >
                    {/* Played progress tint */}
                    <div
                      className="absolute inset-y-0 left-0 bg-[#10b981]/15 pointer-events-none"
                      style={{ width: `${mergedPlayheadPct}%` }}
                    />

                    {/* Crossfade Join Boundary Lines */}
                    {mergedTrackSegments.slice(1).map((seg) => (
                      <div
                        key={`join-${seg.idx}`}
                        className="absolute inset-y-0 w-px border-l border-dashed border-[#fb6b6a]/70 pointer-events-none"
                        style={{ left: `${seg.startPct}%` }}
                      />
                    ))}

                    {/* SVG Mirrored Waveform Bars */}
                    <svg
                      viewBox={`0 0 ${cutterWaveBars.length} 100`}
                      preserveAspectRatio="none"
                      className="block w-full h-full pointer-events-none"
                      style={{ width: "100%", height: "96px" }}
                    >
                      {cutterWaveBars.map((h, idx) => {
                        const barPct = ((idx + 0.5) / cutterWaveBars.length) * 100;
                        const isPassed = barPct <= mergedPlayheadPct;
                        const upperH = Math.max(4, h * 0.56);
                        const lowerH = Math.max(3, h * 0.26);
                        return (
                          <g key={`m-bar-${idx}`}>
                            <rect
                              x={idx + 0.18}
                              y={64 - upperH}
                              width={0.64}
                              height={upperH}
                              rx={0.2}
                              fill={isPassed ? "#10b981" : "#6b7280"}
                              fillOpacity={isPassed ? 0.95 : 0.45}
                            />
                            <rect
                              x={idx + 0.18}
                              y={66}
                              width={0.64}
                              height={lowerH}
                              rx={0.2}
                              fill={isPassed ? "#10b981" : "#6b7280"}
                              fillOpacity={isPassed ? 0.55 : 0.22}
                            />
                          </g>
                        );
                      })}
                    </svg>

                    {/* Playhead Line */}
                    <div
                      className="absolute inset-y-0 w-[2px] bg-[#fb6b6a] pointer-events-none shadow-[0_0_8px_rgba(251,107,106,0.75)]"
                      style={{ left: `calc(${mergedPlayheadPct}% - 1px)` }}
                    >
                      <span className="absolute top-1 left-1.5 px-1 py-0.5 rounded bg-[#fb6b6a] text-white font-mono text-[9px] font-bold leading-none whitespace-nowrap">
                        {formatTime(currentTime)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    <span>Click or drag anywhere on the waveform to scrub the merged track</span>
                    <span>Crossfade: {crossfadeSecs}s</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    size="sm"
                    onClick={togglePlayPause}
                    className="h-8 text-xs bg-[#10b981] hover:bg-[#059669] text-white"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5 mr-1" />
                        Pause Merged Song
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 mr-1" />
                        Play Merged Song
                      </>
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCurrentTime(0);
                      playAudio(0);
                    }}
                    className="h-8 text-xs border-[#e5e7eb] dark:border-[var(--border)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" />
                    Restart
                  </Button>
                  <div className="inline-flex items-center rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] bg-white dark:bg-[var(--bg-elevated)] p-0.5 h-8">
                    {(["mp3", "wav"] as const).map((fmtOpt) => (
                      <button
                        key={fmtOpt}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setFormat(fmtOpt)}
                        className={`px-2 h-full text-[10px] font-mono uppercase rounded-[4px] transition-colors ${format.toLowerCase() === fmtOpt
                          ? "bg-[#10b981] text-white font-bold"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-white"
                          }`}
                      >
                        {fmtOpt}
                      </button>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isExporting}
                    onClick={() => handleExport()}
                    className="h-8 text-xs border-[#10b981]/40 hover:bg-[#10b981]/10"
                  >
                    {isExporting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin text-[#10b981]" />
                        {`Encoding ${format.toLowerCase() === "wav" ? "WAV" : "MP3"}... ${exportProgress}%`}
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5 mr-1 text-[#10b981]" />
                        {`Download Merged ${format.toLowerCase() === "wav" ? "WAV" : "MP3"}`}
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* Prominent Action Button */}
            <Button
              onClick={() => executeMerge(false)}
              disabled={isMerging || mergeFiles.length < 2}
              className="w-full h-10 bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white text-xs font-semibold rounded-[6px] flex items-center justify-center gap-2 transition-all shadow-sm"
            >
              {isMerging ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Merging Tracks ({mergeProgress}%) — Please Wait...</span>
                </>
              ) : (
                <>
                  <Layers className="h-4 w-4" />
                  <span>
                    {isMerged ? "⚡ Re-Merge & Update Audio" : "⚡ Merge & Preview Audio Tracks"}
                  </span>
                </>
              )}
            </Button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 6. COMPRESS AUDIO TOOL */}
        {/* ========================================================================= */}
        {toolId === "compress" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">Target Bitrate</Label>
                <div className="grid grid-cols-4 gap-1.5 mt-1.5">
                  {["64", "96", "128", "160"].map((br) => (
                    <button
                      key={br}
                      type="button"
                      onClick={() => setCompressBitrate(br)}
                      className={`py-1 text-xs font-mono rounded-[4px] border transition-colors ${compressBitrate === br
                        ? "bg-[#fb6b6a] text-white border-transparent"
                        : "glass-subtle text-[#111827] dark:text-[var(--text-primary)]"
                        }`}
                    >
                      {br}k
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <Label className="text-xs text-[#6b7280] dark:text-[var(--text-muted)]">Compression Ratio</Label>
                  <span className="font-mono text-[#fb6b6a] font-semibold">~{compressionRatio}% smaller</span>
                </div>
                <Slider
                  value={[compressionRatio]}
                  min={20}
                  max={85}
                  step={5}
                  onValueChange={(v) => setCompressionRatio(v[0])}
                  className="mt-2"
                />
              </div>
            </div>

            <div className="p-3 rounded-[6px] border glass-subtle flex items-center justify-between text-xs">
              <div>
                <span className="text-[#6b7280] dark:text-[var(--text-muted)] block text-[10px]">Estimated Output Weight</span>
                <span className="font-mono text-sm font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  {file ? formatBytes(Math.round(file.size * (1 - compressionRatio / 100))) : "1.2 MB"}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[#6b7280] dark:text-[var(--text-muted)] block text-[10px]">Original Size</span>
                <span className="font-mono text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                  {file ? formatBytes(file.size) : "4.8 MB"}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 7. SPEED TOOL */}
        {/* ========================================================================= */}
        {toolId === "speed" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#111827] dark:text-[var(--text-primary)]">Speed Factor</span>
              <span className="font-mono text-[#fb6b6a] font-semibold">{speedVal.toFixed(2)}x</span>
            </div>
            <Slider
              value={[speedVal * 100]}
              min={50}
              max={200}
              step={5}
              onValueChange={(v) => setSpeedVal(v[0] / 100)}
            />
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2">
                <Switch checked={preservePitch} onCheckedChange={setPreservePitch} />
                <Label className="text-xs text-[#111827] dark:text-[var(--text-primary)]">Preserve Pitch</Label>
              </div>
              <div className="flex gap-1 font-mono text-[11px]">
                {[0.75, 1.0, 1.25, 1.5].map((s) => (
                  <button
                    key={s}
                    onClick={() => setSpeedVal(s)}
                    className={`px-1.5 py-0.5 rounded-[3px] border ${speedVal === s
                      ? "bg-[#fb6b6a] text-white border-transparent"
                      : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
                      }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 8. VOLUME TOOL */}
        {/* ========================================================================= */}
        {toolId === "volume" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#111827] dark:text-[var(--text-primary)]">Gain Adjustment</span>
              <span className="font-mono text-[#fb6b6a] font-semibold">
                {gainDb > 0 ? `+${gainDb} dB` : `${gainDb} dB`}
              </span>
            </div>
            <Slider
              value={[gainDb]}
              min={-20}
              max={20}
              step={1}
              onValueChange={(v) => setGainDb(v[0])}
            />
            <div className="flex items-center gap-2 pt-1">
              <Switch checked={normalize} onCheckedChange={setNormalize} />
              <Label className="text-xs text-[#111827] dark:text-[var(--text-primary)]">Peak Normalization</Label>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 9. BLANK AUDIO GENERATOR */}
        {/* ========================================================================= */}
        {toolId === "blank" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#111827] dark:text-[var(--text-primary)]">Silence Length</span>
              <span className="font-mono text-[#fb6b6a] font-semibold">{silenceDuration}s</span>
            </div>
            <Slider
              value={[silenceDuration]}
              min={1}
              max={180}
              step={1}
              onValueChange={(v) => setSilenceDuration(v[0])}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* 10. SPLIT AUDIO (PRD Section 5.2 A5) */}
        {/* ========================================================================= */}
        {toolId === "split" && (() => {
          const safeTotalDur = Math.max(1, duration);
          const minSplit = Math.min(0.5, safeTotalDur * 0.1);
          const maxSplit = Math.max(minSplit + 0.5, safeTotalDur - minSplit);
          const clampedSplit = Math.max(minSplit, Math.min(maxSplit, splitPoint));
          const splitPct = Math.max(8, Math.min(92, (clampedSplit / safeTotalDur) * 100));

          return (
            <div className="space-y-4">
              {/* Mode Switcher Tabs */}
              <div className="flex items-center gap-1.5 p-1 bg-[#f4f4f5] dark:bg-[var(--bg-elevated)] rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] text-xs">
                {[
                  { id: "point", label: "Split Point" },
                  { id: "equal", label: "Equal Parts" },
                  { id: "silence", label: "Silence Detection" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      stopAudio();
                      setSplitMode(m.id as "point" | "equal" | "silence");
                    }}
                    className={`flex-1 py-1.5 rounded-[4px] font-medium transition-colors ${splitMode === m.id
                      ? "bg-[#fb6b6a] text-white"
                      : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                      }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {splitMode === "point" ? (
                <div className="rounded-[8px] overflow-hidden glass-card">
                  {/* Top Vinyl Preview Stage + Scrub Bar */}
                  <div className="bg-[#fbfbfb] dark:bg-[var(--bg-secondary)] px-4 pt-6 pb-4 space-y-5 border-b border-[#e5e7eb] dark:border-[var(--border)]">
                    {/* Centered Vinyl Record Disc */}
                    <div className="flex justify-center">
                      <div
                        className={`relative h-32 w-32 rounded-full bg-[#18181c] border-4 border-[#27272a] shadow-lg flex items-center justify-center ${isPlaying ? "animate-[spin_6s_linear_infinite]" : ""
                          }`}
                      >
                        {/* Vinyl grooves */}
                        <div className="absolute inset-2.5 rounded-full border border-[#27272a]/80" />
                        <div className="absolute inset-5 rounded-full border border-[#27272a]/70" />
                        <div className="absolute inset-8 rounded-full border border-[#27272a]/60" />
                        {/* Coral center label */}
                        <div className="h-11 w-11 rounded-full bg-[#fb6b6a] flex items-center justify-center shadow-inner">
                          <Music className="h-5 w-5 text-white" />
                        </div>
                      </div>
                    </div>

                    {/* Inline Player Scrub Bar */}
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={isDecoding}
                        onClick={() => {
                          setSplitActiveClip(null);
                          togglePlayPause();
                        }}
                        className="h-7 w-7 rounded-full flex items-center justify-center text-[#111827] dark:text-[var(--text-primary)] hover:text-[#fb6b6a] transition-colors disabled:opacity-40 shrink-0"
                        title={isPlaying ? "Pause" : "Play"}
                      >
                        {isPlaying && splitActiveClip === null ? (
                          <Pause className="h-4 w-4 fill-current" />
                        ) : (
                          <Play className="h-4 w-4 fill-current" />
                        )}
                      </button>

                      <span className="font-mono text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] tabular-nums shrink-0">
                        {formatTime(currentTime)}
                      </span>

                      <div className="flex-1">
                        <Slider
                          value={[Math.min(safeTotalDur, Math.max(0, currentTime))]}
                          min={0}
                          max={safeTotalDur}
                          step={0.1}
                          onValueChange={(v) => {
                            const targetSec = v[0];
                            setSplitActiveClip(null);
                            setCurrentTime(targetSec);
                            if (isPlaying) playAudio(targetSec);
                          }}
                        />
                      </div>

                      <span className="font-mono text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] tabular-nums shrink-0">
                        {formatTime(duration)}
                      </span>
                    </div>
                  </div>

                  {/* Middle Split Point Slider + Floating Timestamp Pill */}
                  <div className="px-4 py-5 space-y-5 border-b border-[#e5e7eb] dark:border-[var(--border)]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#fb6b6a]">
                        Split Point
                      </span>
                      <span className="text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                        2 Clips
                      </span>
                    </div>

                    <div className="relative pt-6 pb-1">
                      {/* Floating Timestamp Bubble */}
                      <div
                        className="absolute top-0 -translate-x-1/2 pointer-events-none transition-[left] duration-75"
                        style={{ left: `${splitPct}%` }}
                      >
                        <div className="px-2.5 py-0.5 rounded-full bg-[#fb6b6a] text-white font-mono text-[11px] font-semibold shadow-sm whitespace-nowrap">
                          {formatTime(clampedSplit)}
                        </div>
                        <div className="w-0 h-0 mx-auto border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[5px] border-t-[#fb6b6a]" />
                      </div>

                      <Slider
                        value={[clampedSplit]}
                        min={minSplit}
                        max={maxSplit}
                        step={0.1}
                        onValueChange={(v) => {
                          setSplitPoint(Math.round(v[0] * 10) / 10);
                        }}
                      />
                    </div>
                  </div>

                  {/* Audio 1 & Audio 2 Clip Rows */}
                  <div className="divide-y divide-[#e5e7eb] dark:divide-[var(--border)]">
                    {[
                      {
                        idx: 0 as const,
                        label: "Audio 1:",
                        tag: "audio_1",
                        startSec: 0,
                        endSec: clampedSplit,
                      },
                      {
                        idx: 1 as const,
                        label: "Audio 2:",
                        tag: "audio_2",
                        startSec: clampedSplit,
                        endSec: safeTotalDur,
                      },
                    ].map((clip) => {
                      const isClipPlaying = isPlaying && splitActiveClip === clip.idx;
                      return (
                        <div
                          key={clip.label}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 hover:bg-[#fbfbfb] dark:hover:bg-[var(--bg-elevated)]/70 transition-colors"
                        >
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-semibold text-[#fb6b6a]">
                              {clip.label}
                            </span>
                            <span className="font-mono text-[#111827] dark:text-[var(--text-primary)] tabular-nums">
                              {formatTime(clip.startSec)} - {formatTime(clip.endSec)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isDecoding || isExporting || !decodedBuffer}
                              onClick={() =>
                                handleSplitSingleDownload(clip.startSec, clip.endSec, "mp3", clip.tag)
                              }
                              title={`Download ${clip.label.replace(":", "")} as MP3`}
                              className="h-7 px-2.5 text-[11px] font-mono border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a] hover:text-[#fb6b6a]"
                            >
                              <Download className="h-3 w-3 mr-1" />
                              MP3
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isDecoding || isExporting || !decodedBuffer}
                              onClick={() =>
                                handleSplitSingleDownload(clip.startSec, clip.endSec, "wav", clip.tag)
                              }
                              title={`Download ${clip.label.replace(":", "")} as WAV`}
                              className="h-7 px-2.5 text-[11px] font-mono border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a] hover:text-[#fb6b6a]"
                            >
                              <Download className="h-3 w-3 mr-1" />
                              WAV
                            </Button>
                            <Button
                              size="sm"
                              disabled={isDecoding || !decodedBuffer}
                              onClick={() => {
                                if (isClipPlaying) {
                                  stopAudio();
                                } else {
                                  setCurrentTime(clip.startSec);
                                  playAudio(clip.startSec, clip.idx);
                                }
                              }}
                              className="h-7 px-5 rounded-full bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white text-xs font-semibold"
                            >
                              {isClipPlaying ? "Pause" : "Play"}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : splitMode === "equal" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#111827] dark:text-[var(--text-primary)]">Number of Equal Segments</span>
                    <span className="font-mono text-[#fb6b6a] font-semibold">{equalParts} Parts (~{(duration / equalParts).toFixed(1)}s each)</span>
                  </div>
                  <Slider
                    value={[equalParts]}
                    min={2}
                    max={16}
                    step={1}
                    onValueChange={(v) => setEqualParts(v[0])}
                  />
                  {/* Visual Segment Timeline */}
                  <div className="flex gap-1 pt-1">
                    {Array.from({ length: equalParts }).map((_, idx) => (
                      <div
                        key={idx}
                        className="flex-1 py-1 text-center rounded-[3px] border glass-subtle text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]"
                      >
                        Part {idx + 1}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#111827] dark:text-[var(--text-primary)]">Silence Threshold</span>
                    <span className="font-mono text-[#fb6b6a] font-semibold">{silenceThresholdDb} dB</span>
                  </div>
                  <Slider
                    value={[silenceThresholdDb]}
                    min={-60}
                    max={-20}
                    step={1}
                    onValueChange={(v) => setSilenceThresholdDb(v[0])}
                  />
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-[#111827] dark:text-[var(--text-primary)]">Min Silence Duration</span>
                    <span className="font-mono text-[#fb6b6a] font-semibold">{silenceMinSeconds}s</span>
                  </div>
                  <Slider
                    value={[silenceMinSeconds * 10]}
                    min={2}
                    max={20}
                    step={1}
                    onValueChange={(v) => setSilenceMinSeconds(v[0] / 10)}
                  />
                </div>
              )}

              {/* All Download Options: Format, Quality, Individual MP3/WAV & ZIP */}
              <div className="p-3 rounded-[6px] border glass-subtle space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs">
                    <FolderArchive className="h-3.5 w-3.5 text-[#fb6b6a] shrink-0" />
                    <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                      Download Split Tracks
                    </span>
                    {isExporting && (
                      <span className="font-mono text-[11px] text-[#fb6b6a] font-semibold">
                        Encoding... {exportProgress}%
                      </span>
                    )}
                  </div>

                  {/* Output Format & Bitrate Options (used for ZIP archive) */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center rounded-[5px] border glass-card p-0.5 h-7">
                      {(["mp3", "wav"] as const).map((fmtOpt) => (
                        <button
                          key={`split-fmt-${fmtOpt}`}
                          type="button"
                          disabled={isExporting}
                          onClick={() => setFormat(fmtOpt)}
                          className={`px-2 h-full text-[10px] font-mono uppercase rounded-[3px] transition-colors ${format.toLowerCase() === fmtOpt
                            ? "bg-[#fb6b6a] text-white font-bold"
                            : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-white"
                            }`}
                        >
                          {fmtOpt}
                        </button>
                      ))}
                    </div>

                    {format.toLowerCase() !== "wav" && (
                      <div className="inline-flex items-center rounded-[5px] border glass-card p-0.5 h-7">
                        {["128", "192", "320"].map((kbpsOpt) => (
                          <button
                            key={`split-kbps-${kbpsOpt}`}
                            type="button"
                            disabled={isExporting}
                            onClick={() => setBitrate(kbpsOpt)}
                            className={`px-2 h-full text-[10px] font-mono rounded-[3px] transition-colors ${bitrate === kbpsOpt
                              ? "bg-[#fb6b6a] text-white font-bold"
                              : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-white"
                              }`}
                          >
                            {kbpsOpt}k
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Download Action Buttons: Individual MP3, Individual WAV, and ZIP */}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isDecoding || isExporting || !decodedBuffer}
                    onClick={() => handleSplitDownloadAll("mp3")}
                    className="h-8 text-xs border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a] hover:text-[#fb6b6a]"
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Download All (MP3)
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isDecoding || isExporting || !decodedBuffer}
                    onClick={() => handleSplitDownloadAll("wav")}
                    className="h-8 text-xs border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a] hover:text-[#fb6b6a]"
                  >
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Download All (WAV)
                  </Button>
                  <Button
                    size="sm"
                    disabled={isDecoding || isExporting || !decodedBuffer}
                    onClick={() => handleExport()}
                    className="h-8 text-xs bg-[#fb6b6a] hover:bg-[#ea5857] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white"
                  >
                    <FolderArchive className="h-3.5 w-3.5 mr-1.5" />
                    {`Download ZIP (${format.toLowerCase() === "wav" ? "WAV" : "MP3"})`}
                  </Button>
                </div>

                <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  Download individual clips in MP3 or WAV, export all clips at once, or bundle every split track into a single ZIP archive.
                </p>
              </div>
            </div>
          );
        })()}

        {/* ========================================================================= */}
        {/* 11. MIX AUDIO (PRD Section 5.2 A7) */}
        {/* ========================================================================= */}
        {toolId === "mix" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)]">Multi-Track Overlays</span>
              <label className="cursor-pointer">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border glass-subtle text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a] transition-colors">
                  <Plus className="h-3 w-3 text-[#fb6b6a]" />
                  Add Track Layer
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setMixTracks((prev) => [
                        ...prev,
                        {
                          id: `trk_${Date.now()}`,
                          name: f.name,
                          file: f,
                          volume: 75,
                          offset: 0,
                          muted: false,
                          solo: false,
                        },
                      ]);
                    }
                  }}
                />
              </label>
            </div>

            <div className="space-y-2">
              {mixTracks.map((trk, idx) => (
                <div
                  key={trk.id}
                  className="p-3 rounded-[6px] border glass-subtle space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <Music className="h-3.5 w-3.5 text-[#fb6b6a]" />
                      <span className="font-medium text-[#111827] dark:text-[var(--text-primary)] truncate max-w-[180px] sm:max-w-xs">
                        {trk.file ? trk.file.name : trk.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setMixTracks((prev) =>
                            prev.map((t, i) => (i === idx ? { ...t, muted: !t.muted } : t))
                          )
                        }
                        className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono border ${trk.muted
                          ? "bg-red-500 text-white border-transparent"
                          : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
                          }`}
                      >
                        Mute
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMixTracks((prev) =>
                            prev.map((t, i) => (i === idx ? { ...t, solo: !t.solo } : { ...t, solo: false }))
                          )
                        }
                        className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono border ${trk.solo
                          ? "bg-[#38bdf8] text-white border-transparent"
                          : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
                          }`}
                      >
                        Solo
                      </button>
                      {mixTracks.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setMixTracks((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[#6b7280] hover:text-red-500 transition-colors ml-1"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#6b7280] dark:text-[var(--text-muted)]">Volume Level</span>
                        <span className="font-mono text-[#fb6b6a]">{trk.volume}%</span>
                      </div>
                      <Slider
                        value={[trk.volume]}
                        min={0}
                        max={150}
                        step={1}
                        onValueChange={(v) =>
                          setMixTracks((prev) =>
                            prev.map((t, i) => (i === idx ? { ...t, volume: v[0] } : t))
                          )
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px]">
                        <span className="text-[#6b7280] dark:text-[var(--text-muted)]">Time Offset</span>
                        <span className="font-mono text-[#fb6b6a]">{trk.offset.toFixed(1)}s</span>
                      </div>
                      <Slider
                        value={[trk.offset * 10]}
                        min={0}
                        max={100}
                        step={1}
                        onValueChange={(v) =>
                          setMixTracks((prev) =>
                            prev.map((t, i) => (i === idx ? { ...t, offset: v[0] / 10 } : t))
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Player Transport Bar */}
        {toolId !== "blank" && toolId !== "cutter" && !(toolId === "split" && splitMode === "point") && (
          <div className="flex items-center justify-between pt-3 border-t border-[#e5e7eb] dark:border-[var(--border)]">
            <div className="flex items-center gap-2">
              <Button
                size="icon"
                className="h-8 w-8 rounded-[6px]"
                onClick={togglePlayPause}
                disabled={isDecoding || (toolId === "vocal-remover" && isSeparating)}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </Button>
              <Button
                size="icon"
                variant="outline"
                className="h-8 w-8 rounded-[6px]"
                onClick={() => {
                  stopAudio();
                  setCurrentTime(toolId === "cutter" ? trimStart : 0);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <span className="font-mono text-xs text-[#6b7280] dark:text-[var(--text-muted)] ml-2">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
              {isDecoding && (
                <span className="text-[11px] text-[#fb6b6a] font-mono animate-pulse ml-2">
                  Decoding audio track...
                </span>
              )}
              {!isDecoding && toolId === "vocal-remover" && isSeparating && (
                <span className="text-[11px] text-[#fb6b6a] font-mono animate-pulse ml-2">
                  Separating vocals... {separationProgress}%
                </span>
              )}
            </div>

            {toolId === "vocal-remover" && isSeparated && (
              <span className="text-[10px] font-mono text-[#10b981] flex items-center gap-1 border border-[#10b981]/30 bg-[#10b981]/10 px-2 py-0.5 rounded-[4px]">
                <CheckCircle2 className="h-3 w-3" />
                Vocal Separation Ready
                {separationEngineLabel ? ` · ${separationEngineLabel}` : ""}
              </span>
            )}
            {toolId === "merger" && isMerged && (
              <span className="text-[10px] font-mono text-[#10b981] flex items-center gap-1 border border-[#10b981]/30 bg-[#10b981]/10 px-2 py-0.5 rounded-[4px]">
                <CheckCircle2 className="h-3 w-3" />
                Merged Audio Ready
              </span>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
