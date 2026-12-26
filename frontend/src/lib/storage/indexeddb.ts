import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import {
  SESSION_TOKEN_KEY,
  ACTIVE_PROJECT_KEY,
  ACTIVE_TOOL_KEY,
  STUDIO_DB_NAME,
  STUDIO_DB_VERSION,
  initSessionStorage,
  consumePendingColdStartWipe,
  clearPendingColdStartWipe,
  getActiveProjectId,
  setActiveProjectId,
  endSessionAndWipeData,
} from "./sessionManager";

export interface StoredMediaFile {
  id?: string;
  name: string;
  type: string;
  blob: Blob;
  meta?: Record<string, unknown>;
}

export interface StoredProject {
  id: string;
  type: "stems" | "audio_tool" | "photo" | "collage" | "video";
  title: string;
  updatedAt: number;
  sizeBytes: number;
  route?: string;
  toolName?: string;
  category?: "audio" | "image" | "video";
  thumbnailDataUrl?: string;
  state: {
    pitch?: number;
    tempo?: number;
    loopA?: number;
    loopB?: number;
    chords?: Array<{ time: number; chord: string }>;
    markers?: Array<{ time: number; label: string }>;
    notes?: string;
    toolId?: string;
    settings?: Record<string, unknown>;
    stems?: Array<{
      id: string;
      name: string;
      volume: number;
      muted: boolean;
      solo: boolean;
      color?: string;
      iconType?: string;
      waveformSeed?: number;
    }>;
    waveformPeaks?: number[];
    hasSeparated?: boolean;
    duration?: number;
    stemMode?: 2 | 4 | 5;
    bpm?: number;
    trimStart?: number;
    trimEnd?: number;
    [key: string]: unknown;
  };
  audioBlob?: Blob;
  audioFileName?: string;
  audioFileType?: string;
  audioBlobs?: Record<string, Blob>;
  mediaFiles?: StoredMediaFile[];
  imageDataUrl?: string;
}

interface EditoDB extends DBSchema {
  projects: {
    key: string;
    value: StoredProject;
    indexes: {
      "by-updated": number;
      "by-type": string;
    };
  };
  cachedModels: {
    key: string;
    value: {
      modelId: string;
      version: string;
      data: ArrayBuffer;
      timestamp: number;
    };
  };
}

export {
  SESSION_TOKEN_KEY,
  ACTIVE_PROJECT_KEY,
  ACTIVE_TOOL_KEY,
  initSessionStorage,
  getActiveProjectId,
  setActiveProjectId,
  endSessionAndWipeData,
};

const TOOL_PROJECT_KEY_PREFIX = "edito_tool_proj_";
const MAX_BUFFER_COPY_BYTES = 25 * 1024 * 1024;

let dbPromise: Promise<IDBPDatabase<EditoDB>> | null = null;
const activeSavePromises = new Set<Promise<void>>();
const scheduledWorkspaceSaves = new Map<
  string,
  { timer: ReturnType<typeof setTimeout>; opts: SaveToolWorkspaceOptions }
>();
const deletedToolIds = new Set<string>();

function trackSavePromise(promise: Promise<void>): Promise<void> {
  activeSavePromises.add(promise);
  void promise.finally(() => {
    activeSavePromises.delete(promise);
  });
  return promise;
}

export async function awaitPendingProjectSaves(): Promise<void> {
  if (typeof window === "undefined") return;
  const pendingTools = Array.from(scheduledWorkspaceSaves.keys());
  for (const toolId of pendingTools) {
    flushToolWorkspaceSave(toolId);
  }
  while (activeSavePromises.size > 0) {
    await Promise.allSettled(Array.from(activeSavePromises));
  }
}

async function getDB(): Promise<IDBPDatabase<EditoDB>> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("IndexedDB is only available in browser"));
  }
  initSessionStorage();
  if (!dbPromise) {
    dbPromise = openDB<EditoDB>(STUDIO_DB_NAME, STUDIO_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("projects")) {
          const projectStore = db.createObjectStore("projects", { keyPath: "id" });
          projectStore.createIndex("by-updated", "updatedAt");
          projectStore.createIndex("by-type", "type");
        }
        if (!db.objectStoreNames.contains("cachedModels")) {
          db.createObjectStore("cachedModels", { keyPath: "modelId" });
        }
      },
      blocked() {
        dbPromise = null;
      },
      blocking() {
        dbPromise = null;
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }

  const db = await dbPromise;
  if (consumePendingColdStartWipe()) {
    try {
      await db.clear("projects");
    } catch (err) {
      console.warn("Cold-start project wipe notice:", err);
    }
  }
  return db;
}

export function getToolActiveProjectId(toolId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(`${TOOL_PROJECT_KEY_PREFIX}${toolId}`);
  } catch {
    return null;
  }
}

export function setToolActiveProjectId(toolId: string, projectId: string): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(`${TOOL_PROJECT_KEY_PREFIX}${toolId}`, projectId);
  } catch {}
}

export function clearToolActiveProjectId(toolId: string): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(`${TOOL_PROJECT_KEY_PREFIX}${toolId}`);
  } catch {}
}

async function materializeBlob(blob: Blob, fallbackType: string): Promise<Blob> {
  if (!blob || blob.size === 0 || blob.size > MAX_BUFFER_COPY_BYTES) return blob;
  try {
    const bytes = await blob.arrayBuffer();
    return new Blob([bytes], { type: blob.type || fallbackType });
  } catch {
    return blob;
  }
}

/**
 * Saves an active tool workspace in IndexedDB for the current browser session.
 * Keeps active workspaces across all tools (Audio, Photo, Video) simultaneously so
 * switching between tools and Local Projects never loses in-progress media.
 */
export function saveProject(project: StoredProject): Promise<void> {
  return trackSavePromise(
    (async () => {
      try {
        initSessionStorage();
        const safeProject: StoredProject = { ...project };
        const toolId =
          typeof safeProject.state?.toolId === "string"
            ? safeProject.state.toolId
            : safeProject.type;
        if (toolId) deletedToolIds.delete(toolId);

        if (safeProject.audioBlob && safeProject.audioBlob.size > 0) {
          safeProject.audioBlob = await materializeBlob(
            safeProject.audioBlob,
            safeProject.audioFileType || "audio/mpeg"
          );
        }

        if (safeProject.audioBlobs) {
          const nextAudioBlobs: Record<string, Blob> = {};
          for (const [k, b] of Object.entries(safeProject.audioBlobs)) {
            if (b) nextAudioBlobs[k] = await materializeBlob(b, "audio/wav");
          }
          safeProject.audioBlobs = nextAudioBlobs;
        }

        if (Array.isArray(safeProject.mediaFiles) && safeProject.mediaFiles.length > 0) {
          const nextMedia: StoredMediaFile[] = [];
          for (const mf of safeProject.mediaFiles) {
            if (!mf?.blob) continue;
            nextMedia.push({
              ...mf,
              blob: await materializeBlob(mf.blob, mf.type || "application/octet-stream"),
            });
          }
          safeProject.mediaFiles = nextMedia;
        }

        if (!safeProject.sizeBytes || safeProject.sizeBytes <= 0) {
          const mediaSum = (safeProject.mediaFiles || []).reduce(
            (acc, m) => acc + (m.blob?.size || 0),
            0
          );
          const audioSize = safeProject.audioBlob?.size || 0;
          safeProject.sizeBytes = mediaSum + audioSize;
        }

        const db = await getDB();
        await db.put("projects", safeProject);

        setActiveProjectId(safeProject.id, toolId);
        if (toolId) {
          setToolActiveProjectId(toolId, safeProject.id);
        }
      } catch (err) {
        console.error("Failed to save project to IndexedDB:", err);
      }
    })()
  );
}

export async function getProject(id: string): Promise<StoredProject | undefined> {
  try {
    await awaitPendingProjectSaves();
    const db = await getDB();
    return await db.get("projects", id);
  } catch (err) {
    console.error("Failed to get project from IndexedDB:", err);
    return undefined;
  }
}

/**
 * Lists all active session projects sorted newest-first.
 * Waits for any in-flight or debounced saves before reading so navigating immediately
 * from a tool to Local Projects always displays the latest media.
 */
export async function listProjects(): Promise<StoredProject[]> {
  try {
    if (typeof window === "undefined") return [];
    await awaitPendingProjectSaves();
    const db = await getDB();
    const all = await db.getAll("projects");
    return all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch (err) {
    console.error("Failed to list projects from IndexedDB:", err);
    return [];
  }
}

export async function deleteProject(id: string): Promise<void> {
  try {
    if (id.startsWith("tool_")) {
      const tid = id.slice(5);
      deletedToolIds.add(tid);
      cancelScheduledToolWorkspaceSave(tid);
    }
    const db = await getDB();
    const existing = await db.get("projects", id);
    await db.delete("projects", id);
    if (typeof window !== "undefined") {
      if (sessionStorage.getItem(ACTIVE_PROJECT_KEY) === id) {
        sessionStorage.removeItem(ACTIVE_PROJECT_KEY);
      }
      if (sessionStorage.getItem("edito_last_active_project_id") === id) {
        sessionStorage.removeItem("edito_last_active_project_id");
      }
      const toolId = typeof existing?.state?.toolId === "string" ? existing.state.toolId : undefined;
      if (toolId && getToolActiveProjectId(toolId) === id) {
        clearToolActiveProjectId(toolId);
      }
      if (id.startsWith("tool_")) {
        clearToolActiveProjectId(id.slice(5));
      }
      localStorage.removeItem("edito_last_active_project_id");
    }
  } catch (err) {
    console.error("Failed to delete project from IndexedDB:", err);
  }
}

/**
 * Clears all projects from IndexedDB.
 */
export async function clearAllProjects(): Promise<void> {
  try {
    for (const [tid, entry] of scheduledWorkspaceSaves.entries()) {
      clearTimeout(entry.timer);
      scheduledWorkspaceSaves.delete(tid);
    }
    clearPendingColdStartWipe();
    const db = await getDB();
    await db.clear("projects");
    if (typeof window !== "undefined") {
      sessionStorage.removeItem(ACTIVE_PROJECT_KEY);
      sessionStorage.removeItem("edito_last_active_project_id");
      const toRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(TOOL_PROJECT_KEY_PREFIX)) toRemove.push(k);
      }
      for (const k of toRemove) sessionStorage.removeItem(k);
      localStorage.removeItem("edito_last_active_project_id");
    }
  } catch (err) {
    console.error("Failed to clear projects from IndexedDB:", err);
  }
}

export async function createImageThumbnailDataUrl(
  source: Blob | HTMLImageElement | HTMLCanvasElement,
  maxDim = 240
): Promise<string | undefined> {
  if (typeof document === "undefined") return undefined;
  let revokeUrl: string | null = null;
  try {
    let drawable: HTMLImageElement | HTMLCanvasElement;
    let srcW = 0;
    let srcH = 0;

    if (source instanceof Blob) {
      revokeUrl = URL.createObjectURL(source);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Thumbnail timeout")), 800);
        img.onload = () => {
          clearTimeout(timer);
          resolve();
        };
        img.onerror = () => {
          clearTimeout(timer);
          reject(new Error("Thumbnail image load failed"));
        };
        img.src = revokeUrl!;
      });
      drawable = img;
      srcW = img.naturalWidth || img.width;
      srcH = img.naturalHeight || img.height;
    } else if (source instanceof HTMLImageElement) {
      drawable = source;
      srcW = source.naturalWidth || source.width;
      srcH = source.naturalHeight || source.height;
    } else {
      drawable = source;
      srcW = source.width;
      srcH = source.height;
    }

    if (!srcW || !srcH) return undefined;

    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(drawable, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.72);
  } catch {
    return undefined;
  } finally {
    if (revokeUrl) URL.revokeObjectURL(revokeUrl);
  }
}

export async function createVideoThumbnailDataUrl(
  file: Blob,
  maxDim = 240
): Promise<string | undefined> {
  if (typeof document === "undefined") return undefined;
  let url: string | null = null;
  try {
    url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "metadata";
    v.src = url;

    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 900);
      v.addEventListener(
        "loadeddata",
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
      v.addEventListener(
        "error",
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true }
      );
    });

    if (!v.videoWidth || !v.videoHeight) return undefined;
    const scale = Math.min(1, maxDim / Math.max(v.videoWidth, v.videoHeight));
    const w = Math.max(1, Math.round(v.videoWidth * scale));
    const h = Math.max(1, Math.round(v.videoHeight * scale));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(v, 0, 0, w, h);
    return c.toDataURL("image/jpeg", 0.7);
  } catch {
    return undefined;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

export interface SaveToolWorkspaceOptions {
  toolId: string;
  toolName: string;
  category: "audio" | "image" | "video";
  type: StoredProject["type"];
  route: string;
  files: Array<{
    id?: string;
    file: File | Blob;
    name?: string;
    type?: string;
    meta?: Record<string, unknown>;
  }>;
  title?: string;
  thumbnailDataUrl?: string;
  state?: Record<string, unknown>;
}

export function saveToolWorkspace(opts: SaveToolWorkspaceOptions): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!opts.files || opts.files.length === 0) return Promise.resolve();
  deletedToolIds.delete(opts.toolId);

  return trackSavePromise(
    (async () => {
      const projectId = `tool_${opts.toolId}`;
      const mediaFiles: StoredMediaFile[] = opts.files.map((item, idx) => {
        const fallbackName =
          item.file instanceof File ? item.file.name : item.name || `media_${idx + 1}`;
        const mime =
          item.file.type || item.type || (opts.category === "video" ? "video/mp4" : "image/png");
        return {
          id: item.id || `file_${idx}`,
          name: item.name || fallbackName,
          type: mime,
          blob: item.file,
          meta: item.meta,
        };
      });

      const totalBytes = mediaFiles.reduce((acc, m) => acc + (m.blob?.size || 0), 0);
      const firstName = mediaFiles[0]?.name?.replace(/\.[^/.]+$/, "") || opts.toolName;
      const computedTitle =
        opts.title ||
        (mediaFiles.length > 1 ? `${firstName} (+${mediaFiles.length - 1} more)` : firstName);

      let thumb = opts.thumbnailDataUrl;
      if (!thumb && mediaFiles[0]?.blob) {
        if (opts.category === "image" || mediaFiles[0].type.startsWith("image/")) {
          thumb = await createImageThumbnailDataUrl(mediaFiles[0].blob);
        } else if (opts.category === "video" || mediaFiles[0].type.startsWith("video/")) {
          thumb = await createVideoThumbnailDataUrl(mediaFiles[0].blob);
        }
      }

      if (deletedToolIds.has(opts.toolId)) return;

      await saveProject({
        id: projectId,
        type: opts.type,
        category: opts.category,
        toolName: opts.toolName,
        route: opts.route,
        title: computedTitle,
        updatedAt: Date.now(),
        sizeBytes: totalBytes,
        thumbnailDataUrl: thumb,
        mediaFiles,
        state: {
          ...(opts.state || {}),
          toolId: opts.toolId,
          fileCount: mediaFiles.length,
        },
      });
    })()
  );
}

export function scheduleToolWorkspaceSave(
  opts: SaveToolWorkspaceOptions,
  delayMs = 180
): void {
  if (typeof window === "undefined" || !opts.files || opts.files.length === 0) return;
  const existing = scheduledWorkspaceSaves.get(opts.toolId);
  if (existing) clearTimeout(existing.timer);
  const timer = setTimeout(() => {
    scheduledWorkspaceSaves.delete(opts.toolId);
    void saveToolWorkspace(opts);
  }, delayMs);
  scheduledWorkspaceSaves.set(opts.toolId, { timer, opts });
}

export function flushToolWorkspaceSave(toolId: string): void {
  const entry = scheduledWorkspaceSaves.get(toolId);
  if (!entry) return;
  clearTimeout(entry.timer);
  scheduledWorkspaceSaves.delete(toolId);
  void saveToolWorkspace(entry.opts);
}

export function cancelScheduledToolWorkspaceSave(toolId: string): void {
  const entry = scheduledWorkspaceSaves.get(toolId);
  if (!entry) return;
  clearTimeout(entry.timer);
  scheduledWorkspaceSaves.delete(toolId);
}

export async function loadToolWorkspace(
  toolId: string,
  explicitProjectId?: string | null
): Promise<{
  project: StoredProject;
  files: Array<{ id?: string; file: File; meta?: Record<string, unknown> }>;
} | null> {
  if (typeof window === "undefined") return null;
  await awaitPendingProjectSaves();
  const candidateId = explicitProjectId || getToolActiveProjectId(toolId) || `tool_${toolId}`;
  const project = await getProject(candidateId);
  if (!project) return null;

  const projectToolId = typeof project.state?.toolId === "string" ? project.state.toolId : undefined;
  if (projectToolId && projectToolId !== toolId) return null;

  const files: Array<{ id?: string; file: File; meta?: Record<string, unknown> }> = [];
  if (Array.isArray(project.mediaFiles)) {
    for (const mf of project.mediaFiles) {
      if (!mf?.blob) continue;
      files.push({
        id: mf.id,
        file: new File([mf.blob], mf.name, { type: mf.type || mf.blob.type }),
        meta: mf.meta,
      });
    }
  } else if (project.audioBlob) {
    files.push({
      file: new File([project.audioBlob], project.audioFileName || `${project.title}.mp3`, {
        type: project.audioFileType || project.audioBlob.type || "audio/mpeg",
      }),
    });
  }

  if (files.length === 0) return null;
  return { project, files };
}

export async function clearToolWorkspace(toolId: string): Promise<void> {
  await deleteProject(`tool_${toolId}`);
}

export async function cacheModelBuffer(
  modelId: string,
  version: string,
  data: ArrayBuffer
): Promise<void> {
  const db = await getDB();
  await db.put("cachedModels", {
    modelId,
    version,
    data,
    timestamp: Date.now(),
  });
}

export async function getCachedModelBuffer(modelId: string): Promise<ArrayBuffer | null> {
  const db = await getDB();
  const record = await db.get("cachedModels", modelId);
  return record ? record.data : null;
}
