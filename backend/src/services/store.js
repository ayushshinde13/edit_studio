import crypto from "crypto";
import { isDbConnected } from "../config/db.js";
import { Event } from "../models/Event.model.js";

/**
 * In-Memory Database Store for Edito Express Backend
 * Implements the full data model from PRD Section 16.4 & 17.10
 */

class MemoryStore {
  constructor() {
    this.adminSettings = {
      retentionDays: 90,
      excludedIpHashes: [],
      logFullIp: false,
      excludeAdminSession: false,
      alertEmail: "admin@edito.studio",
      updatedAt: new Date().toISOString(),
    };

    this.projects = new Map();
    this.shares = new Map();
    this.feedback = [];
    this.reports = [];
    this.events = [];
    this.dailyStats = [];

    this.models = [
      {
        id: "demucs-htdemucs-v4",
        name: "HTDemucs v4 (4-Stem Studio)",
        version: "4.0.0",
        url: "https://huggingface.co/models/edito/demucs-v4-quantized.onnx",
        size_bytes: 118000000,
        sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        min_browser_features: ["webgpu", "simd"],
        active: true,
      },
      {
        id: "spleeter-2stem-v1",
        name: "Spleeter 2-Stem Fast",
        version: "1.2.0",
        url: "https://huggingface.co/models/edito/spleeter-2stems.onnx",
        size_bytes: 38000000,
        sha256: "cca3914a2a1984407bc17ff989bf40702cae9652750e6403ea4995e9f8263162",
        min_browser_features: ["wasm"],
        active: true,
      },
      {
        id: "lama-inpainting-fp16",
        name: "LaMa Neural Inpainter",
        version: "2.1.0",
        url: "https://huggingface.co/models/edito/lama-fp16.onnx",
        size_bytes: 48500000,
        sha256: "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9",
        min_browser_features: ["webgpu", "wasm"],
        active: true,
      },
      {
        id: "u2net-bg-removal",
        name: "U2-Net Background Remover",
        version: "1.0.1",
        url: "https://huggingface.co/models/edito/u2net-portrait.onnx",
        size_bytes: 42000000,
        sha256: "d5579c46dfcc7f18207013fa5cc6b84766129d5332e01f14e062a26ec5c259a1",
        min_browser_features: ["webgpu"],
        active: true,
      },
    ];
  }

  async hydrateEventsFromDb() {
    if (!isDbConnected()) return 0;
    try {
      const docs = await Event.find({})
        .sort({ ts: -1 })
        .limit(10000)
        .lean();
      this.events = docs.map((d) => ({
        id: d.eventId || String(d._id),
        ts: (d.ts instanceof Date ? d.ts : new Date(d.ts || Date.now())).toISOString(),
        session_hash: d.sessionHash,
        ip_hash: d.ipHash,
        ip_masked: d.ipMasked,
        country_code: d.countryCode,
        city: d.city,
        category: d.category,
        tool: d.tool,
        action: d.action,
        ok: d.ok !== false,
        error_type: d.errorType || null,
        device_class: d.deviceClass,
        os: d.os,
        browser: d.browser,
        webgpu_supported: Boolean(d.webgpuSupported),
        backend_used: d.backendUsed || "wasm",
        metadata: d.metadata || {},
      }));
      console.log(`[MongoDB] Hydrated ${this.events.length} historical events into store.`);
      return this.events.length;
    } catch (err) {
      console.warn("[MongoDB] Could not hydrate historical events:", err.message);
      return 0;
    }
  }

  // --- Events API ---
  addEvent(eventData) {
    // Check if IP is in exclusion list (PRD 17.7)
    if (this.adminSettings.excludedIpHashes.includes(eventData.ip_hash)) {
      return null;
    }

    const event = {
      id: `evt-${crypto.randomUUID().substring(0, 8)}`,
      ts: new Date().toISOString(),
      ...eventData,
      created_at: new Date().toISOString(),
    };

    this.events.unshift(event);
    return event;
  }

  getEvents({ page = 1, limit = 50, category, tool, action, country, ipSearch, startDate, endDate }) {
    let filtered = [...this.events];

    // Filter out excluded admin IPs
    if (this.adminSettings.excludedIpHashes.length > 0) {
      filtered = filtered.filter((e) => !this.adminSettings.excludedIpHashes.includes(e.ip_hash));
    }

    if (category && category !== "all") {
      const normalizedCat = category === "creative" ? "image" : category;
      filtered = filtered.filter((e) => e.category === normalizedCat);
    }
    if (tool && tool !== "all") {
      const tq = tool.toLowerCase();
      filtered = filtered.filter((e) => (e.tool || "").toLowerCase().includes(tq));
    }
    if (action && action !== "all") {
      filtered = filtered.filter((e) => {
        if (action === "process" || action === "tool_process") {
          return e.action === "process" || e.action === "tool_process";
        }
        if (action === "export" || action === "tool_export") {
          return e.action === "export" || e.action === "tool_export";
        }
        if (action === "open" || action === "tool_open") {
          return e.action === "open" || e.action === "tool_open";
        }
        if (action === "error" || action === "tool_error") {
          return !e.ok || e.action === "error" || e.action === "tool_error";
        }
        return e.action === action;
      });
    }
    if (country && country !== "all") {
      filtered = filtered.filter((e) => e.country_code === country);
    }
    if (ipSearch) {
      const iq = ipSearch.toLowerCase();
      filtered = filtered.filter(
        (e) =>
          (e.ip_masked || "").toLowerCase().includes(iq) ||
          (e.ip_hash || "").toLowerCase().includes(iq)
      );
    }
    if (startDate) {
      filtered = filtered.filter((e) => new Date(e.ts) >= new Date(startDate));
    }
    if (endDate) {
      filtered = filtered.filter((e) => new Date(e.ts) <= new Date(endDate));
    }

    const total = filtered.length;
    const startIndex = (page - 1) * limit;
    const items = filtered.slice(startIndex, startIndex + limit);

    return {
      items,
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  _filterByRange(range = "7d") {
    const now = Date.now();
    const days = range === "today" ? 1 : range === "30d" ? 30 : range === "all" ? 36500 : 7;
    const cutoff = now - days * 24 * 60 * 60 * 1000;
    return this.events.filter((e) => {
      if (this.adminSettings.excludedIpHashes.includes(e.ip_hash)) return false;
      const t = new Date(e.ts || e.created_at || Date.now()).getTime();
      return t >= cutoff;
    });
  }

  getStorageStats() {
    const totalRows = this.events.length;
    // Rough average serialized event footprint ~0.9 KB/row
    const estimatedDbSizeMB = Number(((totalRows * 0.9) / 1024).toFixed(2));
    return {
      totalRows,
      estimatedDbSizeMB,
      maxFreeQuotaMB: 500,
    };
  }

  // --- Admin Analytics Summaries ---
  getSummaryStats(range = "7d") {
    const scoped = this._filterByRange(range);
    const totalHits = scoped.length;
    const uniqueIps = new Set(scoped.map((e) => e.ip_hash)).size;
    const isProcess = (a) => a === "process" || a === "tool_process";
    const isExport = (a) => a === "export" || a === "tool_export";
    const processes = scoped.filter((e) => isProcess(e.action) || isExport(e.action)).length;
    const exports = scoped.filter((e) => isExport(e.action) && e.ok).length;
    const errors = scoped.filter((e) => !e.ok).length;

    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const activeLast24h = this.events.filter((e) => new Date(e.ts).getTime() > oneDayAgo).length;

    const exportRate = processes > 0 ? ((exports / processes) * 100).toFixed(1) : "0.0";

    return {
      totalVisitors: totalHits,
      uniqueUsers: uniqueIps,
      totalOperations: processes,
      successfulExports: exports,
      exportRatePercent: parseFloat(exportRate),
      activeLast24Hours: activeLast24h,
      totalErrors: errors,
      storage: this.getStorageStats(),
    };
  }

  getChartData(range = "7d") {
    const scoped = this._filterByRange(range);

    // 1. Category share
    const catCounts = { audio: 0, image: 0, video: 0 };
    for (const e of scoped) {
      if (catCounts[e.category] !== undefined) catCounts[e.category]++;
    }

    const totalCat = catCounts.audio + catCounts.image + catCounts.video;
    const categoryShare = totalCat === 0
      ? []
      : [
        { name: "Audio Tools", value: catCounts.audio, color: "#fb6b6a" },
        { name: "Photo Studio", value: catCounts.image, color: "#38bdf8" },
        { name: "Video Studio", value: catCounts.video, color: "#a855f7" },
      ].filter((c) => c.value > 0);

    // 2. Top tools leaderboard & full service breakdown
    const toolCounts = {};
    for (const e of scoped) {
      const toolKey = e.tool || "General";
      if (!toolCounts[toolKey]) {
        toolCounts[toolKey] = {
          tool: toolKey,
          category: e.category || "general",
          opens: 0,
          processes: 0,
          exports: 0,
          totalHits: 0,
          uniqueSet: new Set(),
          lastUsed: e.ts || e.created_at,
        };
      }
      const entry = toolCounts[toolKey];
      entry.totalHits++;
      if (e.ip_hash) entry.uniqueSet.add(e.ip_hash);
      if (e.ts && (!entry.lastUsed || new Date(e.ts) > new Date(entry.lastUsed))) {
        entry.lastUsed = e.ts;
      }
      if (e.action === "open" || e.action === "tool_open" || e.action === "page_view") entry.opens++;
      if (e.action === "process" || e.action === "tool_process") entry.processes++;
      if ((e.action === "export" || e.action === "tool_export") && e.ok) entry.exports++;
    }

    const serviceBreakdown = Object.values(toolCounts)
      .map(({ uniqueSet, ...rest }) => ({
        ...rest,
        uniqueUsers: uniqueSet.size,
      }))
      .sort((a, b) => b.totalHits + b.exports * 2 - (a.totalHits + a.exports * 2));

    const topTools = serviceBreakdown.slice(0, 12);

    const recentActivity = scoped.slice(0, 20).map((e) => ({
      id: e.id,
      ts: e.ts,
      ip_masked: e.ip_masked,
      country_code: e.country_code,
      city: e.city,
      region: e.metadata?.region || "",
      category: e.category,
      tool: e.tool,
      action: e.action,
      ok: e.ok,
      device_class: e.device_class,
      browser: e.browser,
    }));

    // 3. Device & platform split
    const deviceCounts = { desktop: 0, mobile: 0, tablet: 0 };
    for (const e of scoped) {
      if (deviceCounts[e.device_class] !== undefined) deviceCounts[e.device_class]++;
    }
    const totalDev = deviceCounts.desktop + deviceCounts.mobile + deviceCounts.tablet;
    const deviceBreakdown = totalDev === 0
      ? []
      : [
          { device: "Desktop", percentage: Math.round((deviceCounts.desktop / totalDev) * 100) },
          { device: "Mobile", percentage: Math.round((deviceCounts.mobile / totalDev) * 100) },
          { device: "Tablet", percentage: Math.round((deviceCounts.tablet / totalDev) * 100) },
        ];

    // 4. WebGPU vs WASM fallback rate
    const webGpuCount = scoped.filter((e) => e.webgpu_supported || e.backend_used === "webgpu").length;
    const wasmCount = scoped.filter((e) => !e.webgpu_supported && e.backend_used === "wasm").length;
    const totalGpu = webGpuCount + wasmCount;
    const fallbackRate = totalGpu > 0 ? (wasmCount / totalGpu) * 100 : 0;

    // 5. Daily Trend Line
    const trendDays = range === "today" ? 1 : range === "30d" ? 30 : 7;
    const daysMap = {};
    for (let d = trendDays - 1; d >= 0; d--) {
      const dayDate = new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
      daysMap[dayDate] = { audio: 0, image: 0, video: 0 };
    }
    for (const e of scoped) {
      const dayKey = (e.ts || e.created_at || "").split("T")[0];
      if (daysMap[dayKey] && daysMap[dayKey][e.category] !== undefined) {
        daysMap[dayKey][e.category]++;
      }
    }
    const trendLine = Object.entries(daysMap).map(([date, counts]) => ({
      date,
      audio: counts.audio,
      image: counts.image,
      video: counts.video,
    }));

    // 6. Geo Countries & Cities
    const geoMap = {};
    const cityMap = {};
    for (const e of scoped) {
      if (e.country_code && e.country_code !== "UNKNOWN") {
        geoMap[e.country_code] = (geoMap[e.country_code] || 0) + 1;
      }
      if (e.city && e.city !== "Unknown") {
        const key = `${e.city}_${e.country_code}`;
        if (!cityMap[key]) cityMap[key] = { city: e.city, country: e.country_code, visits: 0 };
        cityMap[key].visits++;
      }
    }
    const totalGeo = Object.values(geoMap).reduce((a, b) => a + b, 0);
    const regionDisplayNames =
      typeof Intl !== "undefined" && Intl.DisplayNames
        ? new Intl.DisplayNames(["en"], { type: "region" })
        : null;
    const formatCountryName = (code) => {
      try {
        return regionDisplayNames?.of(code) || code;
      } catch {
        return code;
      }
    };
    const geoCountries = Object.entries(geoMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([code, visits]) => ({
        code,
        name: formatCountryName(code),
        visits,
        percentage: totalGeo > 0 ? Math.round((visits / totalGeo) * 100) : 0,
      }));
    const topCities = Object.values(cityMap).sort((a, b) => b.visits - a.visits).slice(0, 5);

    return {
      categoryShare,
      topTools,
      serviceBreakdown,
      recentActivity,
      trendLine,
      deviceSplit: deviceCounts,
      deviceBreakdown,
      geoCountries,
      topCities,
      webgpuRate: {
        supported: totalGpu > 0 ? Math.round((webGpuCount / totalGpu) * 100) : 0,
        fallbackWasm: totalGpu > 0 ? Math.round(fallbackRate) : 0,
      },
      fallbackStats: {
        webGpuSessions: webGpuCount,
        wasmFallbackSessions: wasmCount,
        fallbackRatePercent: parseFloat(fallbackRate.toFixed(1)),
      },
    };
  }

  getErrorLogs() {
    const errorEvents = this.events.filter((e) => !e.ok);
    const grouped = {};

    for (const err of errorEvents) {
      const key = `${err.tool}_${err.error_type || "UnknownError"}`;
      if (!grouped[key]) {
        grouped[key] = {
          tool: err.tool,
          errorType: err.error_type || "UnknownError",
          count: 0,
          firstSeen: err.ts,
          lastSeen: err.ts,
          browser: err.browser,
          os: err.os,
          details: err.metadata?.reason || err.metadata?.message || "Execution exception",
        };
      }
      grouped[key].count++;
      grouped[key].lastSeen = err.ts;
    }

    return Object.values(grouped);
  }

  async purgeOldEvents(days, clearAll = false) {
    if (clearAll) {
      const deletedMemory = this.events.length;
      this.events = [];
      let deletedCount = deletedMemory;
      if (isDbConnected()) {
        try {
          const res = await Event.deleteMany({});
          if (typeof res?.deletedCount === "number") {
            deletedCount = Math.max(deletedCount, res.deletedCount);
          }
        } catch (err) {
          console.warn("[MongoDB] Clear all deleteMany failed:", err.message);
        }
      }
      return { deletedCount, remainingCount: 0 };
    }

    const thresholdDays = days || this.adminSettings.retentionDays;
    const cutoffDate = new Date(Date.now() - thresholdDays * 24 * 60 * 60 * 1000);
    const cutoffMs = cutoffDate.getTime();
    const initialCount = this.events.length;
    this.events = this.events.filter((e) => new Date(e.ts).getTime() >= cutoffMs);
    let deletedCount = initialCount - this.events.length;

    if (isDbConnected()) {
      try {
        const res = await Event.deleteMany({ ts: { $lt: cutoffDate } });
        if (typeof res?.deletedCount === "number") {
          deletedCount = Math.max(deletedCount, res.deletedCount);
        }
      } catch (err) {
        console.warn("[MongoDB] Cleanup deleteMany failed:", err.message);
      }
    }

    return { deletedCount, remainingCount: this.events.length };
  }

  // --- Projects API ---
  saveProject(userId, projectData) {
    const id = projectData.id || `proj-${crypto.randomUUID()}`;
    const project = {
      id,
      ownerId: userId,
      type: projectData.type || "stems",
      title: projectData.title || "Untitled Project",
      state: projectData.state || {},
      sizeBytes: projectData.sizeBytes || 0,
      createdAt: projectData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.projects.set(id, project);
    return project;
  }

  getProjectsByUser(userId) {
    const userProjects = [];
    for (const proj of this.projects.values()) {
      if (proj.ownerId === userId) userProjects.push(proj);
    }
    return userProjects.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  }

  deleteProject(userId, projectId) {
    const proj = this.projects.get(projectId);
    if (!proj) return false;
    if (proj.ownerId !== userId) return false;
    return this.projects.delete(projectId);
  }

  // --- Shares API ---
  createShare(projectId, userId, { visibility = "unlisted", expiryDays = 7 }) {
    const token = crypto.randomBytes(16).toString("hex");
    const expiresAt = expiryDays ? new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000).toISOString() : null;

    const share = {
      id: `share-${crypto.randomUUID().substring(0, 8)}`,
      token,
      projectId,
      ownerId: userId,
      visibility,
      expiresAt,
      viewCount: 0,
      createdAt: new Date().toISOString(),
    };

    this.shares.set(token, share);
    return share;
  }

  getShare(token) {
    const share = this.shares.get(token);
    if (!share) return null;
    if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
      return null;
    }
    share.viewCount++;
    return share;
  }

  revokeShare(userId, token) {
    const share = this.shares.get(token);
    if (!share) return false;
    if (share.ownerId !== userId) return false;
    return this.shares.delete(token);
  }

  // --- Feedback & Reports ---
  addFeedback(feedbackData) {
    const record = {
      id: `fb-${crypto.randomUUID().substring(0, 8)}`,
      createdAt: new Date().toISOString(),
      ...feedbackData,
    };
    this.feedback.unshift(record);
    return record;
  }

  addReport(reportData) {
    const record = {
      id: `rep-${crypto.randomUUID().substring(0, 8)}`,
      status: "pending",
      createdAt: new Date().toISOString(),
      ...reportData,
    };
    this.reports.unshift(record);
    return record;
  }
}

export const store = new MemoryStore();

