import type { Metadata } from "next";
import Link from "next/link";
import {
  Wand2,
  Maximize,
  Eraser,
  Sparkles,
  Grid,
  ShieldCheck,
  Flame,
  ArrowRight,
  Smile,
  Video,
  Minimize2,
  Type,
} from "lucide-react";
import { Card } from "@/design-system/primitives/card";
import { Badge } from "@/design-system/primitives/badge";
import { constructMetadata } from "@/lib/seo/metadata";
import { generateCollectionSchema, generateBreadcrumbSchema } from "@/lib/seo/schema";

export const metadata: Metadata = constructMetadata({
  title: "Photo Studio Hub — Free Browser Image & Retouch Tools",
  description:
    "Free client-side photo tools: Canvas Photo Editor, Bulk Image Resizer, Watermark Remover, Background Replacer, Collage Maker, Filters, and Face Retouch.",
  path: "/creative",
});

export default function CreativeHubPage() {
  const tools = [
    {
      title: "Photo Editor",
      href: "/creative/image-editor",
      desc: "Edit existing text inside images, bold or color specific words, overlay brand logos, and export PNG/JPG/WebP.",
      icon: Type,
      badge: "Edit Text & Logo",
    },
    {
      title: "Photo Canvas Editor",
      href: "/creative/photo-editor",
      desc: "Crop, rotate, adjust levels (brightness, contrast, saturation), and draw on canvas.",
      icon: Wand2,
      badge: "Canvas",
    },
    {
      title: "Image Compressor",
      href: "/creative/compress-image",
      desc: "Shrink JPG, PNG & WebP photos to exact target KB sizes (50KB, 100KB) or custom quality.",
      icon: Minimize2,
      badge: "Target KB",
    },
    {
      title: "Bulk Image Resizer",
      href: "/creative/resize-image",
      desc: "Batch resize up to 50 photos, Lanczos3 downscaling, social presets, and ZIP export.",
      icon: Maximize,
      badge: "Batch ZIP",
    },
    {
      title: "Watermark & Object Remover",
      href: "/creative/remove-watermark",
      desc: "Brush mask unwanted watermarks; local inpainting erases marks seamlessly.",
      icon: Eraser,
      badge: "Smart Inpaint",
    },
    {
      title: "Background Remover & Replacer",
      href: "/creative/remove-background",
      desc: "Automatic subject extraction, transparent PNG export, and studio color replacement.",
      icon: Sparkles,
      badge: "Cutout",
    },
    {
      title: "Photo Collage Maker",
      href: "/creative/make-collage",
      desc: "Grid templates, customizable spacing, border radius, and framing palettes.",
      icon: Grid,
      badge: "Grid Layout",
    },
    {
      title: "Aesthetic Effects & Filters",
      href: "/creative/apply-effects",
      desc: "Real-time canvas shaders: Vintage 1980, Cyberpunk Neon, Vignette, and RGB Glitch.",
      icon: Flame,
      badge: "Shaders",
    },
    {
      title: "Face & Skin Retouch",
      href: "/creative/retouch",
      desc: "Smooth skin texture, reduce blemishes, brighten eyes and smile with interactive before/after split.",
      icon: Smile,
      badge: "Portrait",
    },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            generateCollectionSchema({
              name: "EditsHub Creative Photo Studio",
              description:
                "Free client-side photo tools: Photo Editor, Bulk Image Resizer, Watermark Remover, Background Remover, Collage Maker, Shaders & Portrait Retouch.",
              path: "/creative",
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
              { name: "Photo Studio", path: "/creative" },
            ])
          ),
        }}
      />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#121215] text-[11px] font-mono text-[#6b7280] dark:text-[#a1a1aa] mb-3">
            <ShieldCheck className="h-3 w-3 text-[#10b981]" />
            <span>CANVAS &amp; NEURAL MODELS • ZERO UPLOADS</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-[#f4f4f5]">
            Creative Photo Studio
          </h1>
          <p className="text-xs sm:text-sm text-[#6b7280] dark:text-[#a1a1aa] mt-1.5 leading-relaxed">
            High-precision image editing, background removal, resizing, and retouching running privately inside your browser memory.
          </p>
        </div>

        <Link
          href="/video"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] border border-[#e5e7eb] dark:border-[#27272a] bg-[#fbfbfb] dark:bg-[#121215] text-xs font-medium text-[#111827] dark:text-[#f4f4f5] hover:border-[#fb6b6a] hover:text-[#fb6b6a] transition-colors shrink-0 self-start sm:self-auto"
        >
          <Video className="h-3.5 w-3.5 text-[#fb6b6a]" />
          <span>Open Video Studio</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Grid of Tools */}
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
          Photo Studio Quick Answers
        </h2>
        <dl className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
          <div className="p-4 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215]">
            <dt className="font-semibold text-[#111827] dark:text-[#f4f4f5]">
              How do I remove a background or watermark without uploading photos?
            </dt>
            <dd className="text-[#6b7280] dark:text-[#a1a1aa] mt-1 leading-relaxed">
              Open Background Remover or Watermark Remover in EditsHub — all neural masking and canvas inpainting run locally in your browser memory.
            </dd>
          </div>
          <div className="p-4 rounded-[8px] border border-[#e5e7eb] dark:border-[#27272a] bg-white dark:bg-[#121215]">
            <dt className="font-semibold text-[#111827] dark:text-[#f4f4f5]">
              Which image formats can I resize and export?
            </dt>
            <dd className="text-[#6b7280] dark:text-[#a1a1aa] mt-1 leading-relaxed">
              Upload JPG, PNG, WebP, AVIF, or GIF files and export crisp JPG, PNG, WebP, or batch ZIP archives with custom quality control.
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
