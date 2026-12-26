import type { Metadata } from "next";
import Link from "next/link";
import {
  Video,
  Film,
  Maximize,
  Scissors,
  FileAudio,
  ShieldCheck,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { Card } from "@/design-system/primitives/card";
import { Badge } from "@/design-system/primitives/badge";
import { constructMetadata } from "@/lib/seo/metadata";
import { generateCollectionSchema, generateBreadcrumbSchema } from "@/lib/seo/schema";

export const metadata: Metadata = constructMetadata({
  title: "Video Studio Hub — Watermark Remover, Resizer & Trimmer",
  description:
    "Free client-side video editing tools: Remove Video Watermarks, Resize Video to 9:16 Reels or 16:9 YouTube, Trim & Speed Clips, and Extract Audio to MP3/WAV.",
  path: "/video",
});

export default function VideoHubPage() {
  const tools = [
    {
      title: "Video Editor Studio",
      href: "/creative/video-studio",
      desc: "Clipchamp-style multi-track timeline: upload media, split clips, zoom in/out effects, styled text overlays & music.",
      icon: Film,
      badge: "Pro Timeline",
    },
    {
      title: "Video Watermark Remover",
      href: "/creative/remove-video-watermark",
      desc: "Erase TikTok, Reels, CapCut stamps, timestamps, and logos cleanly with interactive delogo boxes.",
      icon: Video,
      badge: "Delogo",
    },
    {
      title: "Video Resizer & Aspect Ratio",
      href: "/creative/resize-video",
      desc: "Resize videos to 9:16 Reels, 16:9 YouTube, 1:1, or exact pixels with blur or solid color fill.",
      icon: Maximize,
      badge: "9:16 • 16:9",
    },
    {
      title: "Video Trimmer & Speed Editor",
      href: "/creative/video-editor",
      desc: "Trim video clips, adjust playback speed from 0.25x to 4x, mute audio, and export cleanly.",
      icon: Scissors,
      badge: "Trimmer",
    },
    {
      title: "Extract Audio from Video",
      href: "/creative/video-to-audio",
      desc: "Rip clean Stereo or Mono MP3 and WAV audio tracks directly from MP4, WebM, and MOV videos.",
      icon: FileAudio,
      badge: "Rip MP3 / WAV",
    },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            generateCollectionSchema({
              name: "EditsHub Video Editing Studio",
              description:
                "Free client-side browser video tools: Video Editor Studio, Video Watermark Remover, Video Resizer, Video Trimmer, and Video to Audio Extractor.",
              path: "/video",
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
              { name: "Video Studio", path: "/video" },
            ])
          ),
        }}
      />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#121215] text-[11px] font-mono text-[#6b7280] dark:text-[#a1a1aa] mb-3">
            <ShieldCheck className="h-3 w-3 text-[#10b981]" />
            <span>BROWSER VIDEO ENGINE • ZERO UPLOADS</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[#f4f4f5]">
            Video Editing Studio
          </h1>
          <p className="text-xs sm:text-sm text-[#6b7280] dark:text-[#a1a1aa] mt-1.5 leading-relaxed">
            Remove video watermarks, convert social aspect ratios, trim clips, and extract audio tracks privately inside your browser.
          </p>
        </div>

        <Link
          href="/creative"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#121215] text-xs font-medium text-[#111827] dark:text-[#f4f4f5] hover:border-[#fb6b6a] hover:text-[#fb6b6a] transition-colors shrink-0 self-start sm:self-auto"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#fb6b6a]" />
          <span>Open Photo Studio</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Grid of Video Tools */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link key={tool.title} href={tool.href} className="group block">
              <Card
                interactive
                className="p-4 border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215] hover:border-[#fb6b6a] transition-colors h-full flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="h-7 w-7 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#18181c] flex items-center justify-center text-[#111827] dark:text-[#f4f4f5] group-hover:text-[#fb6b6a] transition-colors">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {tool.badge}
                    </Badge>
                  </div>
                  <h2 className="text-xs font-semibold text-[#111827] dark:text-[#f4f4f5] group-hover:text-[#fb6b6a] transition-colors">
                    {tool.title}
                  </h2>
                  <p className="text-[11px] text-[#6b7280] dark:text-[#a1a1aa] mt-1 leading-normal">
                    {tool.desc}
                  </p>
                </div>

                <div className="pt-3 mt-2 border-t border-[#e5e7eb] dark:border-[#27272a] flex items-center justify-between text-[11px] text-[#6b7280] dark:text-[#a1a1aa]">
                  <span className="font-mono text-[10px]">Browser-Accelerated</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#6b7280] dark:text-[#52525b] group-hover:text-[#fb6b6a] transition-colors" />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* AEO Direct Answers */}
      <section className="mt-10 pt-8 border-t border-[#e5e7eb] dark:border-[#27272a] space-y-4">
        <h2 className="text-base sm:text-lg font-bold text-[#111827] dark:text-[#f4f4f5]">
          Video Studio Quick Answers
        </h2>
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
          <div className="p-4 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215]">
            <dt className="font-semibold text-[#111827] dark:text-[#f4f4f5]">
              Can I edit, trim, and filter videos without uploading large files?
            </dt>
            <dd className="text-[#6b7280] dark:text-[#a1a1aa] mt-1 leading-relaxed">
              Yes. Video Editor Studio and Video Trimmer use WebGL shaders, Canvas, and client-side FFmpeg WebAssembly so videos process directly on your machine.
            </dd>
          </div>
          <div className="p-4 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215]">
            <dt className="font-semibold text-[#111827] dark:text-[#f4f4f5]">
              What aspect ratios and effects are supported?
            </dt>
            <dd className="text-[#6b7280] dark:text-[#a1a1aa] mt-1 leading-relaxed">
              Convert videos to 9:16 Reels/Shorts, 16:9 YouTube, 1:1, or custom pixels, and apply 46 WebGL filters, 28 effects, color grading, and 39 animated text presets.
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
