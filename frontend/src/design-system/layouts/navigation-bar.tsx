"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Sun,
  Moon,
  Search,
  Home,
  Music2,
  Palette,
  Video,
  FolderHeart,
  Menu,
  X,
  ArrowRight,
  Plus,
} from "lucide-react";
import { Button } from "../primitives/button";
import { TOOLS } from "@/config/tools";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";

interface NavigationBarProps {
  onOpenQuickCreate?: () => void;
}

export function NavigationBar({ onOpenQuickCreate }: NavigationBarProps = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  // Command palette & mobile/tablet drawer state
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [openForPath, setOpenForPath] = React.useState<string | null>(null);
  const mobileMenuOpen = openForPath === pathname;
  const headerRef = React.useRef<HTMLElement>(null);
  const [searchQuery, setSearchQuery] = React.useState("");

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpenForPath(null);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenForPath(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  const navTabs = [
    { label: "Overview", href: "/", icon: Home },
    { label: "Audio Hub", href: "/audio", icon: Music2 },
    { label: "Photo Studio", href: "/creative", icon: Palette },
    { label: "Video Studio", href: "/video", icon: Video },
    { label: "Local Projects", href: "/studio", icon: FolderHeart },
  ];

  const videoRoutePrefixes = [
    "/video",
    "/creative/video-studio",
    "/creative/remove-video-watermark",
    "/creative/resize-video",
    "/creative/video-editor",
    "/creative/video-to-audio",
  ];
  const isVideoRoute = videoRoutePrefixes.some((prefix) => pathname.startsWith(prefix));

  const filteredTools = TOOLS.filter(
    (t) =>
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.shortDesc.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-0 z-40 w-full border-b glass-nav"
      >
        <div className="container mx-auto flex h-13 max-w-7xl items-center justify-between px-4">
          {/* Left: Brand mark */}
          <div className="flex items-center gap-4">
            <Link href="/" className="flex items-center gap-2.5 group">
              <Image
                src="/logo1.png"
                alt="EditsHub Logo"
                width={38}
                height={24}
                className="h-6 w-auto object-contain transition-transform duration-200 group-hover:scale-105"
                priority
              />
              <span className="font-bold text-base tracking-tight text-[var(--text-primary)] dark:text-[var(--text-primary)] leading-none select-none">
                EditsHub
              </span>
            </Link>
          </div>

          {/* Center: Hub tabs (Desktop >= 1024px) */}
          <nav className="hidden lg:flex items-center gap-1">
            {navTabs.map((tab) => {
              const isActive =
                tab.href === "/"
                  ? pathname === "/" || pathname === "/overview"
                  : tab.href === "/video"
                    ? isVideoRoute
                    : tab.href === "/creative"
                      ? pathname.startsWith("/creative") && !isVideoRoute
                      : pathname.startsWith(tab.href);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`px-3 py-1.5 text-xs font-medium rounded-[4px] transition-colors ${
                    isActive
                      ? "text-[var(--accent-text)] bg-[var(--accent-soft)] dark:text-[var(--accent-text)] dark:bg-[var(--bg-burgundy)] font-semibold"
                      : "text-[#4A5060] dark:text-[var(--text-muted)] hover:text-[var(--text-primary)] dark:hover:text-[var(--text-primary)] hover:bg-[rgba(20,22,31,0.05)] dark:hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Command bar, Theme Toggler, Mobile/Tablet Hamburger */}
          <div className="flex items-center gap-2">
            {/* Quick Create (+) button (PRD Section 4.2) */}
            {onOpenQuickCreate && (
              <Button
                variant="default"
                size="sm"
                onClick={onOpenQuickCreate}
                className="hidden sm:flex items-center gap-1.5 text-xs h-7 px-2.5 bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white font-semibold"
              >
                <Plus className="h-3 w-3" />
                <span>Create</span>
              </Button>
            )}

            {/* Global Command palette trigger (Cmd + K) */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCommandOpen(true)}
              className="hidden sm:flex items-center gap-2 text-xs h-7 px-2 glass-subtle text-[var(--text-muted)] dark:text-[var(--text-muted)] hover:text-[var(--text-primary)] dark:hover:text-[var(--text-primary)]"
            >
              <Search className="h-3 w-3" />
              <span>Quick Search</span>
              <kbd className="pointer-events-none inline-flex h-4 select-none items-center gap-0.5 rounded border border-[var(--border)] dark:border-[var(--border)] bg-[var(--bg-panel)] dark:bg-[var(--bg-elevated)] px-1 font-mono text-[9px] font-medium text-[var(--text-muted)] dark:text-[var(--text-muted)]">
                ⌘K
              </kbd>
            </Button>

            {/* Mobile search trigger (< 640px) */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="sm:hidden h-7 w-7 rounded-[4px] glass-subtle flex items-center justify-center text-[var(--text-muted)] dark:text-[var(--text-muted)] hover:text-[var(--text-primary)] dark:hover:text-[var(--text-primary)] transition-colors"
              aria-label="Quick search"
            >
              <Search className="h-3.5 w-3.5" />
            </button>

            {/* Theme Toggler (Zero Layout Shift) */}
            {mounted && (
              <button
                type="button"
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="h-7 w-7 rounded-[4px] glass-subtle flex items-center justify-center text-[var(--text-muted)] dark:text-[var(--text-muted)] hover:text-[var(--text-primary)] dark:hover:text-[var(--text-primary)] transition-colors"
                aria-label="Toggle theme"
              >
                {theme === "dark" ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            {/* Mobile & Tablet Hamburger Menu Button (< 1024px) */}
            <button
              type="button"
              onClick={() => setOpenForPath((prev) => (prev === pathname ? null : pathname))}
              className="lg:hidden h-7 w-7 rounded-[4px] glass-subtle flex items-center justify-center text-[var(--text-primary)] dark:text-[var(--text-primary)] transition-colors"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Slide-down Navigation Menu (< 1024px) */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[var(--glass-nav-border)] glass-modal px-4 py-3 space-y-1.5">
            <nav className="grid grid-cols-1 sm:grid-cols-2 gap-1.5" aria-label="Mobile and tablet navigation">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive =
                  tab.href === "/"
                    ? pathname === "/" || pathname === "/overview"
                    : tab.href === "/video"
                      ? isVideoRoute
                      : tab.href === "/creative"
                        ? pathname.startsWith("/creative") && !isVideoRoute
                        : pathname.startsWith(tab.href);
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    onClick={() => setOpenForPath(null)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-[6px] transition-colors ${
                      isActive
                        ? "text-[var(--accent-text)] bg-[var(--accent-soft)] dark:text-[var(--accent-text)] dark:bg-[var(--bg-burgundy)] font-semibold border border-[var(--accent-text)]/20 dark:border-[var(--bg-maroon)]"
                        : "text-[#4A5060] dark:text-[var(--text-muted)] hover:text-[var(--text-primary)] dark:hover:text-[var(--text-primary)] hover:bg-[rgba(20,22,31,0.05)] dark:hover:bg-[var(--bg-elevated)] border border-transparent"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{tab.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Mobile-only quick actions row (< 640px) */}
            <div className="sm:hidden pt-2 mt-2 border-t border-[var(--border)] dark:border-[var(--border)] flex items-center gap-2">
              {onOpenQuickCreate && (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => {
                    setOpenForPath(null);
                    onOpenQuickCreate();
                  }}
                  className="flex-1 h-8 text-xs bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white font-semibold"
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  Create Project
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setOpenForPath(null);
                  setCommandOpen(true);
                }}
                className="flex-1 h-8 text-xs border-black/[0.08] dark:border-[var(--border)] text-[var(--text-muted)] dark:text-[var(--text-muted)]"
              >
                <Search className="h-3.5 w-3.5 mr-1.5" />
                Quick Search
              </Button>
            </div>
          </div>
        )}
      </header>

      {/* Command Palette Dialog Modal */}
      <Dialog open={commandOpen} onOpenChange={setCommandOpen}>
        <DialogContent className="max-w-xl p-0 glass-modal overflow-hidden rounded-[8px]">
          <div className="flex items-center border-b border-[var(--border)]/70 px-3">
            <Search className="h-4 w-4 text-[#6b7280] dark:text-[var(--text-muted)]" />
            <input
              type="text"
              placeholder="Search tools, actions, stem split, photo canvas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent p-3 text-xs text-[#111827] dark:text-[var(--text-primary)] placeholder:text-[#6b7280] dark:placeholder:text-[#52525b] focus:outline-none"
              autoFocus
            />
            <kbd className="text-[10px] font-mono text-[#6b7280] dark:text-[var(--text-muted)] border border-[#e5e7eb] dark:border-[var(--border)] px-1.5 py-0.5 rounded">
              ESC
            </kbd>
          </div>

          <div className="max-h-80 overflow-y-auto p-2 space-y-1">
            {filteredTools.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
                No matching tools found.
              </div>
            ) : (
              filteredTools.map((tool) => (
                <button
                  key={tool.id}
                  onClick={() => {
                    setCommandOpen(false);
                    router.push(tool.route);
                  }}
                  className="w-full flex items-center justify-between p-2 rounded-[6px] text-left hover:bg-[#f4f4f5] dark:hover:bg-[var(--bg-burgundy)]/45 border border-transparent dark:hover:border-[var(--bg-maroon)] group transition-colors"
                >
                  <div>
                    <div className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] group-hover:text-[#fb6b6a] dark:group-hover:text-[var(--accent-hover)] transition-colors">
                      {tool.name}
                    </div>
                    <div className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)]">
                      {tool.shortDesc}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[#6b7280] dark:text-[var(--text-muted)] group-hover:text-[#fb6b6a] dark:group-hover:text-[var(--accent-hover)] transition-colors" />
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

