"use client";

import * as React from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Download,
  Save,
  Sparkles,
  Music,
  Activity,
  Layers,
  Repeat,
  FileAudio,
  CheckCircle2,
  Mic2,
  Drum,
  Guitar,
  Piano,
  Clock,
  Zap,
  Radio,
  Sliders,
  FileText,
  Plus,
  Trash2,
  Bookmark,
  Copy,
  Check,
  Search,
  ChevronDown,
  ChevronUp,
  Loader2,
  FileDown,
} from "lucide-react";
import {
  fetchSongLyrics,
  extractId3Tags,
  isGenericAudioFilename,
  SyncedLyricLine,
} from "@/lib/audio/lyrics";
import { downloadLyricsPdf } from "@/lib/audio/lyricsPdf";
import {
  separateAudioBuffer,
  splitInstrumentalIntoSubStems,
  SeparatedStems,
} from "@/lib/audio/stemSeparator";
import type { NeuralVocalQuality } from "@/lib/audio/mdxVocalRemover";
import { Button } from "@/design-system/primitives/button";
import { Slider } from "@/design-system/primitives/slider";
import { Badge } from "@/design-system/primitives/badge";
import { Card } from "@/design-system/primitives/card";
import { Label } from "@/components/ui/label";
import {
  getAudioContext,
  decodeAudioFromFile,
  audioBufferToWav,
  audioBufferToMp3,
} from "@/lib/audio/audioContext";
import {
  transposeChord,
  TEMPO_PRESETS,
  ensurePitchShiftWorklet,
  createRealTimePitchShifter,
  pitchShiftAudioBuffer,
  type RealTimePitchShifterHandle,
} from "@/lib/audio/pitchShift";
import { useSearchParams } from "next/navigation";
import {
  saveProject,
  getProject,
  getToolActiveProjectId,
  type StoredProject,
} from "@/lib/storage/indexeddb";
import { analytics } from "@/lib/analytics/tracker";
import { formatTime, formatBytes } from "@/lib/utils";
import { zipSync } from "fflate";

interface StemTrack {
  id: string;
  name: string;
  iconType: "vocals" | "drums" | "bass" | "other" | "guitar";
  color: string;
  volume: number;
  muted: boolean;
  solo: boolean;
  waveformSeed: number;
}

interface Marker {
  id: string;
  time: number;
  label: string;
}

interface ChordItem {
  time: number;
  chord: string;
}

// Key List
const KEYS = [
  "C Major", "C# Major", "D Major", "Eb Major", "E Major", "F Major",
  "F# Major", "G Major", "Ab Major", "A Major", "Bb Major", "B Major",
  "A Minor", "Bb Minor", "B Minor", "C Minor", "C# Minor", "D Minor",
  "Eb Minor", "E Minor", "F Minor", "F# Minor", "G Minor", "Ab Minor",
];

/**
 * Resolves the clean pre-separated AudioBuffer for a stem id
 */
function pickStemBuffer(stems: SeparatedStems, stemId: string, isTwoStem: boolean): AudioBuffer {
  if (stemId === "vocals") return stems.vocals;
  if (isTwoStem) return stems.instrumental;
  if (stemId === "bass") return stems.bass || stems.instrumental;
  if (stemId === "drums") return stems.drums || stems.instrumental;
  if (stemId === "guitar") return stems.guitar || stems.instrumental;
  return stems.other || stems.instrumental;
}

/**
 * Renders an isolated stem offline using STFT spectral separation (zero instrument/vocal bleed)
 */
async function renderStemOffline(
  buffer: AudioBuffer,
  stemId: string,
  preSeparated?: SeparatedStems | null,
  pitchSemitones = 0
): Promise<AudioBuffer> {
  const stems =
    preSeparated ||
    (await separateAudioBuffer(buffer, {
      mode: stemId === "vocals" ? "2stem" : "5stem",
    }));

  let outBuf: AudioBuffer;
  if (stemId === "vocals") {
    outBuf = stems.vocals;
  } else {
    if (!stems.drums || !stems.bass || !stems.other || !stems.guitar) {
      const sub = await splitInstrumentalIntoSubStems(stems.instrumental);
      stems.drums = sub.drums;
      stems.bass = sub.bass;
      stems.guitar = sub.guitar;
      stems.other = sub.other;
    }
    outBuf = pickStemBuffer(stems, stemId, false);
  }

  return pitchSemitones !== 0 ? pitchShiftAudioBuffer(outBuf, pitchSemitones) : outBuf;
}

/**
 * Renders a full multi-track mix offline with active volume levels and mutes/solos
 * Uses clean STFT separated stem buffers for 1:1 preview-to-export parity.
 */
async function renderMixOffline(
  buffer: AudioBuffer,
  activeStems: { id: string; volume: number }[],
  masterVol = 1.0,
  preSeparated?: SeparatedStems | null,
  pitchSemitones = 0
): Promise<AudioBuffer> {
  const isTwoStem = activeStems.length <= 2;
  const stems =
    preSeparated ||
    (await separateAudioBuffer(buffer, {
      mode: isTwoStem ? "2stem" : "5stem",
    }));

  if (!isTwoStem && (!stems.drums || !stems.bass || !stems.other || !stems.guitar)) {
    const sub = await splitInstrumentalIntoSubStems(stems.instrumental);
    stems.drums = sub.drums;
    stems.bass = sub.bass;
    stems.guitar = sub.guitar;
    stems.other = sub.other;
  }

  const offlineCtx = new OfflineAudioContext(
    buffer.numberOfChannels,
    buffer.length,
    buffer.sampleRate
  );

  const masterGain = offlineCtx.createGain();
  masterGain.gain.setValueAtTime(masterVol, 0);
  masterGain.connect(offlineCtx.destination);

  for (const item of activeStems) {
    if (item.volume <= 0) continue;
    const stemBuf = pickStemBuffer(stems, item.id, isTwoStem);
    const src = offlineCtx.createBufferSource();
    src.buffer = stemBuf;
    const stemGain = offlineCtx.createGain();
    stemGain.gain.setValueAtTime(item.volume, 0);
    src.connect(stemGain);
    stemGain.connect(masterGain);
    src.start(0);
  }

  const rendered = await offlineCtx.startRendering();
  return pitchSemitones !== 0 ? pitchShiftAudioBuffer(rendered, pitchSemitones) : rendered;
}

export default function StemStudio() {
  const [file, setFile] = React.useState<File | null>(null);
  const [stemMode, setStemMode] = React.useState<2 | 4 | 5>(4);
  const [aiQuality, setAiQuality] = React.useState<NeuralVocalQuality>("fast");
  const aiQualityRef = React.useRef<NeuralVocalQuality>("fast");
  aiQualityRef.current = aiQuality;
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [processStage, setProcessStage] = React.useState("");
  const [hasSeparated, setHasSeparated] = React.useState(false);
  const [separationEngineLabel, setSeparationEngineLabel] = React.useState<string | null>(null);

  // Stems configuration
  const [stems, setStems] = React.useState<StemTrack[]>([
    { id: "vocals", name: "Vocals", iconType: "vocals", color: "#fb6b6a", volume: 0, muted: false, solo: false, waveformSeed: 1.1 },
    { id: "drums", name: "Drums", iconType: "drums", color: "#38bdf8", volume: 0.8, muted: false, solo: false, waveformSeed: 2.3 },
    { id: "bass", name: "Bass", iconType: "bass", color: "#a855f7", volume: 0.75, muted: false, solo: false, waveformSeed: 3.7 },
    { id: "other", name: "Other / Melodic", iconType: "other", color: "#10b981", volume: 0.8, muted: false, solo: false, waveformSeed: 4.2 },
  ]);
  const stemsRef = React.useRef(stems);
  stemsRef.current = stems;

  // Playback state
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(180);
  const [masterVolume, setMasterVolume] = React.useState(0.9);
  const [pitchSemitones, setPitchSemitones] = React.useState(0);
  const [tempoRate, setTempoRate] = React.useState(1.0);

  // Decoded Audio & Real Waveform State
  const [decodedBuffer, setDecodedBuffer] = React.useState<AudioBuffer | null>(null);
  const [isDecoding, setIsDecoding] = React.useState(false);
  const [waveformPeaks, setWaveformPeaks] = React.useState<number[]>([]);

  // Web Audio Playback Graph References
  const activeSourceRef = React.useRef<AudioBufferSourceNode | null>(null);
  const activeSourcesRef = React.useRef<AudioBufferSourceNode[]>([]);
  const separatedStemsRef = React.useRef<SeparatedStems | null>(null);
  const separatedForBufferRef = React.useRef<AudioBuffer | null>(null);
  const separationAbortRef = React.useRef<AbortController | null>(null);
  const isPlayingRef = React.useRef(false);
  isPlayingRef.current = isPlaying;
  const currentTimeRef = React.useRef(0);
  currentTimeRef.current = currentTime;
  const masterGainRef = React.useRef<GainNode | null>(null);
  const stemGainsRef = React.useRef<Map<string, GainNode>>(new Map());
  const playbackStartTimeRef = React.useRef<number>(0);
  const playbackStartOffsetRef = React.useRef<number>(0);
  const pitchShifterRef = React.useRef<RealTimePitchShifterHandle | null>(null);
  const playTokenRef = React.useRef<number>(0);
  const pitchSemitonesRef = React.useRef<number>(pitchSemitones);
  pitchSemitonesRef.current = pitchSemitones;

  // Audio Playback Engine stopAudio
  const stopAudio = React.useCallback(() => {
    playTokenRef.current += 1;
    for (const src of activeSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {}
    }
    activeSourcesRef.current = [];
    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.onended = null;
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch {}
      activeSourceRef.current = null;
    }
    if (pitchShifterRef.current) {
      pitchShifterRef.current.dispose();
      pitchShifterRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  // Smart Practice Tools
  const [baseKeyIndex, setBaseKeyIndex] = React.useState(12); // "A Minor"
  const [bpm, setBpm] = React.useState(124);
  const [metronomeActive, setMetronomeActive] = React.useState(false);
  const [countInActive, setCountInActive] = React.useState(false);
  const [countdownBeat, setCountdownBeat] = React.useState<number | null>(null);
  const [lastTapTime, setLastTapTime] = React.useState<number>(0);
  const [tapCount, setTapCount] = React.useState<number>(0);

  // A-B Loop & Markers (PRD M8)
  const [loopActive, setLoopActive] = React.useState(false);
  const [loopA, setLoopA] = React.useState(16);
  const [loopB, setLoopB] = React.useState(48);
  const [markers, setMarkers] = React.useState<Marker[]>([
    { id: "m1", time: 0, label: "Intro" },
    { id: "m2", time: 16, label: "Verse 1" },
    { id: "m3", time: 48, label: "Chorus" },
    { id: "m4", time: 80, label: "Bridge" },
    { id: "m5", time: 112, label: "Outro" },
  ]);

  // Lyrics and Manual Project Notes (PRD M9)
  const [songNotes, setSongNotes] = React.useState<string>("");
  const [showLyricsPanel, setShowLyricsPanel] = React.useState(true);
  const [lyricsCopied, setLyricsCopied] = React.useState(false);
  const [isFetchingLyrics, setIsFetchingLyrics] = React.useState(false);
  const [lyricsSearchInput, setLyricsSearchInput] = React.useState("");
  const [syncedLyrics, setSyncedLyrics] = React.useState<SyncedLyricLine[]>([]);
  const [lyricsTrackInfo, setLyricsTrackInfo] = React.useState<{ title: string; artist: string } | null>(null);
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

      // Skip network calls on unlabelled WhatsApp/trimmed filenames if no embedded ID3/M4A/OGG tags exist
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

  // Detected Chords
  const [detectedChords, setDetectedChords] = React.useState<ChordItem[]>([
    { time: 0, chord: "Am" },
    { time: 8, chord: "F" },
    { time: 16, chord: "C" },
    { time: 24, chord: "G" },
    { time: 32, chord: "Am" },
    { time: 40, chord: "F" },
    { time: 48, chord: "C" },
    { time: 56, chord: "G" },
    { time: 64, chord: "Dm" },
    { time: 72, chord: "Am" },
    { time: 80, chord: "F" },
    { time: 88, chord: "G" },
  ]);

  // Export dropdown & state
  const [isExporting, setIsExporting] = React.useState(false);
  const [savedSuccess, setSavedSuccess] = React.useState(false);

  // IndexedDB Auto-Persistence & Restoration
  const searchParams = useSearchParams();
  const queryProjectId = searchParams.get("projectId");
  const isNewQuery = searchParams.get("new") === "1";
  const currentProjectIdRef = React.useRef<string | null>(null);
  const [isRestoring, setIsRestoring] = React.useState(false);
  const autoSaveTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  // Helper to persist current session to IndexedDB
  const saveProjectToDb = React.useCallback(async (
    customFile?: File,
    customStems?: StemTrack[],
    customHasSeparated?: boolean,
    customPeaks?: number[]
  ) => {
    const targetFile = customFile || file;
    if (!targetFile && !decodedBuffer) return;

    const id = currentProjectIdRef.current || `stems_${Date.now()}`;
    currentProjectIdRef.current = id;
    try {
      sessionStorage.setItem("edito_last_active_project_id", id);
      localStorage.removeItem("edito_last_active_project_id");
    } catch {}

    const currentSt = customStems || stemsRef.current;
    const isSep = customHasSeparated !== undefined ? customHasSeparated : hasSeparated;
    const peaks = (customPeaks && customPeaks.length > 0) ? customPeaks : waveformPeaks;
    const projectTitle = targetFile?.name ? targetFile.name.replace(/\.[^/.]+$/, "") : "Stem Session " + new Date().toLocaleDateString();

    const proj: StoredProject = {
      id,
      type: "stems",
      category: "audio",
      toolName: "Stem Separator",
      route: "/stems",
      title: projectTitle,
      updatedAt: Date.now(),
      sizeBytes: targetFile?.size || (decodedBuffer ? decodedBuffer.length * 4 : 8 * 1024 * 1024),
      audioBlob: targetFile || undefined,
      audioFileName: targetFile?.name || `${projectTitle}.mp3`,
      audioFileType: targetFile?.type || "audio/mpeg",
      state: {
        toolId: "stems",
        stemMode,
        bpm,
        pitch: pitchSemitones,
        tempo: tempoRate,
        loopA,
        loopB,
        chords: detectedChords,
        markers,
        notes: songNotes,
        stems: currentSt.map((s) => ({
          id: s.id,
          name: s.name,
          volume: s.volume,
          muted: s.muted,
          solo: s.solo,
          color: s.color,
          iconType: s.iconType,
          waveformSeed: s.waveformSeed,
        })),
        waveformPeaks: peaks,
        hasSeparated: isSep,
        duration,
      },
    };

    await saveProject(proj);
  }, [file, decodedBuffer, hasSeparated, waveformPeaks, stemMode, bpm, pitchSemitones, tempoRate, loopA, loopB, detectedChords, markers, songNotes, duration]);

  const queueAutoSave = React.useCallback(() => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      saveProjectToDb();
    }, 1200);
  }, [saveProjectToDb]);

  const handleResetSession = React.useCallback(() => {
    stopAudio();
    separationAbortRef.current?.abort();
    separatedStemsRef.current = null;
    separatedForBufferRef.current = null;
    setFile(null);
    setDecodedBuffer(null);
    setWaveformPeaks([]);
    setHasSeparated(false);
    setSeparationEngineLabel(null);
    setCurrentTime(0);
    setPitchSemitones(0);
    setTempoRate(1.0);
    currentProjectIdRef.current = null;
    try {
      sessionStorage.removeItem("edito_last_active_project_id");
      localStorage.removeItem("edito_last_active_project_id");
    } catch {}
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [stopAudio]);

  // Restore Project from IndexedDB on page load / page refresh / ?projectId=...
  React.useEffect(() => {
    let isMounted = true;
    if (isNewQuery) {
      handleResetSession();
      return;
    }

    const restoreSession = async () => {
      let targetId = queryProjectId || getToolActiveProjectId("stems");
      if (!targetId) {
        try {
          targetId = sessionStorage.getItem("edito_last_active_project_id");
        } catch {}
      }
      if (!targetId) return;

      try {
        setIsRestoring(true);
        const saved = await getProject(targetId);
        if (!saved || !isMounted) {
          setIsRestoring(false);
          return;
        }

        currentProjectIdRef.current = saved.id;

        // 1. Restore metadata & studio state
        if (saved.state) {
          if (saved.state.pitch !== undefined) setPitchSemitones(saved.state.pitch);
          if (saved.state.tempo !== undefined) setTempoRate(saved.state.tempo);
          if (saved.state.loopA !== undefined) setLoopA(saved.state.loopA);
          if (saved.state.loopB !== undefined) setLoopB(saved.state.loopB);
          if (saved.state.chords) setDetectedChords(saved.state.chords);
          if (saved.state.markers) {
            setMarkers(
              saved.state.markers.map((m, idx) => ({
                id: (m as any).id || `m_${idx}`,
                time: m.time,
                label: m.label,
              }))
            );
          }
          if (saved.state.notes && !saved.state.notes.includes("Lost in the rhythm")) {
            setSongNotes(saved.state.notes);
          } else {
            setSongNotes("");
          }
          if (saved.state.stemMode) setStemMode(saved.state.stemMode);
          if (saved.state.bpm) setBpm(saved.state.bpm);
          if (saved.state.hasSeparated) setHasSeparated(true);
          if (saved.state.waveformPeaks && saved.state.waveformPeaks.length === 64) {
            setWaveformPeaks(saved.state.waveformPeaks);
          }
          if (saved.state.stems && saved.state.stems.length > 0) {
            const restoredStems: StemTrack[] = saved.state.stems.map((s) => ({
              id: s.id,
              name: s.name,
              iconType: (s.iconType as any) || (s.id as any) || "other",
              color: s.color || (s.id === "vocals" ? "#fb6b6a" : s.id === "drums" ? "#38bdf8" : s.id === "bass" ? "#a855f7" : "#10b981"),
              volume: s.volume !== undefined ? s.volume : 0.8,
              muted: !!s.muted,
              solo: !!s.solo,
              waveformSeed: s.waveformSeed || 1.5,
            }));
            setStems(restoredStems);
            stemsRef.current = restoredStems;
          }
        }

        // 2. Restore audio file & decode buffer
        if (saved.audioBlob && saved.audioBlob.size > 0) {
          const reconstructedFile = new File(
            [saved.audioBlob],
            saved.audioFileName || `${saved.title}.mp3`,
            { type: saved.audioFileType || saved.audioBlob.type || "audio/mpeg" }
          );

          const buf = await decodeAudioFromFile(reconstructedFile);
          if (isMounted) {
            setFile(reconstructedFile);
            setDecodedBuffer(buf);
            setDuration(buf.duration);
            setLyricsSearchInput(reconstructedFile.name.replace(/\.[^/.]+$/, ""));
            if (!saved.state?.notes || saved.state.notes.includes("Lost in the rhythm")) {
              handleLyricsSearch(reconstructedFile.name, reconstructedFile);
            }
            if (!saved.state?.waveformPeaks || saved.state.waveformPeaks.length !== 64) {
              const channel = buf.getChannelData(0);
              const blockSize = Math.floor(channel.length / 64);
              const peaks: number[] = [];
              for (let i = 0; i < 64; i++) {
                let sum = 0;
                const start = i * blockSize;
                const end = start + blockSize;
                for (let j = start; j < end; j += 4) {
                  sum += channel[j] * channel[j];
                }
                peaks.push(Math.sqrt(sum / (blockSize / 4)));
              }
              const maxPeak = Math.max(...peaks, 0.001);
              const normalized = peaks.map((p) => Math.min(100, Math.max(14, Math.round((p / maxPeak) * 95))));
              setWaveformPeaks(normalized);
            }
          }
        }
      } catch (err) {
        console.warn("StemStudio cleared undecodable cached session:", err);
        try {
          if (sessionStorage.getItem("edito_last_active_project_id") === targetId) {
            sessionStorage.removeItem("edito_last_active_project_id");
          }
          localStorage.removeItem("edito_last_active_project_id");
        } catch {}
      } finally {
        if (isMounted) setIsRestoring(false);
      }
    };

    restoreSession();
    return () => {
      isMounted = false;
    };
  }, [queryProjectId, isNewQuery, handleResetSession]);

  React.useEffect(() => {
    return () => {
      separationAbortRef.current?.abort();
      stopAudio();
    };
  }, [stopAudio]);

  // Auto-save changes on pitch, tempo, loops, chords, markers, notes
  const hasMountedRef = React.useRef(false);
  React.useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (isRestoring || !file) return;
    queueAutoSave();
  }, [pitchSemitones, tempoRate, loopA, loopB, detectedChords, markers, songNotes, file, isRestoring, queueAutoSave]);

  // Audible Web Audio Metronome Click Sound
  const playMetronomeClick = React.useCallback((isAccent: boolean) => {
    try {
      const ctx = getAudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(isAccent ? 1200 : 800, ctx.currentTime);
      gain.gain.setValueAtTime(0.25 * masterVolume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    } catch (e) {
      // Audio context may not be ready before user gesture
    }
  }, [masterVolume]);

  const updateStemGains = React.useCallback((currentStems: StemTrack[]) => {
    const hasSolo = currentStems.some((s) => s.solo);
    const ctx = getAudioContext();
    currentStems.forEach((stem) => {
      const g = stemGainsRef.current.get(stem.id);
      if (g) {
        try {
          const target = hasSolo ? (stem.solo ? stem.volume : 0) : (stem.muted ? 0 : stem.volume);
          g.gain.cancelScheduledValues(ctx.currentTime);
          g.gain.setTargetAtTime(target, ctx.currentTime, 0.015);
        } catch {}
      }
    });
  }, []);

  // Preload AudioWorklet pitch shifter when decoded audio is ready
  React.useEffect(() => {
    if (decodedBuffer && typeof window !== "undefined") {
      try {
        ensurePitchShiftWorklet(getAudioContext());
      } catch {}
    }
  }, [decodedBuffer]);

  const playAudio = React.useCallback(async (offsetSec?: number) => {
    if (!decodedBuffer) {
      setIsPlaying(true);
      return;
    }
    stopAudio();
    const myToken = ++playTokenRef.current;

    try {
      const ctx = getAudioContext();
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      if (myToken !== playTokenRef.current) return;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime);
      masterGain.connect(ctx.destination);
      masterGainRef.current = masterGain;

      const pitchShifter = await createRealTimePitchShifter(ctx, pitchSemitonesRef.current);
      if (myToken !== playTokenRef.current) {
        pitchShifter.dispose();
        return;
      }
      pitchShifter.output.connect(masterGain);
      pitchShifterRef.current = pitchShifter;

      const currentSec = offsetSec !== undefined ? offsetSec : currentTime;
      const safeOffset = Math.max(0, Math.min(currentSec, decodedBuffer.duration - 0.05));
      // Playback speed strictly tracks tempoRate ONLY; pitch transposition runs independently via AudioWorklet
      const effectiveRate = Math.max(0.25, Math.min(4, tempoRate));

      // Multi-Stem DSP Routing Engine (Vocals, Drums, Bass, Melodic/Other)
      stemGainsRef.current.clear();
      const currentStems = stemsRef.current;
      const hasSolo = currentStems.some((s) => s.solo);
      const isTwoStem = currentStems.length <= 2;
      const preSep = separatedStemsRef.current;

      if (preSep) {
        // Sample-locked multi-stem playback from pre-separated STFT buffers (zero bleed!)
        const scheduleTime = ctx.currentTime + 0.015;
        const createdSources: AudioBufferSourceNode[] = [];

        currentStems.forEach((stem, idx) => {
          const stemBuf = pickStemBuffer(preSep, stem.id, isTwoStem);
          const src = ctx.createBufferSource();
          src.buffer = stemBuf;
          src.playbackRate.setValueAtTime(effectiveRate, ctx.currentTime);

          const stemGain = ctx.createGain();
          const targetVol = hasSolo ? (stem.solo ? stem.volume : 0) : (stem.muted ? 0 : stem.volume);
          stemGain.gain.setValueAtTime(targetVol, ctx.currentTime);
          stemGainsRef.current.set(stem.id, stemGain);

          src.connect(stemGain);
          stemGain.connect(pitchShifter.input);
          src.start(scheduleTime, safeOffset);
          createdSources.push(src);

          if (idx === 0) {
            src.onended = () => {
              if (activeSourceRef.current === src) {
                activeSourcesRef.current = [];
                activeSourceRef.current = null;
                setIsPlaying(false);
              }
            };
          }
        });

        activeSourcesRef.current = createdSources;
        activeSourceRef.current = createdSources[0] || null;
        playbackStartTimeRef.current = scheduleTime;
        playbackStartOffsetRef.current = safeOffset;
        setIsPlaying(true);
        return;
      }

      // Interim fallback while initial STFT separation finishes
      const source = ctx.createBufferSource();
      source.buffer = decodedBuffer;
      source.playbackRate.setValueAtTime(effectiveRate, ctx.currentTime);

      const isStereo = decodedBuffer.numberOfChannels >= 2;
      let vocalNode: AudioNode;
      let bgBusNode: AudioNode;

      if (isStereo) {
        const splitter = ctx.createChannelSplitter(2);
        source.connect(splitter);

        const midSum = ctx.createGain();
        const midL = ctx.createGain();
        midL.gain.setValueAtTime(0.5, ctx.currentTime);
        const midR = ctx.createGain();
        midR.gain.setValueAtTime(0.5, ctx.currentTime);
        splitter.connect(midL, 0);
        splitter.connect(midR, 1);
        midL.connect(midSum);
        midR.connect(midSum);

        const vocalHp = ctx.createBiquadFilter();
        vocalHp.type = "highpass";
        vocalHp.frequency.setValueAtTime(180, ctx.currentTime);
        const vocalLp = ctx.createBiquadFilter();
        vocalLp.type = "lowpass";
        vocalLp.frequency.setValueAtTime(4200, ctx.currentTime);
        midSum.connect(vocalHp);
        vocalHp.connect(vocalLp);
        vocalNode = vocalLp;

        const invR = ctx.createGain();
        invR.gain.setValueAtTime(-1.0, ctx.currentTime);
        splitter.connect(invR, 1);
        const sideL = ctx.createGain();
        splitter.connect(sideL, 0);
        invR.connect(sideL);

        const invL = ctx.createGain();
        invL.gain.setValueAtTime(-1.0, ctx.currentTime);
        splitter.connect(invL, 0);
        const sideR = ctx.createGain();
        splitter.connect(sideR, 1);
        invL.connect(sideR);

        const sideMerger = ctx.createChannelMerger(2);
        sideL.connect(sideMerger, 0, 0);
        sideR.connect(sideMerger, 0, 1);
        const sideProcessed = ctx.createGain();
        sideProcessed.gain.setValueAtTime(1.15, ctx.currentTime);
        sideMerger.connect(sideProcessed);

        const bassLp = ctx.createBiquadFilter();
        bassLp.type = "lowpass";
        bassLp.frequency.setValueAtTime(85, ctx.currentTime);
        midSum.connect(bassLp);

        const finalBgBus = ctx.createGain();
        sideProcessed.connect(finalBgBus);
        bassLp.connect(finalBgBus);
        bgBusNode = finalBgBus;
      } else {
        const vocalHp = ctx.createBiquadFilter();
        vocalHp.type = "highpass";
        vocalHp.frequency.setValueAtTime(180, ctx.currentTime);
        const vocalLp = ctx.createBiquadFilter();
        vocalLp.type = "lowpass";
        vocalLp.frequency.setValueAtTime(4200, ctx.currentTime);
        source.connect(vocalHp);
        vocalHp.connect(vocalLp);
        vocalNode = vocalLp;
        bgBusNode = source;
      }

      currentStems.forEach((stem) => {
        const stemGain = ctx.createGain();
        const targetVol = hasSolo ? (stem.solo ? stem.volume : 0) : (stem.muted ? 0 : stem.volume);
        stemGain.gain.setValueAtTime(targetVol, ctx.currentTime);
        stemGainsRef.current.set(stem.id, stemGain);

        if (stem.id === "vocals") {
          vocalNode.connect(stemGain);
        } else if (isTwoStem) {
          bgBusNode.connect(stemGain);
        } else if (stem.id === "bass") {
          const bassLp = ctx.createBiquadFilter();
          bassLp.type = "lowpass";
          bassLp.frequency.setValueAtTime(220, ctx.currentTime);
          bgBusNode.connect(bassLp);
          bassLp.connect(stemGain);
        } else if (stem.id === "drums") {
          const drumHp = ctx.createBiquadFilter();
          drumHp.type = "highpass";
          drumHp.frequency.setValueAtTime(2500, ctx.currentTime);
          bgBusNode.connect(drumHp);
          drumHp.connect(stemGain);
        } else {
          const otherHp = ctx.createBiquadFilter();
          otherHp.type = "highpass";
          otherHp.frequency.setValueAtTime(220, ctx.currentTime);
          bgBusNode.connect(otherHp);
          otherHp.connect(stemGain);
        }
        stemGain.connect(pitchShifter.input);
      });

      source.start(0, safeOffset);
      activeSourceRef.current = source;
      activeSourcesRef.current = [source];
      playbackStartTimeRef.current = ctx.currentTime;
      playbackStartOffsetRef.current = safeOffset;

      source.onended = () => {
        if (activeSourceRef.current === source) {
          activeSourceRef.current = null;
          activeSourcesRef.current = [];
          setIsPlaying(false);
        }
      };
      setIsPlaying(true);
    } catch (e) {
      console.error("Audio playback error:", e);
      setIsPlaying(true);
    }
  }, [decodedBuffer, masterVolume, tempoRate, currentTime, stopAudio]);

  const seekTo = React.useCallback((targetTime: number) => {
    const clamped = Math.max(0, Math.min(targetTime, duration));
    setCurrentTime(clamped);
    if (isPlaying) {
      playAudio(clamped);
    }
  }, [duration, isPlaying, playAudio]);

  // Master volume real-time sync
  React.useEffect(() => {
    if (masterGainRef.current) {
      try {
        masterGainRef.current.gain.setTargetAtTime(masterVolume, getAudioContext().currentTime, 0.02);
      } catch {}
    }
  }, [masterVolume]);

  // Live Pitch-only & Tempo-only real-time sync (changing Song Key never changes speed)
  React.useEffect(() => {
    if (pitchShifterRef.current) {
      pitchShifterRef.current.setSemitones(pitchSemitones);
    }
    const effectiveRate = Math.max(0.25, Math.min(4, tempoRate));
    const now = getAudioContext().currentTime;
    for (const src of activeSourcesRef.current) {
      try {
        src.playbackRate.setTargetAtTime(effectiveRate, now, 0.02);
      } catch {}
    }
    if (activeSourceRef.current && activeSourcesRef.current.length === 0) {
      try {
        activeSourceRef.current.playbackRate.setTargetAtTime(effectiveRate, now, 0.02);
      } catch {}
    }
  }, [pitchSemitones, tempoRate]);

  // Playback timer & Metronome Sync Loop (throttled UI sync ~13fps without restarting rAF on every frame)
  React.useEffect(() => {
    let animId: number;
    let lastBeat = -1;
    let lastUiSync = 0;

    if (isPlaying) {
      const secondsPerBeat = 60 / (bpm * tempoRate);

      const tick = (nowMs: number) => {
        let nextTime: number;
        if (decodedBuffer) {
          const ctx = getAudioContext();
          const effectiveRate = Math.max(0.25, Math.min(4, tempoRate));
          const elapsed = Math.max(0, ctx.currentTime - playbackStartTimeRef.current) * effectiveRate;
          nextTime = playbackStartOffsetRef.current + elapsed;
        } else {
          nextTime = currentTimeRef.current + 0.016 * tempoRate;
          currentTimeRef.current = nextTime;
        }

        // Loop handling
        if (loopActive && nextTime >= loopB) {
          seekTo(loopA);
          return;
        }

        if (nextTime >= duration) {
          stopAudio();
          setCurrentTime(0);
          return;
        }

        // Metronome beat trigger
        if (metronomeActive) {
          const currentBeat = Math.floor(nextTime / secondsPerBeat);
          if (currentBeat !== lastBeat) {
            lastBeat = currentBeat;
            playMetronomeClick(currentBeat % 4 === 0);
          }
        }

        if (nowMs - lastUiSync >= 75) {
          lastUiSync = nowMs;
          setCurrentTime(nextTime);
        }
        animId = requestAnimationFrame(tick);
      };
      animId = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, duration, tempoRate, loopActive, loopA, loopB, metronomeActive, bpm, playMetronomeClick, decodedBuffer, seekTo, stopAudio]);

  // Handle Play toggle with optional Count-In
  const handleTogglePlay = () => {
    if (isPlaying) {
      stopAudio();
      setCountdownBeat(null);
      return;
    }
    if (isProcessing || isDecoding) return;

    if (countInActive && currentTime === 0) {
      setCountdownBeat(1);
      playMetronomeClick(true);
      const beatMs = (60 / bpm) * 1000;

      setTimeout(() => {
        setCountdownBeat(2);
        playMetronomeClick(false);
      }, beatMs);

      setTimeout(() => {
        setCountdownBeat(3);
        playMetronomeClick(false);
      }, beatMs * 2);

      setTimeout(() => {
        setCountdownBeat(4);
        playMetronomeClick(false);
      }, beatMs * 3);

      setTimeout(() => {
        setCountdownBeat(null);
        playAudio(0);
      }, beatMs * 4);
    } else {
      playAudio(currentTime >= duration ? 0 : currentTime);
    }
  };

  // Tap Tempo calculation
  const handleTapTempo = () => {
    const now = performance.now();
    if (lastTapTime && now - lastTapTime < 2500) {
      const diffSecs = (now - lastTapTime) / 1000;
      const calculatedBpm = Math.round(60 / diffSecs);
      if (calculatedBpm >= 40 && calculatedBpm <= 240) {
        setBpm(calculatedBpm);
        setTapCount((prev) => prev + 1);
      }
    } else {
      setTapCount(1);
    }
    setLastTapTime(now);
  };

  const buildStemTracks = React.useCallback((mode: 2 | 4 | 5): StemTrack[] => {
    if (mode === 2) {
      return [
        { id: "vocals", name: "Vocals", iconType: "vocals", color: "#fb6b6a", volume: 0, muted: false, solo: false, waveformSeed: 1.1 },
        { id: "other", name: "Instrumental / Music", iconType: "other", color: "#10b981", volume: 0.8, muted: false, solo: false, waveformSeed: 3.5 },
      ];
    }
    if (mode === 5) {
      return [
        { id: "vocals", name: "Vocals", iconType: "vocals", color: "#fb6b6a", volume: 0, muted: false, solo: false, waveformSeed: 1.1 },
        { id: "drums", name: "Drums", iconType: "drums", color: "#38bdf8", volume: 0.8, muted: false, solo: false, waveformSeed: 2.3 },
        { id: "bass", name: "Bass", iconType: "bass", color: "#a855f7", volume: 0.75, muted: false, solo: false, waveformSeed: 3.7 },
        { id: "guitar", name: "Guitar", iconType: "guitar", color: "#f59e0b", volume: 0.8, muted: false, solo: false, waveformSeed: 4.8 },
        { id: "other", name: "Other / Keys", iconType: "other", color: "#10b981", volume: 0.75, muted: false, solo: false, waveformSeed: 5.2 },
      ];
    }
    return [
      { id: "vocals", name: "Vocals", iconType: "vocals", color: "#fb6b6a", volume: 0, muted: false, solo: false, waveformSeed: 1.1 },
      { id: "drums", name: "Drums", iconType: "drums", color: "#38bdf8", volume: 0.8, muted: false, solo: false, waveformSeed: 2.3 },
      { id: "bass", name: "Bass", iconType: "bass", color: "#a855f7", volume: 0.75, muted: false, solo: false, waveformSeed: 3.7 },
      { id: "other", name: "Other / Melodic", iconType: "other", color: "#10b981", volume: 0.8, muted: false, solo: false, waveformSeed: 4.2 },
    ];
  }, []);

  const fileRef = React.useRef<File | null>(null);
  fileRef.current = file;
  const playAudioRef = React.useRef<((offsetSec?: number) => void) | null>(null);
  playAudioRef.current = playAudio;
  const saveProjectToDbRef = React.useRef(saveProjectToDb);
  saveProjectToDbRef.current = saveProjectToDb;

  const runRealSeparation = React.useCallback(async (
    targetBuf: AudioBuffer,
    mode: 2 | 4 | 5,
    resetTrackLayout: boolean,
    qualityOverride?: NeuralVocalQuality
  ) => {
    const activeQuality = qualityOverride ?? aiQualityRef.current;
    separationAbortRef.current?.abort();
    const controller = new AbortController();
    separationAbortRef.current = controller;

    // Mark targetBuf as claimed immediately so concurrent effects / lyrics fetches never abort & restart it
    separatedForBufferRef.current = targetBuf;
    setIsProcessing(true);
    setSeparationEngineLabel(null);
    setProgress(5);
    setProcessStage(
      activeQuality === "fast"
        ? "Initializing Fast Neural AI stem separator..."
        : "Initializing Kim Vocal 2 Studio AI separator..."
    );

    try {
      let result: SeparatedStems;
      const existing =
        !qualityOverride && separatedStemsRef.current && separatedForBufferRef.current === targetBuf
          ? separatedStemsRef.current
          : null;

      if (existing) {
        if (mode !== 2 && (!existing.drums || !existing.bass || !existing.other || !existing.guitar)) {
          setProgress(75);
          setProcessStage("Separating clean instrumental into Drums, Bass, Guitar & Other...");
          const sub = await splitInstrumentalIntoSubStems(existing.instrumental);
          result = { ...existing, ...sub };
        } else {
          result = existing;
        }
      } else {
        result = await separateAudioBuffer(targetBuf, {
          mode: mode === 2 ? "2stem" : mode === 5 ? "5stem" : "4stem",
          preferAi: true,
          aiQuality: activeQuality,
          signal: controller.signal,
          onProgress: (pct, stage) => {
            if (controller.signal.aborted) return;
            setProgress(Math.max(4, Math.min(99, pct)));
            setProcessStage(stage);
          },
        });
      }

      if (controller.signal.aborted) return;

      separatedStemsRef.current = result;
      setSeparationEngineLabel(
        result.engine === "ai-mdx"
          ? result.modelLabel || `AI MDX (${(result.provider || "wasm").toUpperCase()})`
          : "Spectral DSP"
      );
      setProgress(100);
      setProcessStage(
        result.engine === "ai-mdx"
          ? "Neural AI separation complete! Clean vocals & individual stems ready."
          : "Separation complete! Individual clean stem tracks ready."
      );

      let nextStems = stemsRef.current;
      if (resetTrackLayout) {
        nextStems = buildStemTracks(mode);
        setStems(nextStems);
        stemsRef.current = nextStems;
      }

      setHasSeparated(true);
      setIsProcessing(false);
      analytics.track({
        action: "tool_process",
        tool: "stem-separator",
        category: "audio",
        metadata: { stemMode: mode },
      });
      await saveProjectToDbRef.current(fileRef.current || undefined, nextStems, true);

      if (isPlayingRef.current) {
        playAudioRef.current?.(currentTimeRef.current);
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        console.error("Stem separation error:", err);
        separatedForBufferRef.current = null;
        setIsProcessing(false);
      }
    }
  }, [buildStemTracks]);

  // Automatically isolate clean Vocals & Instrument stems when decodedBuffer loads or restores
  React.useEffect(() => {
    if (decodedBuffer && separatedForBufferRef.current !== decodedBuffer) {
      runRealSeparation(decodedBuffer, stemMode, false);
    }
  }, [decodedBuffer, stemMode, runRealSeparation]);

  const handleStartSeparation = async () => {
    if (!decodedBuffer) {
      const nextStems = buildStemTracks(stemMode);
      setStems(nextStems);
      stemsRef.current = nextStems;
      setHasSeparated(true);
      return;
    }
    await runRealSeparation(decodedBuffer, stemMode, true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      stopAudio();
      separationAbortRef.current?.abort();
      separatedStemsRef.current = null;
      separatedForBufferRef.current = null;
      setFile(f);
      setSongNotes("");
      setSyncedLyrics([]);
      setLyricsTrackInfo(null);
      setLyricsData(null);
      setLyricsNotFoundNotice(false);
      setIsDecoding(true);
      setHasSeparated(false);
      setSeparationEngineLabel(null);

      const newId = `stems_${Date.now()}`;
      currentProjectIdRef.current = newId;
      try {
        sessionStorage.setItem("edito_last_active_project_id", newId);
        localStorage.removeItem("edito_last_active_project_id");
      } catch {}
      void saveProjectToDb(f, stems, false, []);

      try {
        const buf = await decodeAudioFromFile(f);
        setDecodedBuffer(buf);
        setDuration(buf.duration);
        setCurrentTime(0);
        setLyricsSearchInput(f.name.replace(/\.[^/.]+$/, ""));
        handleLyricsSearch(f.name, f);

        // Extract 64 real normalized waveform peaks from the uploaded audio track
        const channel = buf.getChannelData(0);
        const blockSize = Math.floor(channel.length / 64);
        const peaks: number[] = [];
        for (let i = 0; i < 64; i++) {
          let sum = 0;
          const start = i * blockSize;
          const end = start + blockSize;
          for (let j = start; j < end; j += 4) {
            sum += channel[j] * channel[j];
          }
          peaks.push(Math.sqrt(sum / (blockSize / 4)));
        }
        const maxPeak = Math.max(...peaks, 0.001);
        const normalized = peaks.map((p) => Math.min(100, Math.max(14, Math.round((p / maxPeak) * 95))));
        setWaveformPeaks(normalized);

        await saveProjectToDb(f, stems, false, normalized);
      } catch (err) {
        console.error("Audio decoding error:", err);
      } finally {
        setIsDecoding(false);
      }
    }
  };

  const toggleStemMute = (id: string) => {
    setStems((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, muted: !s.muted } : s));
      stemsRef.current = next;
      updateStemGains(next);
      return next;
    });
    queueAutoSave();
  };

  const toggleStemSolo = (id: string) => {
    setStems((prev) => {
      const isCurrentSolo = prev.find((s) => s.id === id)?.solo;
      const next = prev.map((s) => ({
        ...s,
        solo: s.id === id ? !isCurrentSolo : false,
      }));
      stemsRef.current = next;
      updateStemGains(next);
      return next;
    });
    queueAutoSave();
  };

  const setStemVolume = (id: string, vol: number) => {
    setStems((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, volume: vol } : s));
      stemsRef.current = next;
      updateStemGains(next);
      return next;
    });
    queueAutoSave();
  };

  const handleSaveToStudio = async () => {
    await saveProjectToDb();
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  // Multi-Stem Export Engine
  const handleExportOption = async (option: "mix" | "karaoke" | "drumless" | "acapella" | "zip" | string) => {
    setIsExporting(true);

    try {
      const ctx = getAudioContext();
      const sourceBuf = decodedBuffer || ctx.createBuffer(2, 44100 * Math.min(duration, 300), 44100);
      const songBaseName = file?.name.replace(/\.[^/.]+$/, "") || "song";
      const currentStems = stemsRef.current;

      if (!separatedStemsRef.current && decodedBuffer) {
        separatedStemsRef.current = await separateAudioBuffer(decodedBuffer, {
          mode: currentStems.length <= 2 ? "2stem" : "5stem",
          aiQuality: aiQualityRef.current,
        });
        separatedForBufferRef.current = decodedBuffer;
      }
      const preSep = separatedStemsRef.current;

      if (option === "zip") {
        // Build ZIP package containing each individual stem WAV file rendered via clean STFT DSP
        const zipData: Record<string, Uint8Array> = {};
        for (const stem of currentStems) {
          const renderedBuf = await renderStemOffline(sourceBuf, stem.id, preSep, pitchSemitones);
          const wavBlob = audioBufferToWav(renderedBuf);
          const arrayBuf = await wavBlob.arrayBuffer();
          zipData[`${songBaseName}_${stem.name.toLowerCase().replace(/[^a-z0-9]/g, "_")}.wav`] = new Uint8Array(arrayBuf);
        }

        const zipped = zipSync(zipData);
        const zipBlob = new Blob([zipped.buffer as ArrayBuffer], { type: "application/zip" });
        const url = URL.createObjectURL(zipBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${songBaseName}_Stems.zip`;
        a.click();
        URL.revokeObjectURL(url);
      } else if (option === "karaoke") {
        // Karaoke: Everything except Vocals
        const karaokeStems = currentStems.map((s) => ({
          id: s.id,
          volume: s.id === "vocals" ? 0 : s.volume,
        }));
        const rendered = await renderMixOffline(sourceBuf, karaokeStems, masterVolume, preSep, pitchSemitones);
        const wavBlob = audioBufferToWav(rendered);
        const url = URL.createObjectURL(wavBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${songBaseName}_Karaoke_NoVocals.wav`;
        a.click();
        URL.revokeObjectURL(url);
      } else if (option === "drumless") {
        // Drumless: Everything except Drums
        const drumlessStems = currentStems.map((s) => ({
          id: s.id,
          volume: s.id === "drums" ? 0 : s.volume,
        }));
        const rendered = await renderMixOffline(sourceBuf, drumlessStems, masterVolume, preSep, pitchSemitones);
        const wavBlob = audioBufferToWav(rendered);
        const url = URL.createObjectURL(wavBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${songBaseName}_Drumless_Track.wav`;
        a.click();
        URL.revokeObjectURL(url);
      } else if (option === "acapella") {
        // Acapella: Isolated vocals
        const rendered = await renderStemOffline(sourceBuf, "vocals", preSep, pitchSemitones);
        const wavBlob = audioBufferToWav(rendered);
        const url = URL.createObjectURL(wavBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${songBaseName}_Acapella_Vocals.wav`;
        a.click();
        URL.revokeObjectURL(url);
      } else if (option.startsWith("single_")) {
        const targetStemName = option.replace("single_", "").toLowerCase();
        const foundStem = currentStems.find((s) => s.name.toLowerCase() === targetStemName || s.id.toLowerCase() === targetStemName) || currentStems[0];
        const rendered = await renderStemOffline(sourceBuf, foundStem.id, preSep, pitchSemitones);
        const wavBlob = audioBufferToWav(rendered);
        const url = URL.createObjectURL(wavBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${songBaseName}_${foundStem.name}.wav`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        // Custom mix with active volume, solo, and mute states
        const hasSolo = currentStems.some((s) => s.solo);
        const mixStems = currentStems.map((s) => {
          let vol = 0;
          if (hasSolo) vol = s.solo ? s.volume : 0;
          else vol = s.muted ? 0 : s.volume;
          return { id: s.id, volume: vol };
        });
        const rendered = await renderMixOffline(sourceBuf, mixStems, masterVolume, preSep, pitchSemitones);
        const wavBlob = audioBufferToWav(rendered);
        const url = URL.createObjectURL(wavBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${songBaseName}_mix.wav`;
        a.click();
        URL.revokeObjectURL(url);
      }
      analytics.track({
        action: "tool_export",
        tool: "stem-separator",
        category: "audio",
        metadata: { option },
      });
    } catch (err) {
      console.error(err);
    } finally {
      setIsExporting(false);
    }
  };

  // Current active key calculation
  const currentKeyName = React.useMemo(() => {
    const rawIdx = (baseKeyIndex + pitchSemitones + 24) % KEYS.length;
    return KEYS[rawIdx];
  }, [baseKeyIndex, pitchSemitones]);

  const activeChordObj = detectedChords
    .slice()
    .reverse()
    .find((c) => currentTime >= c.time) || detectedChords[0];
  const activeChord = activeChordObj
    ? transposeChord(activeChordObj.chord, pitchSemitones)
    : "Am";

  const renderStemIcon = (type: StemTrack["iconType"]) => {
    switch (type) {
      case "vocals": return <Mic2 className="h-4 w-4" />;
      case "drums": return <Drum className="h-4 w-4" />;
      case "bass": return <Guitar className="h-4 w-4" />;
      case "guitar": return <Guitar className="h-4 w-4" />;
      default: return <Piano className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-4">
      {/* ========================================================================= */}
      {/* 1. TOP CONTROL BAR: UPLOAD, KEY, BPM, METRONOME, COUNT-IN */}
      {/* ========================================================================= */}
      <Card className="p-4 glass-card">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
          <label className="flex-1 w-full flex items-center justify-between p-2.5 rounded-[6px] border border-dashed border-[#d1d5db] dark:border-[var(--border)] hover:border-[#fb6b6a] dark:hover:border-[var(--bg-maroon)] bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] cursor-pointer transition-colors">
            <div className="flex items-center gap-2.5">
              <div className="h-7 w-7 rounded-[4px] bg-[#fb6b6a]/10 text-[#fb6b6a] flex items-center justify-center">
                <FileAudio className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] truncate max-w-[240px] sm:max-w-md">
                    {isRestoring
                      ? "Restoring session from browser storage..."
                      : file
                      ? file.name
                      : "Select or drag any song (Audio / Video)"}
                  </span>
                  {file && !isRestoring && (
                    <span className="hidden sm:inline-flex items-center text-[10px] text-emerald-500 font-medium">
                      <CheckCircle2 className="h-2.5 w-2.5 mr-0.5" />
                      Auto-Saved
                    </span>
                  )}
                </div>
                <span className="block text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  {isRestoring
                    ? "Loading waveform peaks & stem states..."
                    : isDecoding
                    ? "Decoding audio track into Web Audio memory..."
                    : file
                    ? `${formatBytes(file.size)} • ${decodedBuffer ? `${formatTime(duration)} • Ready to Play & Edit` : "Ready for stem separation"}`
                    : "MP3, WAV, AAC, FLAC, M4A, MP4 • 100% Client-Side"}
                </span>
              </div>
            </div>
            <Badge variant="outline" className="hidden sm:inline-flex text-[10px]">
              Local Only
            </Badge>
            <input
              type="file"
              accept="audio/*,video/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          <div className="flex items-center gap-2 w-full lg:w-auto justify-end flex-wrap">
            {/* AI Speed / Precision toggle */}
            <div className="flex items-center p-0.5 rounded-[6px] border glass-subtle" title="Fast AI is ~3x faster; Studio AI uses Kim Vocal 2 for ultra-clean acapellas">
              <button
                type="button"
                onClick={() => {
                  if (aiQuality !== "fast") {
                    setAiQuality("fast");
                    aiQualityRef.current = "fast";
                    if (decodedBuffer) {
                      separatedStemsRef.current = null;
                      void runRealSeparation(decodedBuffer, stemMode, false, "fast");
                    }
                  }
                }}
                className={`px-2 py-1 text-[11px] font-medium rounded-[4px] transition-colors ${
                  aiQuality === "fast" ? "bg-[#fb6b6a] text-white" : "text-[#6b7280] dark:text-[var(--text-muted)]"
                }`}
              >
                Fast AI
              </button>
              <button
                type="button"
                onClick={() => {
                  if (aiQuality !== "studio") {
                    setAiQuality("studio");
                    aiQualityRef.current = "studio";
                    if (decodedBuffer) {
                      separatedStemsRef.current = null;
                      void runRealSeparation(decodedBuffer, stemMode, false, "studio");
                    }
                  }
                }}
                className={`px-2 py-1 text-[11px] font-medium rounded-[4px] transition-colors ${
                  aiQuality === "studio" ? "bg-[#fb6b6a] text-white" : "text-[#6b7280] dark:text-[var(--text-muted)]"
                }`}
              >
                Studio AI
              </button>
            </div>

            {/* Stem mode selector (2, 4, 5 stems) */}
            <div className="flex items-center p-0.5 rounded-[6px] border glass-subtle">
              <button
                type="button"
                onClick={() => setStemMode(2)}
                className={`px-2.5 py-1 text-xs font-medium rounded-[4px] transition-colors ${
                  stemMode === 2 ? "bg-[#fb6b6a] text-white" : "text-[#6b7280] dark:text-[var(--text-muted)]"
                }`}
              >
                2 Stems
              </button>
              <button
                type="button"
                onClick={() => setStemMode(4)}
                className={`px-2.5 py-1 text-xs font-medium rounded-[4px] transition-colors ${
                  stemMode === 4 ? "bg-[#fb6b6a] text-white" : "text-[#6b7280] dark:text-[var(--text-muted)]"
                }`}
              >
                4 Stems
              </button>
              <button
                type="button"
                onClick={() => setStemMode(5)}
                className={`px-2.5 py-1 text-xs font-medium rounded-[4px] transition-colors ${
                  stemMode === 5 ? "bg-[#fb6b6a] text-white" : "text-[#6b7280] dark:text-[var(--text-muted)]"
                }`}
              >
                5 Stems
              </button>
            </div>

            <Button
              disabled={isProcessing}
              onClick={handleStartSeparation}
              className="h-8 px-4 text-xs font-semibold"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1" />
              {isProcessing ? "Separating..." : "Separate Stems"}
            </Button>
          </div>
        </div>

        {/* Processing Progress Bar */}
        {isProcessing && (
          <div className="mt-4 pt-3 border-t border-[#e5e7eb] dark:border-[var(--border)]">
            <div className="flex items-center justify-between text-[11px] mb-1.5 font-mono">
              <span className="text-[#fb6b6a] flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 animate-spin" />
                {processStage}
              </span>
              <span className="text-[#6b7280] dark:text-[var(--text-muted)] font-semibold">{progress}%</span>
            </div>
            <div className="w-full h-1.5 bg-[#e5e7eb] dark:bg-[var(--border)] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#fb6b6a] transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Quick Metric Ribbons: Key, BPM, Metronome, Count-In */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t border-[#e5e7eb] dark:border-[var(--border)]">
          {/* 1. Song Key */}
          <div className="p-2 rounded-[6px] border glass-subtle flex items-center justify-between">
            <div>
              <span className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] block">Song Key</span>
              <span className="font-mono text-xs font-bold text-[#fb6b6a]">{currentKeyName}</span>
            </div>
            <div className="flex gap-1 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => setPitchSemitones((p) => Math.max(-12, p - 1))}
                className="h-6 w-5 rounded border border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a]"
              >
                -
              </button>
              <button
                type="button"
                onClick={() => setPitchSemitones((p) => Math.min(12, p + 1))}
                className="h-6 w-5 rounded border border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a]"
              >
                +
              </button>
            </div>
          </div>

          {/* 2. BPM & Tap Tempo */}
          <div className="p-2 rounded-[6px] border glass-subtle flex items-center justify-between">
            <div>
              <span className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] block">Metronome Tempo</span>
              <span className="font-mono text-xs font-bold text-[#111827] dark:text-[var(--text-primary)]">{bpm} BPM</span>
            </div>
            <button
              type="button"
              onClick={handleTapTempo}
              className="px-2 py-1 text-[10px] font-mono rounded border border-[#e5e7eb] dark:border-[var(--border)] hover:bg-[#fb6b6a] hover:text-white transition-colors"
            >
              TAP
            </button>
          </div>

          {/* 3. Metronome Click */}
          <div className="p-2 rounded-[6px] border glass-subtle flex items-center justify-between">
            <div>
              <span className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] block">Smart Metronome</span>
              <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                {metronomeActive ? "Active Click" : "Muted"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMetronomeActive(!metronomeActive)}
              className={`h-6 px-2 text-[10px] font-mono rounded border transition-colors ${
                metronomeActive ? "bg-[#fb6b6a] text-white border-transparent" : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280]"
              }`}
            >
              <Clock className="h-3 w-3 inline mr-1" />
              {metronomeActive ? "ON" : "OFF"}
            </button>
          </div>

          {/* 4. Count-In */}
          <div className="p-2 rounded-[6px] border glass-subtle flex items-center justify-between">
            <div>
              <span className="text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] block">Count-In (1 Bar)</span>
              <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                {countInActive ? "1-2-3-4" : "Disabled"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCountInActive(!countInActive)}
              className={`h-6 px-2 text-[10px] font-mono rounded border transition-colors ${
                countInActive ? "bg-[#38bdf8] text-white border-transparent" : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280]"
              }`}
            >
              {countInActive ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </Card>

      {/* ========================================================================= */}
      {/* 2. MULTITRACK MIXER: DEDICATED TRACK WAVEFORMS PER STEM */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Main Stage: Multitrack Waveform Lanes (8 Cols on Desktop) */}
        <div className="lg:col-span-8 space-y-4">
          <Card className="p-4 glass-card">
            <div className="flex items-center justify-between pb-3 border-b border-[#e5e7eb] dark:border-[var(--border)] mb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#fb6b6a]" />
                <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)]">
                  Multitrack Waveform Lanes
                </span>
                <Badge variant="outline" className="text-[10px]">
                  {stems.length} Stems
                </Badge>
                {hasSeparated && separationEngineLabel && (
                  <Badge variant="outline" className="hidden sm:inline-flex text-[10px] font-mono text-[#10b981] border-[#10b981]/30 bg-[#10b981]/10">
                    {separationEngineLabel}
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-2">
                {file && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleResetSession}
                    className="h-7 text-[11px] text-[#6b7280] hover:text-[#111827] dark:text-[var(--text-muted)] dark:hover:text-[var(--text-primary)]"
                    title="Start fresh project"
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    New
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleSaveToStudio}
                  className="h-7 text-[11px]"
                >
                  {savedSuccess ? (
                    <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-500" />
                  ) : (
                    <Save className="h-3 w-3 mr-1" />
                  )}
                  {savedSuccess ? "Saved to Studio!" : "Save Mix"}
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleExportOption("mix")}
                  disabled={isExporting}
                  className="h-7 text-[11px] bg-[#fb6b6a] text-white hover:bg-[#ea5857]"
                >
                  <Download className="h-3 w-3 mr-1" />
                  Export Mix
                </Button>
              </div>
            </div>

            {/* Timeline Ruler Header strictly above Waveforms */}
            <div className="grid grid-cols-12 items-center px-1 pb-1.5 text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] select-none">
              <div className="hidden sm:block sm:col-span-4 uppercase tracking-wider font-semibold pl-1">
                Stem Controls
              </div>
              <div className="col-span-12 sm:col-span-8 flex justify-between px-2">
                <span>00:00</span>
                <span>{formatTime(duration * 0.25)}</span>
                <span>{formatTime(duration * 0.5)}</span>
                <span>{formatTime(duration * 0.75)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Individual Stem Waveform Lanes */}
            <div className="space-y-2">
              {stems.map((stem) => {
                const isSoloAny = stems.some((s) => s.solo);
                const isAudible = isSoloAny ? stem.solo : !stem.muted;
                const progressPct = Math.max(0, Math.min(100, duration > 0 ? (currentTime / duration) * 100 : 0));

                return (
                  <div
                    key={stem.id}
                    className={`rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] overflow-hidden transition-all ${
                      isAudible
                        ? "bg-[#fbfbfb] dark:bg-[var(--bg-elevated)]"
                        : "bg-[#f4f4f5]/60 dark:bg-[var(--bg-card)]/60 opacity-40"
                    }`}
                  >
                    <div className="grid grid-cols-12 items-center">
                      {/* Left: Stem Controls (4 Cols) */}
                      <div className="col-span-12 sm:col-span-4 p-2.5 border-b sm:border-b-0 sm:border-r border-[#e5e7eb] dark:border-[var(--border)] space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <div
                              className="h-6 w-6 rounded-[4px] flex items-center justify-center text-white shrink-0"
                              style={{ backgroundColor: stem.color }}
                            >
                              {renderStemIcon(stem.iconType)}
                            </div>
                            <span className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] truncate">
                              {stem.name}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleStemMute(stem.id)}
                              className={`h-5 w-5 rounded text-[10px] font-mono font-bold border transition-colors ${
                                stem.muted
                                  ? "bg-[#ef4444] text-white border-transparent"
                                  : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a]"
                              }`}
                              title={stem.muted ? "Unmute" : "Mute"}
                            >
                              M
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleStemSolo(stem.id)}
                              className={`h-5 w-5 rounded text-[10px] font-mono font-bold border transition-colors ${
                                stem.solo
                                  ? "bg-[#fb6b6a] text-white border-transparent"
                                  : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a]"
                              }`}
                              title={stem.solo ? "Unsolo" : "Solo"}
                            >
                              S
                            </button>
                            <button
                              type="button"
                              onClick={() => handleExportOption(`single_${stem.name.toLowerCase()}`)}
                              disabled={isExporting}
                              className="h-5 px-1.5 rounded text-[9px] font-mono border border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] hover:text-[#fb6b6a] hover:border-[#fb6b6a] transition-colors"
                              title="Download isolated stem WAV"
                            >
                              DL
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Slider
                            value={[stem.muted ? 0 : stem.volume * 100]}
                            min={0}
                            max={100}
                            step={1}
                            onValueChange={(val) => {
                              setStemVolume(stem.id, val[0] / 100);
                              if (val[0] > 0 && stem.muted) toggleStemMute(stem.id);
                            }}
                            className="flex-1"
                          />
                          <span className="font-mono text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] w-7 text-right">
                            {stem.muted ? "0%" : `${Math.round(stem.volume * 100)}%`}
                          </span>
                        </div>
                      </div>

                      {/* Right: Individual Stem Waveform Lane (8 Cols) - PLAYHEAD ALIGNED HERE */}
                      <div
                        className="col-span-12 sm:col-span-8 h-14 p-1.5 flex items-end gap-0.5 cursor-pointer select-none relative overflow-hidden bg-black/5 dark:bg-black/20"
                        onClick={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                          seekTo(ratio * duration);
                        }}
                      >
                        {/* Synchronized Playhead Line directly over bargraph */}
                        <div
                          className="absolute top-0 bottom-0 w-[2px] bg-[#fb6b6a] shadow-[0_0_8px_#fb6b6a] z-20 pointer-events-none"
                          style={{ left: `${progressPct}%` }}
                        />

                        {/* Loop A-B overlay strictly over bargraph */}
                        {loopActive && (
                          <div
                            className="absolute top-0 bottom-0 bg-[#fb6b6a]/15 border-x border-[#fb6b6a] z-10 pointer-events-none"
                            style={{
                              left: `${Math.max(0, Math.min(100, (loopA / duration) * 100))}%`,
                              width: `${Math.max(0, Math.min(100, ((loopB - loopA) / duration) * 100))}%`,
                            }}
                          />
                        )}

                        {/* 64 Waveform Bars */}
                        {Array.from({ length: 64 }).map((_, barIdx) => {
                          const seed = stem.waveformSeed;
                          const height = waveformPeaks.length === 64
                            ? Math.max(14, Math.min(100, Math.round(waveformPeaks[barIdx] * (0.8 + 0.3 * Math.sin(barIdx * seed)))))
                            : Math.max(
                                12,
                                Math.round(Math.sin(barIdx * 0.3 * seed) * 45 + 35 + ((barIdx * 7) % 20))
                              );
                          const isPast = (barIdx / 64) * duration <= currentTime;

                          return (
                            <div
                              key={barIdx}
                              className="flex-1 rounded-[1px] transition-colors"
                              style={{
                                height: `${height}%`,
                                backgroundColor: isPast
                                  ? stem.color
                                  : "var(--border)",
                                opacity: isAudible ? 1 : 0.25,
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Transport Bar & Master Volume */}
            <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-3 border-t border-[#e5e7eb] dark:border-[var(--border)]">
              <div className="flex items-center gap-2">
                <Button
                  size="icon"
                  disabled={!isPlaying && (isProcessing || isDecoding)}
                  className="h-8 w-8 rounded-[6px]"
                  onClick={handleTogglePlay}
                  title={isProcessing ? "Waiting for AI separation to finish..." : isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  className="h-8 w-8 rounded-[6px]"
                  onClick={() => seekTo(0)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant={loopActive ? "default" : "outline"}
                  className="h-8 text-xs"
                  onClick={() => setLoopActive(!loopActive)}
                >
                  <Repeat className="h-3 w-3 mr-1" />
                  A-B Loop ({formatTime(loopA)} - {formatTime(loopB)})
                </Button>

                {countdownBeat !== null && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#38bdf8] text-white animate-pulse font-bold">
                    Count-In: {countdownBeat}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4">
                <span className="font-mono text-xs font-semibold text-[#fb6b6a]">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
                <div className="flex items-center gap-2 w-28">
                  <Volume2 className="h-3.5 w-3.5 text-[#6b7280] dark:text-[var(--text-muted)]" />
                  <Slider
                    value={[masterVolume * 100]}
                    min={0}
                    max={100}
                    step={1}
                    onValueChange={(v) => setMasterVolume(v[0] / 100)}
                  />
                </div>
              </div>
            </div>
          </Card>

          {/* Song Notes & Rehearsal Lyrics (Directly below Multitrack Stems Panel) */}
          <Card className="p-4 glass-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1.5 whitespace-nowrap">
                  <FileText className="h-4 w-4 text-[#fb6b6a] shrink-0" />
                  Song Notes &amp; Lyrics
                </span>
                {lyricsTrackInfo && (
                  <span className="inline-flex text-[10px] font-mono text-[#fb6b6a] border border-[#fb6b6a]/30 bg-[#fb6b6a]/10 px-2 py-0.5 rounded-[3px] whitespace-nowrap">
                    {lyricsTrackInfo.title} {lyricsTrackInfo.artist ? `• ${lyricsTrackInfo.artist}` : ""}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {showLyricsPanel && syncedLyrics.length > 0 && (
                  <div className="flex rounded-[4px] border border-[#e5e7eb] dark:border-[var(--border)] p-0.5 bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] shrink-0">
                    <button
                      type="button"
                      onClick={() => setLyricsMode("karaoke")}
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] transition-colors cursor-pointer whitespace-nowrap ${
                        lyricsMode === "karaoke"
                          ? "bg-[#fb6b6a] text-white"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a]"
                      }`}
                    >
                      Karaoke Sync
                    </button>
                    <button
                      type="button"
                      onClick={() => setLyricsMode("edit")}
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] transition-colors cursor-pointer whitespace-nowrap ${
                        lyricsMode === "edit"
                          ? "bg-[#fb6b6a] text-white"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a]"
                      }`}
                    >
                      Full / Edit
                    </button>
                  </div>
                )}
                {showLyricsPanel && lyricsData?.hasHindiOption && (
                  <div className="flex rounded-[4px] border border-[#e5e7eb] dark:border-[var(--border)] p-0.5 bg-[#fbfbfb] dark:bg-[var(--bg-elevated)] shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSwitchScript("hinglish")}
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] transition-colors cursor-pointer whitespace-nowrap ${
                        lyricsScript === "hinglish"
                          ? "bg-[#fb6b6a] text-white font-medium"
                          : "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a]"
                      }`}
                    >
                      Hinglish
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchScript("hindi")}
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-[3px] transition-colors cursor-pointer whitespace-nowrap ${
                        lyricsScript === "hindi"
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
                    className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono rounded-[3px] border glass-card text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a] hover:text-[#fb6b6a] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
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
                  className="flex items-center gap-1 text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#fb6b6a] transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
                  placeholder="Type song title or artist for lyrics (e.g. 3:59 AM Divine, Kesariya, Shape of You)..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[4px] border glass-subtle text-[#111827] dark:text-[var(--text-primary)] focus:outline-none focus:border-[#fb6b6a]"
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
                  <div className="max-h-60 overflow-y-auto space-y-1 p-2 rounded-[6px] border glass-subtle">
                    {syncedLyrics.map((line, idx) => {
                      const nextTime = syncedLyrics[idx + 1]?.time ?? Infinity;
                      const isActive = currentTime >= line.time && currentTime < nextTime;
                      return (
                        <div
                          key={idx}
                          onClick={() => {
                            seekTo(line.time);
                            if (!isPlaying) {
                              playAudio(line.time);
                            }
                          }}
                          className={`px-2.5 py-1.5 rounded-[4px] cursor-pointer transition-all text-xs flex items-center justify-between ${
                            isActive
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
                    placeholder="Real song lyrics will appear here automatically, or paste your chords and rehearsal notes..."
                    rows={7}
                    className="w-full text-xs font-mono p-2.5 rounded-[6px] border glass-subtle text-[#111827] dark:text-[var(--text-primary)] focus:outline-none focus:border-[#fb6b6a] resize-y leading-relaxed"
                  />
                )}
                <div className="flex items-center justify-between text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] pt-1">
                  <span>
                    {syncedLyrics.length > 0
                      ? `${syncedLyrics.length} synchronized lines • tap line to jump`
                      : "Persisted offline in browser IndexedDB."}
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
                        const content = songNotes || syncedLyrics.map((l) => l.text).join("\n");
                        if (!content) return;
                        navigator.clipboard.writeText(content);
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
          </Card>
        </div>

        {/* ========================================================================= */}
        {/* 3. RIGHT INSPECTOR: PRACTICE SUITE & ONE-CLICK EXPORTS */}
        {/* ========================================================================= */}
        <div className="lg:col-span-4 space-y-4">
          {/* Chroma Chord Timeline Tracker */}
          <Card className="p-4 glass-card">
            <div className="flex items-center justify-between text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] mb-2">
              <span className="flex items-center gap-1.5">
                <Music className="h-3.5 w-3.5 text-[#fb6b6a]" />
                Live Chord Detection
              </span>
              <span className="text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)]">
                Auto-Synced
              </span>
            </div>
            <div className="p-3 rounded-[6px] border glass-subtle text-center">
              <span className="text-3xl font-bold font-mono text-[#fb6b6a]">
                {activeChord}
              </span>
              <span className="block text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
                Current Bar Harmony
              </span>
            </div>

            {/* Chord Timeline Blocks */}
            <div className="flex gap-1 overflow-x-auto pt-2 pb-1 text-[10px] font-mono">
              {detectedChords.slice(0, 6).map((c, i) => {
                const transposed = transposeChord(c.chord, pitchSemitones);
                const isCurrent = currentTime >= c.time && currentTime < (detectedChords[i + 1]?.time || 999);
                return (
                  <div
                    key={i}
                    className={`flex-1 min-w-[36px] py-1 text-center rounded-[3px] border ${
                      isCurrent
                        ? "bg-[#fb6b6a] text-white border-transparent"
                        : "border-[#e5e7eb] dark:border-[var(--border)] text-[#6b7280] dark:text-[var(--text-muted)]"
                    }`}
                  >
                    {transposed}
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Pitch Transpose Slider */}
          <Card className="p-4 glass-card space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#111827] dark:text-[var(--text-primary)]">
                Pitch Transposition
              </span>
              <span className="font-mono text-[#fb6b6a] font-semibold text-xs">
                {pitchSemitones > 0 ? `+${pitchSemitones}` : pitchSemitones} Semitones
              </span>
            </div>
            <Slider
              value={[pitchSemitones]}
              min={-12}
              max={12}
              step={1}
              onValueChange={(v) => setPitchSemitones(v[0])}
            />
            <div className="flex justify-between text-[10px] text-[#6b7280] dark:text-[var(--text-muted)] font-mono">
              <span>-12 ST</span>
              <button
                onClick={() => setPitchSemitones(0)}
                className="hover:text-[#fb6b6a] transition-colors"
              >
                Reset Key
              </button>
              <span>+12 ST</span>
            </div>
          </Card>

          {/* Tempo Speed Control */}
          <Card className="p-4 glass-card space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#111827] dark:text-[var(--text-primary)]">
                Tempo Speed
              </span>
              <span className="font-mono text-[#fb6b6a] font-semibold text-xs">
                {tempoRate.toFixed(2)}x
              </span>
            </div>
            <Slider
              value={[tempoRate * 100]}
              min={50}
              max={150}
              step={5}
              onValueChange={(v) => setTempoRate(v[0] / 100)}
            />
            <div className="flex items-center justify-between gap-1">
              {TEMPO_PRESETS.map((p) => (
                <button
                  key={p}
                  onClick={() => setTempoRate(p)}
                  className={`px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono transition-colors ${
                    tempoRate === p
                      ? "bg-[#fb6b6a] text-white"
                      : "bg-[#f4f4f5] dark:bg-[var(--bg-elevated)] text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-[var(--text-primary)]"
                  }`}
                >
                  {p}x
                </button>
              ))}
            </div>
          </Card>

          {/* 1-Click Export Presets */}
          <Card className="p-4 glass-card space-y-2.5">
            <Label className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] block">
              Export Presets
            </Label>
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExportOption("karaoke")}
                disabled={isExporting}
                className="text-[11px] h-8 justify-start"
              >
                <Music className="h-3 w-3 mr-1 text-[#10b981]" />
                Karaoke Track
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExportOption("drumless")}
                disabled={isExporting}
                className="text-[11px] h-8 justify-start"
              >
                <Drum className="h-3 w-3 mr-1 text-[#38bdf8]" />
                Drumless Track
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExportOption("acapella")}
                disabled={isExporting}
                className="text-[11px] h-8 justify-start"
              >
                <Mic2 className="h-3 w-3 mr-1 text-[#fb6b6a]" />
                Acapella Vocals
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => handleExportOption("zip")}
                disabled={isExporting}
                className="text-[11px] h-8 justify-start bg-[#fb6b6a] text-white hover:bg-[#ea5857]"
              >
                <Download className="h-3 w-3 mr-1" />
                All Stems (ZIP)
              </Button>
            </div>
          </Card>

          {/* Section Markers & Practice Loops (PRD Section 5.1 M8) */}
          <Card className="p-4 glass-card space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#111827] dark:text-[var(--text-primary)] flex items-center gap-1.5">
                <Bookmark className="h-3.5 w-3.5 text-[#fb6b6a]" />
                Section Markers ({markers.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  const newM: Marker = {
                    id: `m_${Date.now()}`,
                    time: Math.round(currentTime),
                    label: `Section @ ${formatTime(currentTime)}`,
                  };
                  setMarkers((prev) => [...prev, newM].sort((a, b) => a.time - b.time));
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border glass-subtle text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] hover:border-[#fb6b6a] hover:text-[#fb6b6a] transition-colors"
              >
                <Plus className="h-3 w-3 text-[#fb6b6a]" />
                Tap Marker
              </button>
            </div>

            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
              {markers.map((m, idx) => {
                const nextM = markers[idx + 1];
                const isNear = Math.abs(currentTime - m.time) < 3;
                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between p-1.5 rounded-[4px] border text-xs transition-colors ${
                      isNear
                        ? "border-[#fb6b6a] bg-[#fb6b6a]/5"
                        : "glass-subtle"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-[#fb6b6a] font-semibold">
                        {formatTime(m.time)}
                      </span>
                      <span className="font-medium text-[11px] text-[#111827] dark:text-[var(--text-primary)]">
                        {m.label}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => seekTo(m.time)}
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-[var(--bg-card)] border border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a] transition-colors"
                      >
                        Jump
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLoopA(m.time);
                          setLoopB(nextM ? nextM.time : Math.min(duration, m.time + 16));
                          setLoopActive(true);
                          seekTo(m.time);
                        }}
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-[var(--bg-card)] border border-[#e5e7eb] dark:border-[var(--border)] hover:border-[#fb6b6a] transition-colors"
                      >
                        Loop
                      </button>
                      {markers.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setMarkers((prev) => prev.filter((item) => item.id !== m.id))}
                          className="text-[#6b7280] hover:text-red-500 transition-colors ml-0.5"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
