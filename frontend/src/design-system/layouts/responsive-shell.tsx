"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { NavigationBar } from "./navigation-bar";
import { ToolBackBar } from "./tool-back-bar";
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
    <div className="relative min-h-screen flex flex-col bg-transparent text-[var(--text-primary)] dark:text-[var(--text-primary)] overflow-x-clip">
      {/* Multi-layer Ambient Blurred Background Depth (Strictly behind UI cards, text & icons stay sharp) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Light Mode neutral soft ambient depth orbs (zero pink/color cast) */}
        <div
          className="dark:hidden absolute -top-28 -right-24 h-[440px] w-[440px] rounded-full blur-[100px]"
          style={{ background: "radial-gradient(circle, rgba(15, 23, 42, 0.035) 0%, transparent 70%)" }}
        />
        <div
          className="dark:hidden absolute top-[38%] -left-32 h-[420px] w-[420px] rounded-full blur-[105px]"
          style={{ background: "radial-gradient(circle, rgba(148, 163, 184, 0.065) 0%, transparent 72%)" }}
        />
        <div
          className="dark:hidden absolute -bottom-24 right-[18%] h-[360px] w-[360px] rounded-full blur-[95px]"
          style={{ background: "radial-gradient(circle, rgba(100, 116, 139, 0.035) 0%, transparent 70%)" }}
        />

        {/* Dark Mode soft burgundy / maroon depth orbs */}
        <div
          className="hidden dark:block absolute -top-28 -right-24 h-[480px] w-[480px] rounded-full blur-[110px]"
          style={{ background: "radial-gradient(circle, rgba(116, 21, 34, 0.34) 0%, transparent 70%)" }}
        />
        <div
          className="hidden dark:block absolute top-[42%] -left-28 h-[420px] w-[420px] rounded-full blur-[110px]"
          style={{ background: "radial-gradient(circle, rgba(74, 16, 24, 0.32) 0%, transparent 72%)" }}
        />
        <div
          className="hidden dark:block absolute -bottom-28 right-[20%] h-[360px] w-[360px] rounded-full blur-[100px]"
          style={{ background: "radial-gradient(circle, rgba(255, 91, 99, 0.08) 0%, transparent 70%)" }}
        />
      </div>

      <NavigationBar onOpenQuickCreate={() => setQuickCreateOpen(true)} />
      <ToolBackBar />
      <main className="relative z-10 flex-1">{children}</main>
      <Footer onOpenQuickCreate={() => setQuickCreateOpen(true)} />

      {/* PRD Section 4.2 Quick Start File Drop & Routing Modal */}
      <CreateQuickStartModal open={quickCreateOpen} onOpenChange={setQuickCreateOpen} />
    </div>
  );
}

