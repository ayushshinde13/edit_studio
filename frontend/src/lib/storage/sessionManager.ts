// Session Lifecycle & Privacy Management
// Guarantees Session Isolation and Automatic Cleanup on Session End

export const SESSION_TOKEN_KEY = "edito_session_token";
export const ACTIVE_PROJECT_KEY = "edito_active_project_id";
export const ACTIVE_TOOL_KEY = "edito_active_tool_id";
export const STUDIO_DB_NAME = "edito_studio_db";
export const STUDIO_DB_VERSION = 2;

let pendingColdStartWipe = false;

/**
 * Initializes the browser session lifecycle synchronously:
 * If the user opens the web app in a new tab/session (or after ending the previous session),
 * flags IndexedDB "projects" store to be cleared cleanly before the first DB read/write.
 * Never opens a bare un-versioned IndexedDB connection so object stores are always created safely.
 */
export function initSessionStorage(): void {
  if (typeof window === "undefined") return;

  try {
    const existingSession = sessionStorage.getItem(SESSION_TOKEN_KEY);
    if (!existingSession) {
      pendingColdStartWipe = true;
      try {
        localStorage.removeItem("edito_last_active_project_id");
        sessionStorage.removeItem(ACTIVE_PROJECT_KEY);
        sessionStorage.removeItem(ACTIVE_TOOL_KEY);
      } catch (err) {
        console.warn("Storage wipe notice:", err);
      }

      const newSessionToken = `sess_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem(SESSION_TOKEN_KEY, newSessionToken);
    }
  } catch (err) {
    console.warn("Session storage init notice:", err);
  }
}

export function consumePendingColdStartWipe(): boolean {
  if (!pendingColdStartWipe) return false;
  pendingColdStartWipe = false;
  return true;
}

export function clearPendingColdStartWipe(): void {
  pendingColdStartWipe = false;
}

/**
 * Returns the ID of the current active project uploaded in this session.
 */
export function getActiveProjectId(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(ACTIVE_PROJECT_KEY);
}

/**
 * Sets the active project ID for the current session.
 */
export function setActiveProjectId(id: string, toolId?: string): void {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(ACTIVE_PROJECT_KEY, id);
  if (toolId) {
    sessionStorage.setItem(ACTIVE_TOOL_KEY, toolId);
  }
}

/**
 * End Session & Wipe All Data:
 * Clears all projects from IndexedDB, session storage, and local storage tokens.
 */
export function endSessionAndWipeData(): void {
  if (typeof window === "undefined") return;

  try {
    pendingColdStartWipe = false;
    sessionStorage.clear();
    localStorage.removeItem("edito_last_active_project_id");

    if (window.indexedDB) {
      const req = window.indexedDB.open(STUDIO_DB_NAME, STUDIO_DB_VERSION);
      req.onupgradeneeded = (e: IDBVersionChangeEvent) => {
        const db = (e.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains("projects")) {
          const projectStore = db.createObjectStore("projects", { keyPath: "id" });
          projectStore.createIndex("by-updated", "updatedAt");
          projectStore.createIndex("by-type", "type");
        }
        if (!db.objectStoreNames.contains("cachedModels")) {
          db.createObjectStore("cachedModels", { keyPath: "modelId" });
        }
      };
      req.onsuccess = (e: Event) => {
        const db = (e.target as IDBOpenDBRequest).result;
        if (db && db.objectStoreNames && db.objectStoreNames.contains("projects")) {
          const tx = db.transaction("projects", "readwrite");
          tx.objectStore("projects").clear();
        }
        db.close();
      };
    }
  } catch (err) {
    console.warn("Failed to wipe session data:", err);
  }
}
