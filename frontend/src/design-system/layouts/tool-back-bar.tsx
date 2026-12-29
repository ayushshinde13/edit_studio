"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, LayoutGrid } from "lucide-react";
import { AUDIO_TOOLS, CREATIVE_TOOLS } from "@/config/tools";

interface SiblingToolLink {
  label: string;
  href: string;
}

const VIDEO_TOOL_ROUTES: SiblingToolLink[] = [
  { label: "Video Editor Studio", href: "/creative/video-studio" },
  { label: "Trim & Speed", href: "/creative/video-editor" },
  { label: "Resize Video", href: "/creative/resize-video" },
  { label: "Watermark Remover", href: "/creative/remove-video-watermark" },
  { label: "Video to Audio", href: "/creative/video-to-audio" },
];

const VIDEO_PREFIXES = [
  "/creative/video-studio",
  "/creative/video-editor",
  "/creative/resize-video",
  "/creative/remove-video-watermark",
  "/creative/video-to-audio",
  "/video-to-audio",
];

const PHOTO_TOOL_ROUTES: SiblingToolLink[] = CREATIVE_TOOLS.filter(
  (t) => !VIDEO_PREFIXES.some((p) => t.route.startsWith(p))
).map((t) => ({ label: t.name, href: t.route }));

const AUDIO_TOOL_ROUTES: SiblingToolLink[] = [
  { label: "Stem Separator", href: "/stems" },
  { label: "Vocal Remover", href: "/vocal-remover" },
  ...AUDIO_TOOLS.map((t) => ({ label: t.name, href: t.route })),
];

export function ToolBackBar() {
  const pathname = usePathname();
  if (!pathname) return null;

  // Do not show on Home/Overview, Hub index pages, Local Projects, Settings, Privacy, or Admin
  const normalized = pathname.replace(/\/+$/, "") || "/";
  const isHubOrRoot =
    normalized === "/" ||
    normalized === "/audio" ||
    normalized === "/creative" ||
    normalized === "/video" ||
    normalized === "/studio" ||
    normalized === "/settings" ||
    normalized === "/privacy" ||
    normalized.startsWith("/overview") ||
    normalized.startsWith("/admin");

  if (isHubOrRoot) return null;

  const isVideoTool = VIDEO_PREFIXES.some((p) => normalized.startsWith(p));
  const isAudioTool =
    normalized.startsWith("/audio/") ||
    normalized === "/stems" ||
    normalized === "/vocal-remover";
  const isPhotoTool = normalized.startsWith("/creative/") && !isVideoTool;

  if (!isVideoTool && !isAudioTool && !isPhotoTool) {
    return null;
  }

  const hubHref = isVideoTool ? "/video" : isAudioTool ? "/audio" : "/creative";
  const hubLabel = isVideoTool
    ? "Video Studio"
    : isAudioTool
      ? "Audio Hub"
      : "Photo Studio";
  const siblings = isVideoTool
    ? VIDEO_TOOL_ROUTES
    : isAudioTool
      ? AUDIO_TOOL_ROUTES
      : PHOTO_TOOL_ROUTES;

  return (
    <div className="relative z-20 w-full border-b border-[var(--border)] bg-transparent backdrop-blur-md">
      <div className="container mx-auto max-w-7xl px-4 py-2 flex items-center gap-2.5">
        {/* Primary Back Button */}
        <Link
          href={hubHref}
          className="inline-flex shrink-0 items-center gap-1.5 h-7 px-3 rounded-[6px] glass-subtle text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-btn)]/55 hover:text-[var(--accent-text)] transition-colors"
          title={`Back to ${hubLabel} tools`}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back</span>
          <span className="hidden sm:inline text-[var(--text-muted)] font-normal">
            to {hubLabel}
          </span>
        </Link>

        <span
          aria-hidden="true"
          className="h-4 w-px shrink-0 bg-[var(--border)]"
        />

        {/* Quick Tool Switcher Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5 flex-1">
          <Link
            href={hubHref}
            className="inline-flex shrink-0 items-center gap-1 h-7 px-2.5 rounded-[6px] border border-transparent text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[rgba(20,22,31,0.05)] dark:hover:bg-[var(--bg-elevated)] transition-colors"
            title={`View all ${hubLabel} tools`}
          >
            <LayoutGrid className="h-3 w-3" />
            <span>All Tools</span>
          </Link>

          {siblings.map((tool) => {
            const active =
              normalized === tool.href ||
              (tool.href === "/creative/video-to-audio" &&
                normalized === "/video-to-audio");
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className={`inline-flex shrink-0 items-center h-7 px-2.5 rounded-[6px] border text-[11px] transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] dark:bg-[var(--bg-burgundy)] text-[var(--accent-text)] border-[var(--accent-btn)]/40 font-semibold"
                    : "glass-subtle text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--accent-btn)]/35"
                }`}
              >
                {tool.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
