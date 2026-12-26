"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { NavigationBar } from "./navigation-bar";
import { Footer } from "./footer";
import { CreateQuickStartModal } from "@/components/CreateQuickStartModal";
import { initSessionStorage } from "@/lib/storage/sessionManager";
import { analytics } from "@/lib/analytics/tracker";

export function ResponsiveShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [quickCreateOpen, setQuickCreateOpen] = React.useState(false);

  // Initialize session lifecycle & privacy cleanup
  React.useEffect(() => {
    initSessionStorage();
  }, []);

  const isAdmin = pathname.startsWith("/admin");

  React.useEffect(() => {
    if (isAdmin) return;
    const videoPrefixes = [
      "/video",
      "/creative/video-studio",
      "/creative/remove-video-watermark",
      "/creative/resize-video",
      "/creative/video-editor",
      "/creative/video-to-audio",
    ];
    const isVideo = videoPrefixes.some((p) => pathname.startsWith(p));
    const isAudio =
      pathname.startsWith("/audio") ||
      pathname.startsWith("/stems") ||
      pathname.startsWith("/vocal-remover") ||
      pathname.startsWith("/video-to-audio");
    const isImage = pathname.startsWith("/creative") && !isVideo;
    const category = isVideo ? "video" : isAudio ? "audio" : isImage ? "image" : "general";
    const segments = pathname.split("/").filter(Boolean);
    const tool = segments.length > 0 ? segments[segments.length - 1] : "home";
    const hasWebGpu = typeof navigator !== "undefined" && "gpu" in navigator;

    analytics.track({
      action: segments.length > 1 || isAudio || isImage || isVideo ? "tool_open" : "page_view",
      category,
      tool,
      backend_used: hasWebGpu ? "webgpu" : "wasm",
      metadata: { webgpu_supported: hasWebGpu, path: pathname },
    });
  }, [pathname, isAdmin]);

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] dark:bg-[#09090b] text-[var(--text-primary)] dark:text-[#f4f4f5]">
      <NavigationBar onOpenQuickCreate={() => setQuickCreateOpen(true)} />
      <main className="flex-1">{children}</main>
      <Footer onOpenQuickCreate={() => setQuickCreateOpen(true)} />

      {/* PRD Section 4.2 Quick Start File Drop & Routing Modal */}
      <CreateQuickStartModal open={quickCreateOpen} onOpenChange={setQuickCreateOpen} />
    </div>
  );
}

