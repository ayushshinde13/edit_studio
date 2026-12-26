"use client";

import Link from "next/link";
import {
  AudioLines,
  Sparkles,
  Video,
  Scissors,
  Wand2,
  ShieldCheck,
  ArrowRight,
  Layers,
  Mic2,
  Maximize,
  Zap,
  Lock,
  CheckCircle2,
  XCircle,
  Upload,
  Cpu,
  Download,
  Sliders,
} from "lucide-react";
import { Card } from "@/design-system/primitives/card";
import { Badge } from "@/design-system/primitives/badge";
import { Button } from "@/design-system/primitives/button";
import { ScrollReveal } from "@/components/ScrollReveal";

const MARQUEE_ITEMS = [
  "Stem Separator",
  "Vocal Remover & Karaoke",
  "Audio Merger",
  "Split Audio (MP3 / WAV / ZIP)",
  "Waveform Audio Cutter",
  "Background Remover",
  "Watermark & Object Remover",
  "Bulk Image Resizer",
  "Video Resizer (9:16 & 16:9)",
  "Video Watermark Remover",
  "Photo Canvas Editor",
];

export function OverviewShowcase() {
  const pillars = [
    {
      title: "Audio & Stem Engineering",
      desc: "All 12 audio tools & studio practice features: stem separation, vocal/karaoke removal, cutting, splitting, merging, mixing, conversion, chords, lyrics & metronome.",
      href: "/overview/audio-hub",
      cta: "Open Audio Hub Manual (All Tools)",
      isCardLink: true,
      icon: AudioLines,
      highlights: [
        "Stem Separator (2 & 4 Stems) & Vocal Remover",
        "Audio Merger, Split Audio (MP3/WAV/ZIP) & Cutter",
        "Video to Audio, Converter, Mix & Compress",
        "Speed/Tempo, Volume Booster & Blank Audio",
        "Smart Metronome, Lead-In Count-In & Live Chords",
        "Pitch Transpose (-12 to +12 st), Lyrics & Backing Tracks",
      ],
    },
    {
      title: "Creative Photo Studio",
      desc: "All 7 photo editing tools: background cutout with touch-up brush, watermark inpainting, bulk resizing with Old/New preview, collages, filters & retouching.",
      href: "/overview/creative-photo",
      cta: "Open Creative Photo Manual (All Tools)",
      isCardLink: true,
      icon: Sparkles,
      highlights: [
        "Background Cutout & Solid Backdrop Replacer",
        "Watermark & Object Remover (Inpainting + Clone)",
        "Bulk Image Resizer (50 Files, Old/New Size, PNG/ZIP)",
        "Full Photo Editor Canvas & Collage Maker",
        "Cinematic Photo Filters & Shaders",
        "Portrait Face & Skin Retouch",
      ],
    },
    {
      title: "Video Editing Suite",
      desc: "All 4 browser video tools: corner watermark & logo delogo removal, social aspect-ratio resizing (9:16, 16:9, 1:1), clip trimming, speed control & audio extraction.",
      href: "/overview/video-studio",
      cta: "Open Video Suite Manual (All Tools)",
      isCardLink: true,
      icon: Video,
      highlights: [
        "Remove Video Watermark (TikTok, Reels & Logos)",
        "Video Resizer & Aspect Ratio (9:16, 16:9, 1:1)",
        "Blurred & Solid Color Video Backdrops",
        "Video Clip Trimmer & Speed Control (0.25x–4x)",
        "Video Mute & Seekable Full-Length Exports",
        "Extract Audio from Video (MP3 & WAV)",
      ],
    },
  ];

  const stats = [
    { label: "Creative Tools", value: "20+" },
    { label: "Server Uploads", value: "0 MB" },
    { label: "Execution Engine", value: "WebGPU + WASM" },
    { label: "Account Required", value: "Free & Open" },
  ];

  const workflowSteps = [
    {
      step: "01",
      title: "Drop Media Locally",
      desc: "Open songs, photos, or videos straight from your device. Files load directly into browser memory — never uploaded to a remote server.",
      icon: Upload,
    },
    {
      step: "02",
      title: "Process in Real Time",
      desc: "EditsHub runs Web Audio DSP, ONNX WASM models, Canvas 2D shaders, and FFmpeg/WebCodecs hardware-accelerated pipelines locally.",
      icon: Cpu,
    },
    {
      step: "03",
      title: "Preview & Export Cleanly",
      desc: "Listen live on interactive waveforms, refine cutouts with touch-up brushes, and download crisp MP3, WAV, PNG, WebM, or ZIP files.",
      icon: Download,
    },
  ];

  const previewWaveform = [28, 52, 74, 42, 88, 66, 94, 58, 82, 46, 72, 90, 62, 38, 76, 54, 84, 48, 68, 34];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 md:py-12 space-y-12">
      {/* ===================================================================== */}
      {/* HERO SECTION                                                          */}
      {/* ===================================================================== */}
      <section className="relative overflow-hidden rounded-[12px] border border-[var(--border)] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] shadow-[var(--shadow)] dark:shadow-none p-6 sm:p-10 lg:p-12">
        {/* Light theme single top-right radial glow; dark theme preserves original glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 dark:hidden"
          style={{
            background: "radial-gradient(600px circle at 100% 0%, rgba(220, 74, 52, 0.07), transparent 60%)",
          }}
        />
        <div
          aria-hidden="true"
          className="hidden dark:block animate-glow-pulse pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-[#fb6b6a]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="hidden dark:block animate-glow-pulse pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-[#fb6b6a]/10 blur-3xl"
        />

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Hero Copy & About EditsHub */}
          <div className="lg:col-span-7 space-y-5">
            <div className="animate-fade-up inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] border border-[var(--border)] dark:border-[#27272a] bg-[#F1EDE4] dark:bg-[#18181c] text-[11px] font-mono text-[var(--text-body)] dark:text-[#a1a1aa]">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#15803D] dark:bg-[#10b981] opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#15803D] dark:bg-[#10b981]" />
              </span>
              <span>100% IN-BROWSER • ZERO SERVER UPLOADS • FREE FOREVER</span>
            </div>

            <h1 className="animate-fade-up animate-delay-1 text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[var(--text-primary)] dark:text-[#f4f4f5] leading-[1.12]">
              Your All-in-One Browser{" "}
              <span className="text-[var(--accent)] dark:text-[#fb6b6a]">Music &amp; Creative Studio</span>
            </h1>

            <div className="animate-fade-up animate-delay-2 space-y-2.5 max-w-xl">
              <p className="text-sm sm:text-base text-[var(--text-body)] dark:text-[#f4f4f5] font-medium leading-relaxed">
                <strong className="text-[var(--text-primary)] dark:text-[#f4f4f5]">EditsHub</strong> is a fast, privacy-first web creative suite built for musicians, podcasters, designers, and video editors — combining 20+ studio utilities in one clean workspace without queues, watermarks, or paywalls.
              </p>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] dark:text-[#a1a1aa] leading-relaxed">
                Separate song stems, isolate karaoke vocals, merge or split audio tracks, remove photo and video watermarks, cut out image backgrounds, and batch-resize media right on your own device using Web Audio, WebAssembly, and WebGPU — with zero sign-up and zero data ever leaving your browser.
              </p>
            </div>

            <div className="animate-fade-up animate-delay-3 flex flex-wrap items-center gap-3 pt-1">
              <a href="#studios">
                <Button className="relative overflow-hidden h-10 px-5 text-xs font-semibold bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] dark:bg-[#fb6b6a] dark:hover:bg-[#ea5857] text-white transition-transform duration-200 hover:-translate-y-0.5">
                  <span
                    aria-hidden="true"
                    className="animate-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                  />
                  <span className="relative">Explore Studios</span>
                  <ArrowRight className="relative h-3.5 w-3.5 ml-1.5" />
                </Button>
              </a>
              <Link href="/stems">
                <Button
                  variant="outline"
                  className="h-10 px-4 text-xs font-semibold bg-[var(--bg-card)] dark:bg-transparent border-[#DDD5C6] dark:border-[#27272a] text-[var(--text-primary)] dark:text-[#f4f4f5] hover:bg-[#FBF8F2] hover:border-[#CFC6B3] dark:hover:bg-[#18181c] dark:hover:border-[#fb6b6a] transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <AudioLines className="h-3.5 w-3.5 mr-1.5 text-[var(--accent-text)] dark:text-[#fb6b6a]" />
                  <span>Stem Separator</span>
                </Button>
              </Link>
              <Link href="/creative/remove-background">
                <Button
                  variant="outline"
                  className="h-10 px-4 text-xs font-semibold bg-[var(--bg-card)] dark:bg-transparent border-[#DDD5C6] dark:border-[#27272a] text-[var(--text-primary)] dark:text-[#f4f4f5] hover:bg-[#FBF8F2] hover:border-[#CFC6B3] dark:hover:bg-[#18181c] dark:hover:border-[#fb6b6a] transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1.5 text-[var(--accent-text)] dark:text-[#fb6b6a]" />
                  <span>Background Remover</span>
                </Button>
              </Link>
            </div>

            {/* Key Stats Strip */}
            <div className="animate-fade-up animate-delay-4 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[var(--border)] dark:border-[#27272a]">
              {stats.map((s) => (
                <div key={s.label}>
                  <div className="text-base sm:text-lg font-bold font-mono text-[var(--text-primary)] dark:text-[#f4f4f5]">
                    {s.value}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] dark:text-[#a1a1aa]">
                    {s.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Hero Floating Studio Workspace Card with Live Animated Waveform */}
          <div className="lg:col-span-5 animate-fade-up animate-delay-2">
            <div className="animate-float-slow rounded-[10px] border border-[var(--border)] dark:border-[#27272a] bg-[var(--bg-panel)] dark:bg-[#09090b] p-4 space-y-3.5 shadow-none">
              <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border)] dark:border-[#27272a]">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)] dark:bg-[#fb6b6a]" />
                  <span className="text-xs font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                    EditsHub Workspace
                  </span>
                </div>
                <Badge
                  variant="outline"
                  className="text-[10px] font-mono bg-[#E6F6EC] border-[#9ED9B5] text-[#0F6B3F] dark:bg-transparent dark:text-[#10b981] dark:border-[#10b981]/30"
                >
                  Local Sandbox Active
                </Badge>
              </div>

              {/* Animated Live Equalizer Waveform Track Preview + Sweeping Playhead */}
              <div className="p-3 rounded-[6px] border border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5] flex items-center gap-1.5">
                    <Mic2 className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[#fb6b6a]" />
                    Multitrack Audio &amp; Stem Engine
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[var(--accent-text)] dark:text-[#fb6b6a]">48 kHz DSP</span>
                </div>
                <div className="relative h-14 flex items-end gap-1 px-1 overflow-hidden">
                  {previewWaveform.map((h, i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-[1px] animate-wave-bar ${
                        i < 12
                          ? "bg-[var(--accent)] dark:bg-[#fb6b6a]/92"
                          : "bg-[#C5CAD6] dark:bg-[#6b7280]/40"
                      }`}
                      style={{
                        height: `${h}%`,
                        animationDelay: `${(i % 7) * 130}ms`,
                        animationDuration: `${1.1 + (i % 4) * 0.25}s`,
                      }}
                    />
                  ))}
                  {/* Sweeping animated playhead */}
                  <div className="pointer-events-none absolute inset-y-0 left-0 right-4">
                    <div className="h-full w-full animate-playhead-sweep">
                      <div className="h-full w-[2px] bg-[var(--accent)] dark:bg-[#fb6b6a] shadow-[0_0_8px_rgba(220,74,52,0.55)] dark:shadow-[0_0_8px_rgba(251,107,106,0.85)]" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Jump Module Tiles */}
              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  href="/audio/merger"
                  className="group p-2.5 rounded-[6px] border border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] hover:border-[var(--accent-text)] dark:hover:border-[#fb6b6a] hover:-translate-y-0.5 transition-all duration-200"
                >
                  <div className="flex items-center justify-between mb-1">
                    <Layers className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[#fb6b6a]" />
                    <ArrowRight className="h-3 w-3 text-[#8A90A0] dark:text-[#6b7280] group-hover:text-[var(--accent-text)] dark:group-hover:text-[#fb6b6a] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                    Audio Merger
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] dark:text-[#a1a1aa]">
                    Crossfade &amp; Waveform
                  </div>
                </Link>

                <Link
                  href="/audio/split"
                  className="group p-2.5 rounded-[6px] border border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] hover:border-[var(--accent-text)] dark:hover:border-[#fb6b6a] hover:-translate-y-0.5 transition-all duration-200"
                >
                  <div className="flex items-center justify-between mb-1">
                    <Scissors className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[#fb6b6a]" />
                    <ArrowRight className="h-3 w-3 text-[#8A90A0] dark:text-[#6b7280] group-hover:text-[var(--accent-text)] dark:group-hover:text-[#fb6b6a] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                    Split Audio
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] dark:text-[#a1a1aa]">
                    MP3, WAV &amp; ZIP Clips
                  </div>
                </Link>

                <Link
                  href="/creative/resize-image"
                  className="group p-2.5 rounded-[6px] border border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] hover:border-[var(--accent-text)] dark:hover:border-[#fb6b6a] hover:-translate-y-0.5 transition-all duration-200"
                >
                  <div className="flex items-center justify-between mb-1">
                    <Maximize className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[#fb6b6a]" />
                    <ArrowRight className="h-3 w-3 text-[#8A90A0] dark:text-[#6b7280] group-hover:text-[var(--accent-text)] dark:group-hover:text-[#fb6b6a] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                    Image Resizer
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] dark:text-[#a1a1aa]">
                    Batch PNG &amp; Presets
                  </div>
                </Link>

                <Link
                  href="/creative/photo-editor"
                  className="group p-2.5 rounded-[6px] border border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] hover:border-[var(--accent-text)] dark:hover:border-[#fb6b6a] hover:-translate-y-0.5 transition-all duration-200"
                >
                  <div className="flex items-center justify-between mb-1">
                    <Wand2 className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[#fb6b6a]" />
                    <ArrowRight className="h-3 w-3 text-[#8A90A0] dark:text-[#6b7280] group-hover:text-[var(--accent-text)] dark:group-hover:text-[#fb6b6a] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                    Photo Canvas
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] dark:text-[#a1a1aa]">
                    Filters, Crop &amp; Draw
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* CONTINUOUS TOOL CAPABILITIES MARQUEE                                  */}
      {/* ===================================================================== */}
      <ScrollReveal direction="up">
        <div className="relative overflow-hidden rounded-[8px] border border-[var(--border)] dark:border-[#27272a] bg-[var(--bg-panel)] dark:bg-[#121215] py-2.5">
          <div className="animate-marquee flex items-center gap-3">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-[4px] border border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#18181c] text-[11px] font-mono text-[var(--text-primary)] dark:text-[#f4f4f5] whitespace-nowrap"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] dark:bg-[#fb6b6a]" />
                {item}
              </span>
            ))}
          </div>
        </div>
      </ScrollReveal>

      {/* ===================================================================== */}
      {/* ABOUT EDITSHUB & HOW IT WORKS (3-STEP ANIMATED WORKFLOW)              */}
      {/* ===================================================================== */}
      <section className="space-y-5">
        <ScrollReveal direction="left">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[var(--accent-text)] dark:text-[#fb6b6a] uppercase tracking-wider mb-1">
              <Sliders className="h-3.5 w-3.5" />
              <span>About EditsHub • How It Works</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] dark:text-[#f4f4f5]">
              Built to Replace Slow, Upload-Heavy Cloud Editors
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] dark:text-[#a1a1aa] mt-1 leading-relaxed">
              Most online editors force you to upload personal songs, family photos, and raw video clips to remote servers just to trim a track or remove a background. EditsHub runs the entire studio directly inside your browser for instant speed and total privacy.
            </p>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {workflowSteps.map((item, idx) => {
            const Icon = item.icon;
            return (
              <ScrollReveal key={item.step} delayMs={idx * 100} direction="up">
                <Card className="h-full group p-5 border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] shadow-[var(--shadow)] dark:shadow-none hover:border-[var(--accent-text)] dark:hover:border-[#fb6b6a] hover:-translate-y-1.5 transition-all duration-300">
                  <div className="flex items-center justify-between mb-3">
                    <div className="h-9 w-9 rounded-[6px] border border-[var(--border)] dark:border-[#27272a] bg-[var(--bg-panel)] dark:bg-[#18181c] flex items-center justify-center text-[var(--accent-text)] dark:text-[#fb6b6a] group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="font-mono text-xs font-bold text-[var(--accent-text)] dark:text-[#fb6b6a] bg-[var(--accent-soft)] dark:bg-[#fb6b6a]/10 px-2 py-0.5 rounded-[4px] group-hover:bg-[var(--accent-btn)] dark:group-hover:bg-[#fb6b6a] group-hover:text-white transition-colors">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] dark:text-[#a1a1aa] mt-1.5 leading-relaxed">
                    {item.desc}
                  </p>
                </Card>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* THREE STUDIO PILLARS                                                  */}
      {/* ===================================================================== */}
      <section id="studios" className="space-y-4 scroll-mt-16">
        <ScrollReveal direction="left">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] dark:text-[#f4f4f5]">
                Three Creative Suites in One Workspace
              </h2>
              <p className="text-xs text-[var(--text-muted)] dark:text-[#a1a1aa] mt-0.5">
                Switch effortlessly between audio engineering, photo processing, and video utilities.
              </p>
            </div>
          </div>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {pillars.map((pillar, idx) => {
            const Icon = pillar.icon;
            const isCardLink = "isCardLink" in pillar && pillar.isCardLink;
            const cardInner = (
              <Card
                className={`h-full p-5 flex flex-col justify-between border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] shadow-[var(--shadow)] dark:shadow-none hover:border-[var(--accent-text)] dark:hover:border-[#fb6b6a]/60 hover:-translate-y-1.5 transition-all duration-300 ${
                  isCardLink ? "cursor-pointer group" : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="h-9 w-9 rounded-[6px] border border-[var(--border)] dark:border-[#27272a] bg-[var(--bg-panel)] dark:bg-[#18181c] flex items-center justify-center text-[var(--accent-text)] dark:text-[#fb6b6a] group-hover:scale-110 transition-transform duration-300">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)] dark:text-[#f4f4f5] group-hover:text-[var(--accent-text)] dark:group-hover:text-[#fb6b6a] transition-colors">
                      {pillar.title}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] dark:text-[#a1a1aa] mt-1 leading-relaxed">
                      {pillar.desc}
                    </p>
                  </div>
                  <ul className="space-y-1.5 pt-1">
                    {pillar.highlights.map((item) => (
                      <li
                        key={item}
                        className="text-[11px] text-[var(--text-muted)] dark:text-[#a1a1aa] flex items-center gap-1.5"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] dark:bg-[#fb6b6a] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 mt-4 border-t border-[var(--border)] dark:border-[#27272a]">
                  {isCardLink ? (
                    <div className="w-full h-8 px-3 rounded-[6px] border border-[#DDD5C6] dark:border-[#27272a] text-[var(--text-primary)] dark:text-[#f4f4f5] group-hover:bg-[#FBF8F2] group-hover:border-[#CFC6B3] group-hover:text-[var(--accent-text)] dark:group-hover:bg-transparent dark:group-hover:border-[#fb6b6a] dark:group-hover:text-[#fb6b6a] flex items-center justify-between text-xs font-medium transition-colors">
                      <span>{pillar.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-1 transition-transform duration-200" />
                    </div>
                  ) : (
                    <Link href={pillar.href}>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full h-8 text-xs justify-between bg-[var(--bg-card)] dark:bg-transparent border-[#DDD5C6] dark:border-[#27272a] text-[var(--text-primary)] dark:text-[#f4f4f5] hover:bg-[#FBF8F2] hover:border-[#CFC6B3] hover:text-[var(--accent-text)] dark:hover:bg-[#18181c] dark:hover:border-[#fb6b6a] dark:hover:text-[#fb6b6a]"
                      >
                        <span>{pillar.cta}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  )}
                </div>
              </Card>
            );

            return (
              <ScrollReveal key={pillar.title} delayMs={idx * 110} direction="scale" className="h-full">
                {isCardLink ? (
                  <Link
                    href={pillar.href}
                    className="block h-full rounded-[8px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fb6b6a]"
                  >
                    {cardInner}
                  </Link>
                ) : (
                  cardInner
                )}
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* EDITSHUB VS CLOUD EDITORS COMPARISON                                  */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ScrollReveal direction="left" delayMs={60}>
          <Card className="h-full p-5 border-[#9ED9B5] dark:border-[#10b981]/30 bg-[#E6F6EC] dark:bg-[#10b981]/10 space-y-3 hover:-translate-y-0.5 transition-transform duration-300">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                EditsHub Browser Studio
              </span>
              <Badge className="bg-[#0F6B3F] dark:bg-[#10b981] text-white text-[10px]">Client-Side</Badge>
            </div>
            <ul className="space-y-2 text-xs text-[var(--text-primary)] dark:text-[#e4e4e7]">
              {[
                "Zero server uploads — media never leaves your computer or phone",
                "Instant export with no cloud render queues or daily credit limits",
                "No sign-up, login wall, or export watermark on your finished files",
                "Active session auto-wipes from browser storage when you close the app",
              ].map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0F6B3F] dark:text-[#10b981] shrink-0 mt-0.5" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </Card>
        </ScrollReveal>

        <ScrollReveal direction="right" delayMs={140}>
          <Card className="h-full p-5 border-[var(--border)] dark:border-[#27272a] bg-[var(--bg-panel)] dark:bg-[#121215] space-y-3 hover:-translate-y-0.5 transition-transform duration-300">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                Traditional Online Tools
              </span>
              <Badge variant="outline" className="text-[10px] border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-body)] dark:bg-transparent dark:border-[#27272a] dark:text-[#a1a1aa]">Cloud Servers</Badge>
            </div>
            <ul className="space-y-2 text-xs text-[var(--text-muted)] dark:text-[#a1a1aa]">
              {[
                "Uploads gigabytes of private tracks, photos, and videos to remote servers",
                "Slow upload times, queue wait timers, and file size caps",
                "Locks HD exports, PNG transparency, or batch ZIPs behind paywalls",
                "Requires account creation and keeps uploaded assets on third-party storage",
              ].map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <XCircle className="h-4 w-4 text-[var(--accent-text)] dark:text-[#ef4444]/80 shrink-0 mt-0.5" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </Card>
        </ScrollReveal>
      </section>

      {/* ===================================================================== */}
      {/* PRIVACY & ARCHITECTURE HIGHLIGHTS                                     */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-6 border-t border-[var(--border)] dark:border-[#27272a]">
        <ScrollReveal delayMs={0}>
          <div className="h-full p-4 rounded-[8px] border border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] shadow-[var(--shadow)] dark:shadow-none hover:border-[#9ED9B5] dark:hover:border-[#10b981]/50 hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center gap-2 mb-1.5">
              <ShieldCheck className="h-4 w-4 text-[#0F6B3F] dark:text-[#10b981]" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                Zero Server Uploads
              </h3>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] dark:text-[#a1a1aa] leading-relaxed">
              Every audio file, image, and video clip stays inside your browser sandbox. Nothing is uploaded or stored on external cloud servers.
            </p>
          </div>
        </ScrollReveal>

        <ScrollReveal delayMs={100}>
          <div className="h-full p-4 rounded-[8px] border border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] shadow-[var(--shadow)] dark:shadow-none hover:border-[var(--accent-text)] dark:hover:border-[#fb6b6a]/50 hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center gap-2 mb-1.5">
              <Zap className="h-4 w-4 text-[var(--accent-text)] dark:text-[#fb6b6a]" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                Instant Native Performance
              </h3>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] dark:text-[#a1a1aa] leading-relaxed">
              Built on Web Audio API, Canvas 2D, WebAssembly, and WebGPU for fast neural cutout, stem separation, and millisecond audio cuts.
            </p>
          </div>
        </ScrollReveal>

        <ScrollReveal delayMs={200}>
          <div className="h-full p-4 rounded-[8px] border border-[#E8E2D5] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215] shadow-[var(--shadow)] dark:shadow-none hover:border-[var(--accent-text)] dark:hover:border-[#fb6b6a]/50 hover:-translate-y-0.5 transition-all duration-300">
            <div className="flex items-center gap-2 mb-1.5">
              <Lock className="h-4 w-4 text-[var(--accent-text)] dark:text-[#fb6b6a]" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                Session-Only Local Projects
              </h3>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] dark:text-[#a1a1aa] leading-relaxed">
              Your active session survives accidental page refreshes locally and wipes automatically when you close the web app.
            </p>
          </div>
        </ScrollReveal>
      </section>

      {/* ===================================================================== */}
      {/* QUICK ANSWERS (AEO & AIO DIRECT ANSWER SUMMARY)                       */}
      {/* ===================================================================== */}
      <section className="space-y-4 pt-6 border-t border-[var(--border)] dark:border-[#27272a]">
        <div>
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] dark:text-[#f4f4f5]">
            Quick Answers About EditsHub
          </h2>
          <p className="text-xs text-[var(--text-muted)] dark:text-[#a1a1aa] mt-0.5">
            Key facts about privacy, supported formats, and browser processing performance.
          </p>
        </div>

        <dl className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[
            {
              q: "What is EditsHub?",
              a: "EditsHub is a free, all-in-one browser creative suite offering 20+ audio, photo, and video tools — including stem separation, vocal removal, image & video watermark removal, background cutout, resizing, collage, and timeline video editing.",
            },
            {
              q: "Does EditsHub upload my files to a cloud server?",
              a: "No. Every audio track, image, and video clip stays inside your browser's local RAM and executes on your device via Web Audio API, WebAssembly, WebGL2, and WebGPU.",
            },
            {
              q: "Are there paywalls, watermarks, or account walls?",
              a: "No. EditsHub requires zero sign-up and exports clean, unwatermarked MP3, WAV, PNG, JPG, WebP, MP4, WebM, ZIP, and Lyrics PDF files.",
            },
            {
              q: "Which browsers and devices work best?",
              a: "EditsHub works on desktop and mobile in modern Chrome, Edge, Firefox, and Safari, with hardware WebGPU acceleration automatically enabled on supported browsers.",
            },
          ].map((item) => (
            <div
              key={item.q}
              className="p-4 rounded-[8px] border border-[var(--border)] dark:border-[#27272a] bg-[var(--bg-card)] dark:bg-[#121215]"
            >
              <dt className="text-xs font-semibold text-[var(--text-primary)] dark:text-[#f4f4f5]">
                {item.q}
              </dt>
              <dd className="text-[11px] text-[var(--text-muted)] dark:text-[#a1a1aa] mt-1 leading-relaxed">
                {item.a}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
