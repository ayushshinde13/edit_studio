"use client";

import * as React from "react";
import Link from "next/link";
import {
  FolderHeart,
  Trash2,
  ExternalLink,
  Plus,
  Clock,
  HardDrive,
  ShieldCheck,
  Music2,
  Image as ImageIcon,
  Video,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Card } from "@/design-system/primitives/card";
import { Badge } from "@/design-system/primitives/badge";
import {
  listProjects,
  deleteProject,
  clearAllProjects,
  endSessionAndWipeData,
  type StoredProject,
} from "@/lib/storage/indexeddb";
import { formatBytes } from "@/lib/utils";

function resolveProjectHref(project: StoredProject): string {
  if (project.route) {
    const sep = project.route.includes("?") ? "&" : "?";
    return `${project.route}${sep}projectId=${encodeURIComponent(project.id)}`;
  }
  if (project.type === "stems") {
    return `/stems?projectId=${encodeURIComponent(project.id)}`;
  }
  if (project.type === "audio_tool") {
    return `/audio/${project.state?.toolId || "cutter"}?projectId=${encodeURIComponent(project.id)}`;
  }
  if (project.type === "video") {
    return `/creative/${project.state?.toolId || "video-editor"}?projectId=${encodeURIComponent(project.id)}`;
  }
  return `/creative/${project.state?.toolId || "photo-editor"}?projectId=${encodeURIComponent(project.id)}`;
}

function getCategoryMeta(project: StoredProject) {
  const cat =
    project.category ||
    (project.type === "video"
      ? "video"
      : project.type === "photo" || project.type === "collage"
      ? "image"
      : "audio");
  if (cat === "video") {
    return {
      label: project.toolName || "Video Studio",
      badgeClass: "bg-purple-500/15 text-purple-400 border-purple-500/30 dark:bg-[#4A1018] dark:text-[#FF737A] dark:border-[#741522]",
      Icon: Video,
    };
  }
  if (cat === "image") {
    return {
      label: project.toolName || "Photo Studio",
      badgeClass: "bg-sky-500/15 text-sky-400 border-sky-500/30 dark:bg-[#18181B] dark:text-[#F5F5F5] dark:border-[#741522]",
      Icon: ImageIcon,
    };
  }
  return {
    label: project.toolName || (project.type === "stems" ? "Stem Separator" : "Audio Studio"),
    badgeClass: "bg-[#fb6b6a]/15 text-[#fb6b6a] border-[#fb6b6a]/30 dark:bg-[#4A1018] dark:text-[#FF5B63] dark:border-[#741522]",
    Icon: Music2,
  };
}

function getProjectSubtitle(project: StoredProject): string {
  if (project.state?.stems) {
    return `${project.state.stems.length} stems • ${project.state.hasSeparated ? "Separated" : "Uploaded"}`;
  }
  const fileCount = project.mediaFiles?.length || (project.audioBlob ? 1 : 0);
  if (fileCount > 1) {
    return `${fileCount} media files stored in session`;
  }
  if (project.state?.toolId) {
    return `Active workspace (${project.state.toolId})`;
  }
  return "Active session media";
}

export default function StudioPage() {
  const [projects, setProjects] = React.useState<StoredProject[]>([]);
  const [loading, setLoading] = React.useState(true);

  const loadProjects = React.useCallback(async () => {
    try {
      const projs = await listProjects();
      setProjects(projs);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    listProjects()
      .then((projs) => {
        if (!cancelled) setProjects(projs);
      })
      .catch((e) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDelete = async (id: string) => {
    if (confirm("Remove this active project from your current session?")) {
      await deleteProject(id);
      await loadProjects();
    }
  };

  const handleWipeSession = async () => {
    if (confirm("End session and wipe all stored project data from this browser?")) {
      await clearAllProjects();
      endSessionAndWipeData();
      setProjects([]);
    }
  };

  const totalSize = projects.reduce((sum, p) => sum + (p.sizeBytes || 0), 0);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-[#e5e7eb] dark:border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <FolderHeart className="h-5 w-5 text-[#fb6b6a]" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111827] dark:text-[var(--text-primary)]">
              Local Studio Projects
            </h1>
          </div>
          <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
            In-Progress Session Workspaces: Media across Audio, Photo, and Video tools stays saved while you switch tools, and is wiped automatically when your browser session ends.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {projects.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleWipeSession}
              className="text-red-500 hover:text-red-400 h-8 text-xs"
            >
              <Trash2 className="h-3 w-3 mr-1" />
              Wipe All &amp; End Session
            </Button>
          )}
          <Button asChild size="sm" className="h-8 text-xs px-3">
            <Link href="/overview">
              <Plus className="h-3.5 w-3.5 mr-1" />
              Explore Tools
            </Link>
          </Button>
        </div>
      </div>

      {/* Storage & Privacy Status Meter */}
      <div className="p-3.5 rounded-[6px] border glass-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <HardDrive className="h-4 w-4 text-[#6b7280] dark:text-[var(--text-muted)]" />
          <div>
            <span className="font-medium text-[#111827] dark:text-[var(--text-primary)]">
              Active Session Storage:{" "}
            </span>
            <span className="font-mono text-[#fb6b6a] font-semibold">{formatBytes(totalSize)}</span>
            <span className="text-[#6b7280] dark:text-[var(--text-muted)] ml-2">
              ({projects.length} {projects.length === 1 ? "active project" : "active projects"} in session)
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-[#10b981] font-medium">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>100% Browser IndexedDB • Zero Server Upload</span>
        </div>
      </div>

      {/* Projects List */}
      {loading ? (
        <div className="py-16 text-center text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
          Loading active workspaces...
        </div>
      ) : projects.length === 0 ? (
        <Card className="p-12 text-center border-dashed glass-card">
          <FolderHeart className="h-10 w-10 text-[#6b7280] dark:text-[#52525b] mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#111827] dark:text-[var(--text-primary)]">
            No active project in this session
          </h3>
          <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] max-w-md mx-auto mt-1 mb-4">
            Open any Audio, Photo, or Video tool and upload your media. Your active files and edits will stay saved here while you work and automatically erase when you close the browser.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild size="sm">
              <Link href="/audio">Audio Hub</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/creative">Photo Studio</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/video">Video Studio</Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => {
            const meta = getCategoryMeta(project);
            const Icon = meta.Icon;
            const href = resolveProjectHref(project);

            return (
              <Card
                key={project.id}
                className="overflow-hidden glass-card flex flex-col justify-between"
              >
                <div>
                  {/* Thumbnail or Media Type Header */}
                  <div className="h-32 w-full bg-[#f4f4f5] dark:bg-[var(--bg-elevated)] border-b border-[#e5e7eb] dark:border-[var(--border)] flex items-center justify-center overflow-hidden relative">
                    {project.thumbnailDataUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={project.thumbnailDataUrl}
                        alt={project.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-[#6b7280] dark:text-[var(--text-muted)]">
                        <Icon className="h-7 w-7 text-[#fb6b6a]" />
                        <span className="text-[10px] font-mono uppercase tracking-wider">
                          {meta.label}
                        </span>
                      </div>
                    )}
                    <Badge
                      variant="secondary"
                      className={`absolute top-2 left-2 text-[10px] border ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </Badge>
                    <span className="absolute top-2 right-2 text-[10px] bg-black/65 text-white px-1.5 py-0.5 rounded font-mono flex items-center gap-1">
                      <Clock className="h-2.5 w-2.5" />
                      {new Date(project.updatedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>

                  <div className="p-4 pb-2">
                    <h3 className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] truncate">
                      {project.title}
                    </h3>
                    <p className="text-[11px] text-[#6b7280] dark:text-[var(--text-muted)] mt-0.5">
                      {getProjectSubtitle(project)}
                    </p>
                  </div>
                </div>

                <div className="px-4 py-3 mt-2 border-t border-[#e5e7eb] dark:border-[var(--border)] flex items-center justify-between text-xs">
                  <span className="font-mono text-[10px] text-[#6b7280] dark:text-[var(--text-muted)]">
                    {formatBytes(project.sizeBytes || 0)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDelete(project.id)}
                      className="p-1.5 rounded text-red-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      title="Delete project from session"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <Button asChild size="sm" className="h-7 text-[11px] px-2.5 bg-[#fb6b6a] hover:bg-[#e55352] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] text-white">
                      <Link href={href}>
                        <ExternalLink className="h-3 w-3 mr-1" />
                        Resume Work
                      </Link>
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
