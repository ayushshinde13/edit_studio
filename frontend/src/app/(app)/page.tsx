import type { Metadata } from "next";
import Link from "next/link";
import {
  AudioLines,
  Scissors,
  Wand2,
  Eraser,
  Sparkles,
  Maximize,
  Video,
  ArrowRight,
  ShieldCheck,
  HardDrive,
  Cpu,
  Mic2,
  FileAudio,
  Layers,
} from "lucide-react";
import { constructMetadata } from "@/lib/seo/metadata";
import { Card } from "@/design-system/primitives/card";
import { Badge } from "@/design-system/primitives/badge";
import { Button } from "@/design-system/primitives/button";

export const metadata: Metadata = constructMetadata({
  title: "Edito — Free Music & Creative Studio",
  description:
    "Ultra-fast browser-based media editor. Separate audio stems, trim waveforms, inpaint watermarks, resize images, and edit photos locally.",
  path: "/",
});

export default function HomePage() {
  const studioSections = [
    {
      id: "audio-studio",
      title: "Audio Studio",
      subtitle: "Stem separation, karaoke vocal removal, waveform trimming, and format conversion.",
      href: "/audio",
      ctaLabel: "Open Audio Hub",
      sectionIcon: AudioLines,
      cards: [
        {
          title: "Stem Separator",
          subtitle: "Isolate vocals, drums, bass, and accompaniment with local ONNX models.",
          badge: "Audio Core",
          href: "/stems",
          icon: AudioLines,
          stats: "2 & 4 Stems • Real-Time Transpose",
        },
        {
          title: "Vocal Remover & Karaoke",
          subtitle: "Extract acapellas or remove vocals to create clean karaoke instrumental tracks.",
          badge: "Karaoke",
          href: "/audio/vocal-remover",
          icon: Mic2,
          stats: "Vocal Isolation • Sing in Key",
        },
        {
          title: "Video to Audio Converter",
          subtitle: "Extract clean MP3, WAV, or AAC audio tracks from MP4, WebM, and MOV videos.",
          badge: "Extractor",
          href: "/audio/video-to-audio",
          icon: FileAudio,
          stats: "Lossless • Bitrate & Gain Control",
        },
        {
          title: "Audio Utility Suite",
          subtitle: "Waveform trimmer, format converter, pitch & tempo transposer, volume booster.",
          badge: "10+ Tools",
          href: "/audio",
          icon: Scissors,
          stats: "Lossless • Millisecond Precision",
        },
      ],
    },
    {
      id: "video-studio",
      title: "Video Studio",
      subtitle: "Delogo watermark cleanup, social aspect ratio resizing, and browser MP4 clip trimming.",
      href: "/video",
      ctaLabel: "Open Video Studio",
      sectionIcon: Video,
      cards: [
        {
          title: "Video Watermark & Logo Remover",
          subtitle: "Erase TikTok, Reels, CapCut, timestamps, and TV stamps seamlessly in-browser.",
          badge: "Video Studio",
          href: "/creative/remove-video-watermark",
          icon: Video,
          stats: "Real-Time Delogo • 100% Client-Side",
        },
        {
          title: "Video Resizer & Aspect Ratio",
          subtitle: "Resize videos to 9:16 Reels, 16:9 YouTube, 1:1, or exact pixels with blur backdrop.",
          badge: "Video Resize",
          href: "/creative/resize-video",
          icon: Maximize,
          stats: "Social Presets • Crop & Fit Modes",
        },
        {
          title: "Video Clip Studio",
          subtitle: "Browser video trimmer, playback speed rate control, and audio extractor to MP3.",
          badge: "Trimmer",
          href: "/creative/video-editor",
          icon: Video,
          stats: "MP4 • WebCodecs • Rip MP3",
        },
      ],
    },
    {
      id: "photo-studio",
      title: "Photo Studio",
      subtitle: "Canvas editing, neural object inpainting, background removal, and bulk photo resizing.",
      href: "/creative",
      ctaLabel: "Open Photo Studio",
      sectionIcon: Sparkles,
      cards: [
        {
          title: "Photo Canvas Editor",
          subtitle: "Vector crop, rotate, brush drawing, color levels, and real-time aesthetic shaders.",
          badge: "Canvas",
          href: "/creative/photo-editor",
          icon: Wand2,
          stats: "Drawing • Color Levels • Export",
        },
        {
          title: "Watermark & Object Remover",
          subtitle: "Brush over unwanted text or watermarks; local inpainting erases them seamlessly.",
          badge: "Smart Inpaint",
          href: "/creative/remove-watermark",
          icon: Eraser,
          stats: "Neural Inpaint • Before/After Slider",
        },
        {
          title: "Background Remover & Replacer",
          subtitle: "Automatic subject extraction, transparent cutout, and studio color replacement.",
          badge: "Smart Cutout",
          href: "/creative/remove-background",
          icon: Sparkles,
          stats: "Transparent PNG • Custom Backdrop",
        },
        {
          title: "Bulk Image Resizer & Converter",
          subtitle: "Downscale up to 50 photos, social media dimension presets, and batch ZIP export.",
          badge: "Batch ZIP",
          href: "/creative/resize-image",
          icon: Maximize,
          stats: "Lanczos3 Scaling • Target KB Size",
        },
      ],
    },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 md:py-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-[12px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#121215] p-6 sm:p-8 lg:p-10 mb-8">
        <div
          aria-hidden="true"
          className="animate-glow-pulse pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full bg-[#fb6b6a]/15 blur-3xl"
        />
        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="animate-fade-up inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#18181c] text-[11px] font-mono text-[#6b7280] dark:text-[#a1a1aa]">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10b981] opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#10b981]" />
              </span>
              <span>ZERO SERVER UPLOADS • LOCAL EXECUTION</span>
            </div>
            <h1 className="animate-fade-up animate-delay-1 text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#111827] dark:text-[#f4f4f5] leading-[1.15]">
              Create, Edit &amp; Master{" "}
              <span className="text-[#fb6b6a]">Right in Your Browser</span>
            </h1>
            <p className="animate-fade-up animate-delay-2 text-xs sm:text-sm text-[#6b7280] dark:text-[#a1a1aa] max-w-xl leading-relaxed">
              Sleek, high-performance studio for audio engineering, stem separation, image processing, and video trimming. No sign-up, no subscriptions, and zero data leaves your device.
            </p>
            <div className="animate-fade-up animate-delay-3 flex flex-wrap items-center gap-2.5 pt-1">
              <Link href="/stems">
                <Button className="h-9 px-4 text-xs font-semibold bg-[#fb6b6a] hover:bg-[#ea5857] text-white transition-transform duration-200 hover:-translate-y-0.5">
                  <AudioLines className="h-3.5 w-3.5 mr-1.5" />
                  <span>Open Stem Separator</span>
                </Button>
              </Link>
              <Link href="/audio">
                <Button
                  variant="outline"
                  className="h-9 px-3.5 text-xs font-semibold border-[#e5e7eb] dark:border-[#27272a] hover:border-[#fb6b6a] transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <Scissors className="h-3.5 w-3.5 mr-1.5 text-[#fb6b6a]" />
                  <span>Audio Hub</span>
                </Button>
              </Link>
              <Link href="/creative">
                <Button
                  variant="outline"
                  className="h-9 px-3.5 text-xs font-semibold border-[#e5e7eb] dark:border-[#27272a] hover:border-[#fb6b6a] transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <Sparkles className="h-3.5 w-3.5 mr-1.5 text-[#fb6b6a]" />
                  <span>Photo Studio</span>
                </Button>
              </Link>
              <Link href="/video">
                <Button
                  variant="outline"
                  className="h-9 px-3.5 text-xs font-semibold border-[#e5e7eb] dark:border-[#27272a] hover:border-[#fb6b6a] transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <Video className="h-3.5 w-3.5 mr-1.5 text-[#fb6b6a]" />
                  <span>Video Studio</span>
                </Button>
              </Link>
              <Link href="/overview">
                <Button
                  variant="outline"
                  className="h-9 px-3.5 text-xs font-semibold border-[#e5e7eb] dark:border-[#27272a] hover:border-[#fb6b6a] transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <span>Studio Overview</span>
                  <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="animate-fade-up animate-delay-2 lg:col-span-5 grid grid-cols-2 gap-2.5">
            <Link
              href="/audio/merger"
              className="group p-3 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#09090b] hover:border-[#fb6b6a] hover:-translate-y-0.5 transition-all duration-200"
            >
              <Layers className="h-4 w-4 text-[#fb6b6a] mb-1.5 group-hover:scale-110 transition-transform" />
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">Audio Merger</div>
              <div className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa]">Crossfade &amp; Waveform</div>
            </Link>
            <Link
              href="/audio/split"
              className="group p-3 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#09090b] hover:border-[#fb6b6a] hover:-translate-y-0.5 transition-all duration-200"
            >
              <Scissors className="h-4 w-4 text-[#fb6b6a] mb-1.5 group-hover:scale-110 transition-transform" />
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">Split Audio</div>
              <div className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa]">MP3, WAV &amp; ZIP</div>
            </Link>
            <Link
              href="/creative/remove-background"
              className="group p-3 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#09090b] hover:border-[#fb6b6a] hover:-translate-y-0.5 transition-all duration-200"
            >
              <Sparkles className="h-4 w-4 text-[#fb6b6a] mb-1.5 group-hover:scale-110 transition-transform" />
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">BG Remover</div>
              <div className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa]">Transparent Cutout</div>
            </Link>
            <Link
              href="/creative/resize-image"
              className="group p-3 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#09090b] hover:border-[#fb6b6a] hover:-translate-y-0.5 transition-all duration-200"
            >
              <Maximize className="h-4 w-4 text-[#fb6b6a] mb-1.5 group-hover:scale-110 transition-transform" />
              <div className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">Bulk Resizer</div>
              <div className="text-[10px] text-[#6b7280] dark:text-[#a1a1aa]">Old/New Size &amp; PNG</div>
            </Link>
          </div>
        </div>
      </section>

      {/* Studio Categories: Audio Studio, Video Studio, Photo Studio */}
      <div className="space-y-10 mb-12">
        {studioSections.map((section) => {
          const SectionIcon = section.sectionIcon;
          return (
            <section key={section.id} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-[#e5e7eb] dark:border-[#27272a]">
                <div>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#111827] dark:text-[#f4f4f5] flex items-center gap-2">
                    <SectionIcon className="h-4 w-4 text-[#fb6b6a]" />
                    <span>{section.title}</span>
                  </h2>
                  <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa] mt-0.5">
                    {section.subtitle}
                  </p>
                </div>
                <Link
                  href={section.href}
                  className="text-xs font-semibold text-[#fb6b6a] hover:underline inline-flex items-center gap-1 shrink-0"
                >
                  <span>{section.ctaLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {section.cards.map((card) => {
                  const Icon = card.icon;
                  return (
                    <Link
                      key={card.title}
                      href={card.href}
                      className="group block rounded-[8px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fb6b6a]"
                    >
                      <Card
                        interactive
                        className="h-full p-4 flex flex-col justify-between border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] hover:border-[#fb6b6a] transition-colors"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <div className="h-8 w-8 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] flex items-center justify-center text-[#111827] dark:text-[#f4f4f5] group-hover:text-[#fb6b6a] group-hover:border-[#fb6b6a]/50 transition-colors">
                              <Icon className="h-4 w-4" />
                            </div>
                            <Badge variant="outline" className="text-[10px]">
                              {card.badge}
                            </Badge>
                          </div>

                          <h3 className="text-sm font-semibold text-[#111827] dark:text-[#f4f4f5] group-hover:text-[#fb6b6a] transition-colors flex items-center gap-1.5">
                            {card.title}
                          </h3>
                          <p className="text-xs text-[#6b7280] dark:text-[#a1a1aa] mt-1 line-clamp-2 leading-relaxed">
                            {card.subtitle}
                          </p>
                        </div>

                        <div className="pt-4 mt-3 border-t border-[#e5e7eb] dark:border-[#27272a] flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                          <span className="font-mono text-[10px]">{card.stats}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#6b7280] dark:text-[#52525b] group-hover:text-[#fb6b6a] group-hover:translate-x-0.5 transition-all" />
                        </div>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* Trust & Architecture Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-6 border-t border-[#e5e7eb] dark:border-[#27272a]">
        <div className="p-3.5 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#121215]">
          <div className="flex items-center gap-2 mb-1">
            <ShieldCheck className="h-4 w-4 text-[#10b981]" />
            <h3 className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
              100% Device-Level Privacy
            </h3>
          </div>
          <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] leading-normal">
            Processing runs in browser memory via Web Audio, WebAssembly, and WebGPU. Audio and photos never leave your device.
          </p>
        </div>

        <div className="p-3.5 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#121215]">
          <div className="flex items-center gap-2 mb-1">
            <Cpu className="h-4 w-4 text-[#fb6b6a]" />
            <h3 className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
              Hardware Acceleration
            </h3>
          </div>
          <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] leading-normal">
            Direct WebGPU shader acceleration for neural networks with automatic single- and multi-threaded WASM fallbacks.
          </p>
        </div>

        <div className="p-3.5 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#121215]">
          <div className="flex items-center gap-2 mb-1">
            <HardDrive className="h-4 w-4 text-[#3b82f6]" />
            <h3 className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5]">
              Local IndexedDB Storage
            </h3>
          </div>
          <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] leading-normal">
            Save your multitrack stem projects, loops, chord detections, and image edits safely in your browser database.
          </p>
        </div>
      </div>
    </div>
  );
}
