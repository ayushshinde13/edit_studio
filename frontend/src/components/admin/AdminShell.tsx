"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ListOrdered,
  AlertTriangle,
  Settings,
  LogOut,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  Headphones,
  Video,
  Image as ImageIcon,
  ShieldCheck,
  LayoutGrid,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
  exact?: boolean;
  external?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    title: "Monitoring",
    items: [
      {
        label: "Dashboard",
        href: "/admin",
        icon: LayoutDashboard,
        iconColor: "text-[#fb6b6a]",
        exact: true,
      },
      {
        label: "Live Logs",
        href: "/admin/logs",
        icon: ListOrdered,
        iconColor: "text-sky-400",
      },
      {
        label: "Failures & WebGPU",
        href: "/admin/errors",
        icon: AlertTriangle,
        iconColor: "text-amber-400",
      },
    ],
  },
  {
    title: "System",
    items: [
      {
        label: "Settings & Retention",
        href: "/admin/settings",
        icon: Settings,
        iconColor: "text-[#a1a1aa]",
      },
      {
        label: "Privacy Policy",
        href: "/privacy",
        icon: ShieldCheck,
        iconColor: "text-emerald-400",
        external: true,
      },
    ],
  },
  {
    title: "Studios",
    items: [
      {
        label: "All Tools Overview",
        href: "/overview",
        icon: LayoutGrid,
        iconColor: "text-purple-400",
        external: true,
      },
      {
        label: "Audio Hub",
        href: "/overview/audio-hub",
        icon: Headphones,
        iconColor: "text-cyan-400",
        external: true,
      },
      {
        label: "Video Studio",
        href: "/overview/video-studio",
        icon: Video,
        iconColor: "text-rose-400",
        external: true,
      },
      {
        label: "Photo Studio",
        href: "/overview/creative-photo",
        icon: ImageIcon,
        iconColor: "text-amber-300",
        external: true,
      },
    ],
  },
];

interface AdminShellProps {
  children: React.ReactNode;
  signOutAction: () => Promise<void>;
}

export function AdminShell({ children, signOutAction }: AdminShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  // Keep the login screen clean without admin sidebar chrome or prefetched protected links
  if (pathname === "/admin/login") {
    return (
      <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex flex-col font-sans">
        <header className="border-b border-[#27272a] bg-[#121215]">
          <div className="container mx-auto max-w-7xl px-4 h-13 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Image
                src="/logo1.png"
                alt="Edito Logo"
                width={34}
                height={22}
                className="h-5 w-auto object-contain"
                priority
              />
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                Edito Admin
                <span className="text-[9px] font-mono px-1 rounded bg-[#fb6b6a]/10 text-[#fb6b6a] border border-[#fb6b6a]/30">
                  Staff
                </span>
              </span>
            </div>
            <Link
              href="/"
              className="text-xs text-[#a1a1aa] hover:text-white flex items-center gap-1 px-2 py-1 rounded border border-[#27272a]"
            >
              <ExternalLink className="h-3 w-3" />
              Public App
            </Link>
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </div>
    );
  }

  const isActive = (item: NavItem) => {
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const activeTitle =
    ADMIN_NAV_GROUPS.flatMap((g) => g.items).find((item) => isActive(item))?.label || "Admin Console";

  const sidebarContent = (isMobileDrawer = false) => {
    const showLabels = isMobileDrawer || !collapsed;

    return (
      <div className="flex flex-col h-full bg-[#121215] border-r border-[#27272a]">
        {/* Sidebar Header */}
        <div className="h-14 px-3 border-b border-[#27272a] flex items-center justify-between shrink-0">
          <Link
            href="/admin"
            className={`flex items-center gap-2.5 overflow-hidden ${!showLabels ? "justify-center w-full" : ""}`}
          >
            <Image
              src="/logo1.png"
              alt="Edito Logo"
              width={34}
              height={22}
              className="h-5 w-auto object-contain shrink-0"
              priority
            />
            {showLabels && (
              <span className="text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap">
                Edito Admin
                <span className="text-[9px] font-mono px-1 rounded bg-[#fb6b6a]/10 text-[#fb6b6a] border border-[#fb6b6a]/30">
                  Staff
                </span>
              </span>
            )}
          </Link>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-[4px] text-[#a1a1aa] hover:text-white hover:bg-[#18181c]"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className="hidden md:flex p-1.5 rounded-[4px] text-[#a1a1aa] hover:text-white hover:bg-[#18181c] shrink-0"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              {showLabels && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#71717a]">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = !item.external && isActive(item);
                  const linkClasses = [
                    "flex items-center gap-2.5 rounded-[6px] px-2.5 py-2 text-xs font-medium transition-colors",
                    !showLabels ? "justify-center px-2" : "",
                    active
                      ? "bg-[#fb6b6a]/15 text-white border border-[#fb6b6a]/30"
                      : "text-[#a1a1aa] hover:text-white hover:bg-[#18181c] border border-transparent",
                  ].join(" ");

                  if (item.external) {
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (isMobileDrawer) setMobileOpen(false);
                        }}
                        title={!showLabels ? item.label : undefined}
                        className={linkClasses}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${item.iconColor}`} />
                        {showLabels && (
                          <>
                            <span className="flex-1 truncate">{item.label}</span>
                            <ExternalLink className="h-3 w-3 text-[#71717a] shrink-0" />
                          </>
                        )}
                      </Link>
                    );
                  }

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => {
                        if (isMobileDrawer) setMobileOpen(false);
                      }}
                      title={!showLabels ? item.label : undefined}
                      className={linkClasses}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#fb6b6a]" : item.iconColor}`} />
                      {showLabels && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar Footer */}
        <div className="p-2.5 border-t border-[#27272a] space-y-1.5 shrink-0">
          {showLabels && (
            <div className="px-2.5 py-1.5 rounded-[6px] bg-[#09090b] border border-[#27272a] flex items-center justify-between text-[11px]">
              <span className="text-[#a1a1aa]">Staff Session</span>
              <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Active
              </span>
            </div>
          )}

          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            title={!showLabels ? "Public App" : undefined}
            className={`flex items-center gap-2 rounded-[6px] px-2.5 py-2 text-xs text-[#a1a1aa] hover:text-white hover:bg-[#18181c] border border-[#27272a] transition-colors ${
              !showLabels ? "justify-center px-2" : ""
            }`}
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            {showLabels && <span>Public App</span>}
          </Link>

          <form action={signOutAction}>
            <Button
              variant="ghost"
              size="sm"
              type="submit"
              title={!showLabels ? "Sign Out" : undefined}
              className={`w-full h-8 text-xs text-red-400 hover:text-red-300 hover:bg-red-950/40 ${
                !showLabels ? "justify-center px-2" : "justify-start px-2.5"
              }`}
            >
              <LogOut className={`h-3.5 w-3.5 shrink-0 ${showLabels ? "mr-2" : ""}`} />
              {showLabels && <span>Sign Out</span>}
            </Button>
          </form>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-[#f4f4f5] flex font-sans">
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden md:block shrink-0 sticky top-0 h-screen transition-all duration-200 ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">{sidebarContent(true)}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar */}
        <header className="h-14 border-b border-[#27272a] bg-[#121215]/90 backdrop-blur-sm sticky top-0 z-30 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden p-1.5 rounded-[4px] border border-[#27272a] text-[#a1a1aa] hover:text-white hover:bg-[#18181c]"
              aria-label="Open sidebar navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs text-[#71717a] hidden sm:inline">Edito Admin /</span>
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {activeTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-[#a1a1aa] hover:text-white flex items-center gap-1 px-2.5 py-1 rounded border border-[#27272a] bg-[#09090b]"
            >
              <ExternalLink className="h-3 w-3" />
              <span className="hidden sm:inline">Open Studio</span>
            </Link>
          </div>
        </header>

        {/* Admin Page Content */}
        <main className="flex-1 pb-16">{children}</main>
      </div>
    </div>
  );
}
