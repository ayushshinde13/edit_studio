"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AudioLines,
  Wand2,
  Video,
  Sliders,
  FolderHeart,
  ShieldCheck,
  Cpu,
  Zap,
} from "lucide-react";

interface FooterProps {
  onOpenQuickCreate?: () => void;
}

export function Footer({ onOpenQuickCreate }: FooterProps = {}) {
  const audioTools = [
    { label: "Stem Separator (2 & 4 Stems)", href: "/stems" },
    { label: "Vocal Remover & Karaoke", href: "/audio/vocal-remover" },
    { label: "Audio Waveform Cutter", href: "/audio/cutter" },
    { label: "Video to Audio Extractor", href: "/audio/video-to-audio" },
    { label: "Audio Format Converter", href: "/audio/converter" },
    { label: "Audio Merger & Joiner", href: "/audio/merger" },
    { label: "Audio Splitter by Silence", href: "/audio/split" },
    { label: "Multitrack Audio Mixer", href: "/audio/mix" },
    { label: "Audio Bitrate Compressor", href: "/audio/compress" },
    { label: "Tempo & Pitch Transpose", href: "/audio/speed" },
    { label: "Volume Booster & Normalizer", href: "/audio/volume" },
  ];

  const photoTools = [
    { label: "Photo Editor (Logo & Rich Text)", href: "/creative/image-editor" },
    { label: "Full Photo Editor Canvas", href: "/creative/photo-editor" },
    { label: "Image Compressor (Target KB)", href: "/creative/compress-image" },
    { label: "Remove Watermark (Inpainting)", href: "/creative/remove-watermark" },
    { label: "Background Cutout", href: "/creative/remove-background" },
    { label: "Bulk Image Resizer", href: "/creative/resize-image" },
    { label: "Creative Collage Maker", href: "/creative/make-collage" },
    { label: "Cinematic Photo Filters", href: "/creative/apply-effects" },
    { label: "Portrait Face Retouch", href: "/creative/retouch" },
  ];

  const videoTools = [
    { label: "Video Editor Studio", href: "/creative/video-studio" },
    { label: "Remove Video Watermark", href: "/creative/remove-video-watermark" },
    { label: "Video Resizer & Ratio", href: "/creative/resize-video" },
    { label: "Video Clip Trimmer", href: "/creative/video-editor" },
    { label: "Extract Audio from Video", href: "/creative/video-to-audio" },
  ];

  const studioFeatures = [
    { label: "Multitrack Studio Workspace", href: "/studio" },
    { label: "Smart Metronome & BPM", href: "/studio" },
    { label: "Lead-In Count-In (1-4 Bars)", href: "/studio" },
    { label: "Live Chord Detection", href: "/studio" },
    { label: "Song Notes & Synced Lyrics", href: "/studio" },
    { label: "1-Click Backing Tracks & Karaoke", href: "/studio" },
    { label: "Pitch Transpose (-12 to +12 st)", href: "/studio" },
    { label: "Local IndexedDB Projects", href: "/studio" },
  ];

  const platformLinks = [
    { label: "100% Secure Privacy Policy", href: "/privacy", icon: ShieldCheck },
    { label: "App Preferences & Engine", href: "/settings" },
    { label: "Local Cache & Models", href: "/settings" },
    { label: "Client-Side Privacy Architecture", href: "/privacy" },
  ];

  return (
    <footer className="relative z-10 w-full border-t glass-footer text-[var(--text-primary)] dark:text-[var(--text-primary)] transition-colors pb-16 md:pb-6">
      {/* Main Multi-Column Links Section */}
      <div className="container mx-auto max-w-7xl px-4 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-8">
          {/* Column 1: Brand & Studio Bio */}
          <div className="lg:col-span-1 space-y-4">
            <Link href="/overview" className="flex items-center gap-2.5 group inline-flex">
              <Image
                src="/logo1.png"
                alt="EditsHub Logo"
                width={40}
                height={25}
                className="h-6.5 w-auto object-contain transition-transform duration-200 group-hover:scale-105"
              />
              <span className="font-bold text-lg tracking-tight text-[var(--text-primary)] dark:text-[var(--text-primary)] leading-none select-none">
                EditsHub
              </span>
            </Link>

            <p className="text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)] leading-relaxed">
              The free, browser-based creative suite for musicians, producers, podcasters, and content creators. Powered by client-side neural engines, WebAudio, and WebAssembly.
            </p>

            <div className="pt-1 flex flex-col gap-2">
              {onOpenQuickCreate && (
                <button
                  type="button"
                  onClick={onOpenQuickCreate}
                  className="w-full h-8 px-3 rounded-[4px] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>Quick Start (Drop File)</span>
                </button>
              )}
              <Link
                href="/studio"
                className="w-full h-8 px-3 rounded-[4px] glass-subtle text-xs font-medium flex items-center justify-center gap-1.5 text-[var(--text-primary)] dark:text-[var(--text-primary)]"
              >
                <FolderHeart className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[var(--accent-text)]" />
                <span>Open Multitrack Studio</span>
              </Link>
            </div>
          </div>

          {/* Column 2: Audio Studio */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] dark:text-[var(--text-primary)] flex items-center gap-1.5">
              <AudioLines className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[var(--accent-text)]" />
              <span>Audio Tools</span>
            </h3>
            <ul className="space-y-2 text-xs">
              {audioTools.map((t) => (
                <li key={t.label}>
                  <Link
                    href={t.href}
                    className="text-[var(--text-muted)] dark:text-[var(--text-muted)] hover:text-[var(--accent-text)] dark:hover:text-[var(--accent-hover)] transition-colors flex items-center justify-between group"
                  >
                    <span className="truncate">{t.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Photo Studio */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] dark:text-[var(--text-primary)] flex items-center gap-1.5">
              <Wand2 className="h-3.5 w-3.5 text-[#0369a1] dark:text-[var(--accent-text)]" />
              <span>Photo Studio</span>
            </h3>
            <ul className="space-y-2 text-xs">
              {photoTools.map((t) => (
                <li key={t.label}>
                  <Link
                    href={t.href}
                    className="text-[var(--text-muted)] dark:text-[var(--text-muted)] hover:text-[#0369a1] dark:hover:text-[var(--accent-hover)] transition-colors flex items-center justify-between group"
                  >
                    <span className="truncate">{t.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Video Studio */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] dark:text-[var(--text-primary)] flex items-center gap-1.5">
              <Video className="h-3.5 w-3.5 text-[var(--accent-text)] dark:text-[var(--accent-text)]" />
              <span>Video Studio</span>
            </h3>
            <ul className="space-y-2 text-xs">
              {videoTools.map((t) => (
                <li key={t.label}>
                  <Link
                    href={t.href}
                    className="text-[var(--text-muted)] dark:text-[var(--text-muted)] hover:text-[var(--accent-text)] dark:hover:text-[var(--accent-hover)] transition-colors flex items-center justify-between group"
                  >
                    <span className="truncate">{t.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Studio Features */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] dark:text-[var(--text-primary)] flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5 text-[#7e22ce] dark:text-[var(--accent-text)]" />
              <span>Studio Features</span>
            </h3>
            <ul className="space-y-2 text-xs">
              {studioFeatures.map((f) => (
                <li key={f.label}>
                  <Link
                    href={f.href}
                    className="text-[var(--text-muted)] dark:text-[var(--text-muted)] hover:text-[#7e22ce] dark:hover:text-[var(--accent-hover)] transition-colors flex items-center justify-between"
                  >
                    <span className="truncate">{f.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 5: Platform & Admin */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] dark:text-[var(--text-primary)] flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5 text-[#0F6B3F] dark:text-[#10b981]" />
              <span>Platform & Privacy</span>
            </h3>
            <ul className="space-y-2 text-xs">
              {platformLinks.map((p) => (
                <li key={p.label}>
                  <Link
                    href={p.href}
                    className="text-[var(--text-muted)] dark:text-[var(--text-muted)] hover:text-[#0F6B3F] dark:hover:text-[#10b981] transition-colors flex items-center gap-1.5"
                  >
                    {p.icon && <p.icon className="h-3 w-3" />}
                    <span>{p.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom Sub-Footer: Copyright & Privacy */}
      <div className="border-t border-[var(--glass-nav-border)] bg-white/35 dark:bg-black/25 py-4 px-4">
        <div className="container mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>© {new Date().getFullYear()} <strong className="text-[var(--text-primary)] dark:text-[var(--text-primary)] font-medium">EditsHub</strong>. All rights reserved.</span>
            <span>•</span>
            <Link href="/privacy" className="hover:text-[var(--accent-text)] dark:hover:text-[var(--accent-hover)] transition-colors font-medium">
              Privacy Policy (100% Zero-Data)
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

