import type { Metadata } from "next";
import Link from "next/link";
import {
  AudioLines,
  Scissors,
  RefreshCw,
  Layers,
  Minimize2,
  Gauge,
  Volume2,
  Disc,
  ArrowRight,
  ShieldCheck,
  Mic2,
  Video,
  SlidersHorizontal,
  Radio,
  Music,
  FileText,
  FolderHeart,
  Sliders,
} from "lucide-react";
import { Card } from "@/design-system/primitives/card";
import { Badge } from "@/design-system/primitives/badge";
import { Button } from "@/design-system/primitives/button";
import { constructMetadata } from "@/lib/seo/metadata";
import { generateCollectionSchema, generateBreadcrumbSchema } from "@/lib/seo/schema";

export const metadata: Metadata = constructMetadata({
  title: "Audio Utility Suite & Music Tools Hub",
  description:
    "Free client-side audio utilities: waveform cutter, format converter, speed and tempo transposer, volume amplifier, and silence generator.",
  path: "/audio",
});

export default function AudioHubPage() {
  const tools = [
    {
      title: "Stem Separator",
      slug: "stems",
      href: "/stems",
      desc: "Isolate vocals, drums, bass, and accompaniment with local ONNX models.",
      icon: AudioLines,
      badge: "2 & 4 Stems",
    },
    {
      title: "Vocal Remover",
      slug: "vocal-remover",
      href: "/audio/vocal-remover",
      desc: "Isolate vocals, create karaoke tracks, and extract acapella with local neural processing.",
      icon: Mic2,
      badge: "Client-Side",
    },
    {
      title: "Video to Audio Converter",
      slug: "video-to-audio",
      href: "/audio/video-to-audio",
      desc: "Extract clean audio tracks from MP4, WebM, MOV, and AVI videos to MP3 or WAV.",
      icon: Video,
      badge: "Extractor",
    },
    {
      title: "Audio Converter",
      slug: "converter",
      href: "/audio/converter",
      desc: "Convert between MP3, WAV, AAC, FLAC, and OGG formats with bitrate control.",
      icon: RefreshCw,
      badge: "Transcode",
    },
    {
      title: "Audio Merger",
      slug: "merger",
      href: "/audio/merger",
      desc: "Combine and join multiple audio tracks with smooth crossfades.",
      icon: Layers,
      badge: "Multi-Track",
    },
    {
      title: "Split Audio",
      slug: "split",
      href: "/audio/split",
      desc: "Split tracks into equal parts or by silence intervals with ZIP export.",
      icon: Scissors,
      badge: "ZIP Export",
    },
    {
      title: "Mix Audio",
      slug: "mix",
      href: "/audio/mix",
      desc: "Overlay multiple audio tracks with volume, offset, and mute/solo.",
      icon: SlidersHorizontal,
      badge: "Multi-Layer",
    },
    {
      title: "Compress Audio",
      slug: "compress",
      href: "/audio/compress",
      desc: "Reduce file size with targeted bitrates or file size limits in KB.",
      icon: Minimize2,
      badge: "Lossless/Bitrate",
    },
    {
      title: "Audio Speed & Tempo",
      slug: "speed",
      href: "/audio/speed",
      desc: "Change tempo from 0.5x to 2.0x with optional pitch lock.",
      icon: Gauge,
      badge: "Time-Stretch",
    },
    {
      title: "Adjust Volume",
      slug: "volume",
      href: "/audio/volume",
      desc: "Boost loudness by +20dB, normalize peaks, and apply fades.",
      icon: Volume2,
      badge: "DSP Normalizer",
    },
    {
      title: "Blank Audio",
      slug: "blank",
      href: "/audio/blank",
      desc: "Generate silent WAV and MP3 files with millisecond precision.",
      icon: Disc,
      badge: "Generator",
    },
  ];

  const studioFeatures = [
    {
      title: "Multitrack Studio Workspace",
      href: "/stems",
      desc: "Separate 2 or 4 stems with individual mute, solo, pan, and waveform playback.",
      icon: Sliders,
      badge: "Workspace",
    },
    {
      title: "Smart Metronome & BPM",
      href: "/stems",
      desc: "Precision BPM click track synced to your song for practice and timing control.",
      icon: Radio,
      badge: "Tempo Sync",
    },
    {
      title: "Lead-In Count-In (1-4 Bars)",
      href: "/stems",
      desc: "Configurable 1–4 bar pre-roll count-in before your backing track begins.",
      icon: Disc,
      badge: "Pre-Roll",
    },
    {
      title: "Live Chord Detection",
      href: "/stems",
      desc: "Real-time harmonic chord progression display synced to song playback.",
      icon: Music,
      badge: "Chords",
    },
    {
      title: "Song Notes & Synced Lyrics",
      href: "/stems",
      desc: "Fetch live synced karaoke lyrics, keep rehearsal notes, and export to PDF.",
      icon: FileText,
      badge: "Teleprompter",
    },
    {
      title: "1-Click Backing Tracks & Karaoke",
      href: "/audio/vocal-remover",
      desc: "Mute vocals cleanly in one click to practice or perform over full music.",
      icon: Mic2,
      badge: "Karaoke",
    },
    {
      title: "Pitch Transpose (-12 to +12 st)",
      href: "/stems",
      desc: "Shift the musical key between -12 and +12 semitones without changing tempo.",
      icon: SlidersHorizontal,
      badge: "Key Shift",
    },
    {
      title: "Local IndexedDB Projects",
      href: "/studio",
      desc: "Auto-save active audio projects, stems, notes, and trim points privately in-browser.",
      icon: FolderHeart,
      badge: "Local Storage",
    },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            generateCollectionSchema({
              name: "EditsHub Audio Engineering Toolbox",
              description:
                "Free client-side audio tools: Stem Separator, Vocal Remover, Waveform Cutter, Format Converter, Audio Merger, Mixer, Speed & Pitch, and Volume Booster.",
              path: "/audio",
              items: tools.map((t) => ({ name: t.title, path: t.href, description: t.desc })),
            })
          ),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            generateBreadcrumbSchema([
              { name: "Home", path: "/overview" },
              { name: "Audio Hub", path: "/audio" },
            ])
          ),
        }}
      />
      {/* Header */}
      <div className="max-w-2xl mb-8">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border glass-card text-[11px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] mb-3">
          <ShieldCheck className="h-3 w-3 text-[#10b981]" />
          <span>WEB AUDIO DSP • 100% IN-BROWSER</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
          Audio Engineering Toolbox
        </h1>
        <p className="text-xs sm:text-sm text-[#6b7280] dark:text-[var(--text-muted)] mt-1.5 leading-relaxed">
          Manipulate, trim, and convert audio tracks in memory. Zero uploads, zero telemetry on file contents.
        </p>
      </div>

      {/* Featured Card: Audio Cutter */}
      <div className="mb-6">
        <Link href="/audio/cutter" className="block group">
          <Card
            interactive
            className="p-5 glass-card glass-card-interactive hover:border-[#fb6b6a] dark:hover:border-[rgba(255,91,99,0.35)] transition-colors"
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded-[6px] border border-[#fb6b6a]/30 bg-[#fb6b6a]/10 text-[#fb6b6a] flex items-center justify-center shrink-0">
                  <Scissors className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-sm sm:text-base font-bold text-[#111827] dark:text-[var(--text-primary)]">
                      Audio Waveform Cutter & Trimmer
                    </span>
                    <Badge variant="default">Featured</Badge>
                  </div>
                  <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] max-w-xl">
                    Interactive dual-handle waveform, millisecond scrubbing, fade-in/fade-out, and instant lossless export.
                  </p>
                </div>
              </div>
              <Button size="sm" className="h-8 text-xs shrink-0">
                Open Cutter
                <ArrowRight className="h-3.5 w-3.5 ml-1" />
              </Button>
            </div>
          </Card>
        </Link>
      </div>

      {/* Two-Column Tool Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link key={tool.slug} href={tool.href} className="group block">
              <Card
                interactive
                className="p-4 glass-card glass-card-interactive hover:border-[#fb6b6a] dark:hover:border-[rgba(255,91,99,0.35)] transition-colors h-full flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="h-7 w-7 rounded-[4px] border glass-subtle flex items-center justify-center text-[#111827] dark:text-[var(--text-primary)] group-hover:text-[#fb6b6a] transition-colors">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {tool.badge}
                    </Badge>
                  </div>
                  <h2 className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] group-hover:text-[#fb6b6a] transition-colors">
                    {tool.title}
                  </h2>
                  <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] mt-1 leading-normal">
                    {tool.desc}
                  </p>
                </div>

                <div className="pt-3 mt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                  <span className="font-mono text-[10px]">Client-Side DSP</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#6b7280] dark:text-[#52525b] group-hover:text-[#fb6b6a] transition-colors" />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Studio Features Section */}
      <div className="mt-10 pt-8 border-t border-[#e5e7eb] dark:border-[var(--border)]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
          <div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
              Studio Features
            </h2>
            <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
              Practice, transpose, detect chords, and manage local multitrack studio sessions.
            </p>
          </div>
          <Link
            href="/stems"
            className="text-xs font-semibold text-[#fb6b6a] hover:underline inline-flex items-center gap-1 shrink-0"
          >
            <span>Open Multitrack Studio</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {studioFeatures.map((feature) => {
            const Icon = feature.icon;
            return (
              <Link key={feature.title} href={feature.href} className="group block">
                <Card
                  interactive
                  className="p-4 glass-card glass-card-interactive hover:border-[#fb6b6a] dark:hover:border-[rgba(255,91,99,0.35)] transition-colors h-full flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="h-7 w-7 rounded-[4px] border glass-subtle flex items-center justify-center text-[#111827] dark:text-[var(--text-primary)] group-hover:text-[#fb6b6a] transition-colors">
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {feature.badge}
                      </Badge>
                    </div>
                    <h3 className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] group-hover:text-[#fb6b6a] transition-colors">
                      {feature.title}
                    </h3>
                    <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] mt-1 leading-normal">
                      {feature.desc}
                    </p>
                  </div>

                  <div className="pt-3 mt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    <span className="font-mono text-[10px]">Studio Feature</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#6b7280] dark:text-[#52525b] group-hover:text-[#fb6b6a] transition-colors" />
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
