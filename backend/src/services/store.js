import crypto from "crypto";
import { isDbConnected } from "../config/db.js";
import { Event } from "../models/Event.model.js";
import { WeeklySummary } from "../models/WeeklySummary.model.js";
import { resolveStateInfo } from "../utils/stateLookup.js";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function normalizeToolSlug(rawTool) {
  const s = String(rawTool || "General").trim();
  if (!s) return "general";
  return s.toLowerCase().replace(/_/g, "-");
}

function toIstDateStr(ts) {
  const ms = ts instanceof Date ? ts.getTime() : new Date(ts || Date.now()).getTime();
  return new Date(ms + IST_OFFSET_MS).toISOString().split("T")[0];
}

function addDaysToDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().split("T")[0];
}

function formatShortDate(dateStr) {
  const [, m, d] = dateStr.split("-").map(Number);
  return `${d} ${SHORT_MONTHS[m - 1] || ""}`;
}

function getWeekInfoForDateStr(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const weekStart = addDaysToDateStr(dateStr, diffToMonday);
  const weekEnd = addDaysToDateStr(weekStart, 6);
  return {
    weekKey: weekStart,
    weekStart,
    weekEnd,
    weekLabel: `${formatShortDate(weekStart)} – ${formatShortDate(weekEnd)}`,
  };
}

function recomputeWeeklyMetrics(summary) {
  let totalOperations = 0;
  let successfulExports = 0;
  let dailyUniqueSum = 0;
  let activeDays = 0;
  const weeklyUniqueSet = new Set();

  for (const day of Object.values(summary.days || {})) {
    const ops = Number(day.operations || 0);
    const exps = Number(day.exports || 0);
    const ips = Array.isArray(day.uniqueIpHashes) ? day.uniqueIpHashes : [];
    const uniqueDayCount = ips.length;
    day.visitors = uniqueDayCount;
    if (uniqueDayCount > 0 || ops > 0) activeDays++;
    totalOperations += ops;
    successfulExports += exps;
    dailyUniqueSum += uniqueDayCount;
    for (const h of ips) weeklyUniqueSet.add(h);
  }

  summary.totalVisitors = weeklyUniqueSet.size;
  summary.uniqueUsers = weeklyUniqueSet.size;
  summary.totalOperations = totalOperations;
  summary.successfulExports = successfulExports;
  summary.activeDays = activeDays;
  summary.avgVisitorsPerDay = Number((dailyUniqueSum / 7).toFixed(1));
  summary.avgUniqueUsersPerDay = Number((dailyUniqueSum / 7).toFixed(1));
  summary.avgOperationsPerDay = Number((totalOperations / 7).toFixed(1));
  summary.avgExportsPerDay = Number((successfulExports / 7).toFixed(1));
  summary.updatedAt = new Date().toISOString();
  return summary;
}

/**
 * In-Memory Database Store for EditsHub Express Backend
 * Implements the full data model from PRD Section 16.4 & 17.10
 */

class MemoryStore {
  constructor() {
    this.adminSettings = {
      retentionDays: 7,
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
    this.weeklySummaries = new Map();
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

  async hydrateWeeklySummariesFromDb() {
    if (!isDbConnected()) return 0;
    try {
      const docs = await WeeklySummary.find({}).sort({ weekStart: -1 }).limit(8).lean();
      for (const doc of docs) {
        const plainDays = {};
        if (doc.days && typeof doc.days === "object") {
          for (const [k, val] of Object.entries(doc.days)) {
            plainDays[k] = {
              visitors: val?.visitors || 0,
              uniqueIpHashes: Array.isArray(val?.uniqueIpHashes) ? val.uniqueIpHashes : [],
              operations: val?.operations || 0,
              exports: val?.exports || 0,
            };
          }
        }
        const summary = recomputeWeeklyMetrics({
          weekKey: doc.weekKey,
          weekStart: doc.weekStart,
          weekEnd: doc.weekEnd,
          weekLabel: doc.weekLabel,
          days: plainDays,
        });
        this.weeklySummaries.set(doc.weekKey, summary);
      }
      return docs.length;
    } catch (err) {
      console.warn("[MongoDB] Could not hydrate weekly summaries:", err.message);
      return 0;
    }
  }

  async syncWeeklySummariesFromEvents(eventsList = this.events) {
    const isProcess = (a) => a === "process" || a === "tool_process";
    const isExport = (a) => a === "export" || a === "tool_export";
    const dayRollups = new Map();

    for (const ev of eventsList) {
      if (this.adminSettings.excludedIpHashes.includes(ev.ip_hash)) continue;
      const dateStr = toIstDateStr(ev.ts || ev.created_at);
      if (!dayRollups.has(dateStr)) {
        dayRollups.set(dateStr, { visitors: 0, ipSet: new Set(), operations: 0, exports: 0 });
      }
      const d = dayRollups.get(dateStr);
      d.visitors++;
      if (ev.ip_hash) d.ipSet.add(ev.ip_hash);
      if (isProcess(ev.action) || isExport(ev.action)) d.operations++;
      if (isExport(ev.action) && ev.ok !== false) d.exports++;
    }

    const touchedWeeks = new Set();
    for (const [dateStr, bucket] of dayRollups.entries()) {
      const info = getWeekInfoForDateStr(dateStr);
      let week = this.weeklySummaries.get(info.weekKey);
      if (!week) {
        week = { ...info, days: {} };
        this.weeklySummaries.set(info.weekKey, week);
      }
      week.days[dateStr] = {
        visitors: bucket.ipSet.size,
        uniqueIpHashes: Array.from(bucket.ipSet),
        operations: bucket.operations,
        exports: bucket.exports,
      };
      touchedWeeks.add(info.weekKey);
    }

    for (const wkKey of touchedWeeks) {
      const summary = recomputeWeeklyMetrics(this.weeklySummaries.get(wkKey));
      if (isDbConnected()) {
        WeeklySummary.findOneAndUpdate(
          { weekKey: wkKey },
          {
            $set: {
              weekKey: summary.weekKey,
              weekStart: summary.weekStart,
              weekEnd: summary.weekEnd,
              weekLabel: summary.weekLabel,
              days: summary.days,
              totalVisitors: summary.totalVisitors,
              uniqueUsers: summary.uniqueUsers,
              totalOperations: summary.totalOperations,
              successfulExports: summary.successfulExports,
              avgVisitorsPerDay: summary.avgVisitorsPerDay,
              avgUniqueUsersPerDay: summary.avgUniqueUsersPerDay,
              avgOperationsPerDay: summary.avgOperationsPerDay,
              avgExportsPerDay: summary.avgExportsPerDay,
              activeDays: summary.activeDays,
              updatedAt: new Date(),
            },
          },
          { upsert: true, new: true }
        ).catch((err) => console.warn("[MongoDB] WeeklySummary upsert failed:", err.message));
      }
    }
  }

  getPreviousWeekSummary() {
    const todayIst = toIstDateStr(Date.now());
    const currentWeek = getWeekInfoForDateStr(todayIst);
    const prevWeekAnchor = addDaysToDateStr(currentWeek.weekStart, -7);
    const prevInfo = getWeekInfoForDateStr(prevWeekAnchor);
    const saved = this.weeklySummaries.get(prevInfo.weekKey);

    if (!saved) {
      return {
        ...prevInfo,
        hasData: false,
        totalVisitors: 0,
        uniqueUsers: 0,
        totalOperations: 0,
        successfulExports: 0,
        avgVisitorsPerDay: 0,
        avgUniqueUsersPerDay: 0,
        avgOperationsPerDay: 0,
        avgExportsPerDay: 0,
        activeDays: 0,
      };
    }

    const { days: _omitDays, ...publicStats } = saved;
    return {
      ...publicStats,
      hasData: (saved.totalVisitors || 0) > 0,
    };
  }

  async hydrateEventsFromDb() {
    if (!isDbConnected()) return 0;
    try {
      const docs = await Event.find({})
        .sort({ ts: -1 })
        .limit(10000)
        .lean();
      this.events = docs.map((d) => {
        const stateInfo = resolveStateInfo(
          d.countryCode,
          d.region || d.metadata?.region || d.stateCode || ""
        );
        return {
          id: d.eventId || String(d._id),
          ts: (d.ts instanceof Date ? d.ts : new Date(d.ts || Date.now())).toISOString(),
          session_hash: d.sessionHash,
          ip_hash: d.ipHash,
          ip_masked: d.ipMasked,
          country_code: d.countryCode,
          region: stateInfo.stateName,
          state_code: stateInfo.stateCode,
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
          metadata: {
            ...(d.metadata || {}),
            ...(stateInfo.stateName ? { region: stateInfo.stateName } : {}),
            ...(stateInfo.stateCode ? { stateCode: stateInfo.stateCode } : {}),
          },
        };
      });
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

    const nowIso = new Date().toISOString();
    const todayIst = toIstDateStr(nowIso);
    const isPassiveView =
      eventData.action === "page_view" ||
      eventData.action === "open" ||
      eventData.action === "tool_open" ||
      eventData.action === "capability_check";

    // Prevent repeat visit/open events when the same IP triggers again on the same IST day (1 per IP per day)
    if (isPassiveView && eventData.ip_hash) {
      const alreadySeenToday = this.events.some((ev) => {
        if (ev.ip_hash !== eventData.ip_hash) return false;
        const evIsView =
          ev.action === "page_view" ||
          ev.action === "open" ||
          ev.action === "tool_open" ||
          ev.action === "capability_check";
        if (!evIsView) return false;
        return toIstDateStr(ev.ts || ev.created_at) === todayIst;
      });
      if (alreadySeenToday) {
        return null;
      }
    }

    const event = {
      id: `evt-${crypto.randomUUID().substring(0, 8)}`,
      ts: nowIso,
      ...eventData,
      created_at: nowIso,
    };

    this.events.unshift(event);
    const dateStr = toIstDateStr(event.ts);
    const info = getWeekInfoForDateStr(dateStr);
    let week = this.weeklySummaries.get(info.weekKey);
    if (!week) {
      week = { ...info, days: {} };
      this.weeklySummaries.set(info.weekKey, week);
    }
    if (!week.days[dateStr]) {
      week.days[dateStr] = { visitors: 0, uniqueIpHashes: [], operations: 0, exports: 0 };
    }
    const dayEntry = week.days[dateStr];
    if (event.ip_hash && !dayEntry.uniqueIpHashes.includes(event.ip_hash)) {
      dayEntry.uniqueIpHashes.push(event.ip_hash);
    }
    dayEntry.visitors = dayEntry.uniqueIpHashes.length;
    if (
      event.action === "process" ||
      event.action === "tool_process" ||
      event.action === "export" ||
      event.action === "tool_export"
    ) {
      dayEntry.operations++;
    }
    if ((event.action === "export" || event.action === "tool_export") && event.ok !== false) {
      dayEntry.exports++;
    }
    recomputeWeeklyMetrics(week);
    if (isDbConnected()) {
      WeeklySummary.findOneAndUpdate(
        { weekKey: info.weekKey },
        {
          $set: {
            weekKey: week.weekKey,
            weekStart: week.weekStart,
            weekEnd: week.weekEnd,
            weekLabel: week.weekLabel,
            days: week.days,
            totalVisitors: week.totalVisitors,
            uniqueUsers: week.uniqueUsers,
            totalOperations: week.totalOperations,
            successfulExports: week.successfulExports,
            avgVisitorsPerDay: week.avgVisitorsPerDay,
            avgUniqueUsersPerDay: week.avgUniqueUsersPerDay,
            avgOperationsPerDay: week.avgOperationsPerDay,
            avgExportsPerDay: week.avgExportsPerDay,
            activeDays: week.activeDays,
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      ).catch(() => {});
    }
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

    // Deduplicate Live Activity Stream by IP + IST day for default/view views so same IP shows once per day
    const shouldDedupeDaily =
      !action ||
      action === "all" ||
      action === "page_view" ||
      action === "open" ||
      action === "tool_open";

    if (shouldDedupeDaily) {
      const actionPriority = (a) => {
        if (a === "export" || a === "tool_export") return 3;
        if (a === "process" || a === "tool_process") return 2;
        if (a === "open" || a === "tool_open") return 1;
        return 0;
      };
      const perIpDay = new Map();
      for (const ev of filtered) {
        const dayKey = toIstDateStr(ev.ts || ev.created_at);
        const key = `${ev.ip_hash || ev.ip_masked || ev.id}_${dayKey}`;
        const existing = perIpDay.get(key);
        if (!existing || actionPriority(ev.action) > actionPriority(existing.action)) {
          perIpDay.set(key, ev);
        }
      }
      filtered = Array.from(perIpDay.values()).sort(
        (a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime()
      );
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
    const days = range === "today" ? 1 : 7;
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
    const uniqueIps = new Set(scoped.map((e) => e.ip_hash).filter(Boolean)).size;
    const isProcess = (a) => a === "process" || a === "tool_process";
    const isExport = (a) => a === "export" || a === "tool_export";
    const processes = scoped.filter((e) => isProcess(e.action) || isExport(e.action)).length;
    const exports = scoped.filter((e) => isExport(e.action) && e.ok !== false).length;
    const exportsByCategory = { audio: 0, image: 0, video: 0 };
    for (const e of scoped) {
      if (isExport(e.action) && e.ok !== false && exportsByCategory[e.category] !== undefined) {
        exportsByCategory[e.category]++;
      }
    }
    const errors = scoped.filter((e) => !e.ok).length;

    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const active24hEvents = this.events.filter((e) => {
      if (this.adminSettings.excludedIpHashes.includes(e.ip_hash)) return false;
      return new Date(e.ts).getTime() > oneDayAgo;
    });
    const activeLast24h = new Set(active24hEvents.map((e) => e.ip_hash).filter(Boolean)).size;

    const exportRate = processes > 0 ? ((exports / processes) * 100).toFixed(1) : "0.0";

    return {
      totalVisitors: uniqueIps,
      uniqueUsers: uniqueIps,
      totalOperations: processes,
      successfulExports: exports,
      exportsByCategory,
      exportRatePercent: parseFloat(exportRate),
      activeLast24Hours: activeLast24h,
      totalErrors: errors,
      previousWeek: this.getPreviousWeekSummary(),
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
      const toolKey = normalizeToolSlug(e.tool);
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
      } else if (toolCounts[toolKey].category === "general" && e.category && e.category !== "general") {
        toolCounts[toolKey].category = e.category;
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

    // Deduplicate dashboard recent activity by IP, preferring each IP's latest export/tool action and counting total exports
    const ipExportCounts = new Map();
    for (const e of scoped) {
      if ((e.action === "export" || e.action === "tool_export") && e.ok !== false) {
        const ipKey = e.ip_hash || e.ip_masked || e.id;
        ipExportCounts.set(ipKey, (ipExportCounts.get(ipKey) || 0) + 1);
      }
    }
    const actionPriority = (a) => {
      if (a === "export" || a === "tool_export") return 3;
      if (a === "process" || a === "tool_process") return 2;
      if (a === "open" || a === "tool_open") return 1;
      return 0;
    };
    const bestEventByIp = new Map();
    for (const e of scoped) {
      const ipKey = e.ip_hash || e.ip_masked || e.id;
      const existing = bestEventByIp.get(ipKey);
      if (!existing || actionPriority(e.action) > actionPriority(existing.action)) {
        bestEventByIp.set(ipKey, e);
      }
    }
    const recentActivity = Array.from(bestEventByIp.entries())
      .map(([ipKey, e]) => {
        const stateInfo = resolveStateInfo(
          e.country_code,
          e.region || e.metadata?.region || e.state_code || ""
        );
        return {
          id: e.id,
          ts: e.ts,
          ip_masked: e.ip_masked,
          country_code: e.country_code,
          city: e.city,
          region: stateInfo.stateName,
          state_code: stateInfo.stateCode,
          category: e.category,
          tool: normalizeToolSlug(e.tool),
          action: e.action,
          ok: e.ok,
          exportCount: ipExportCounts.get(ipKey) || 0,
          device_class: e.device_class,
          browser: e.browser,
        };
      })
      .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
      .slice(0, 30);

    // 3. Device & platform split (unique per IP so repeat refreshes don't skew percentages)
    const deviceCounts = { desktop: 0, mobile: 0, tablet: 0 };
    const seenDeviceIps = new Set();
    for (const e of scoped) {
      const ipKey = e.ip_hash || e.id;
      if (seenDeviceIps.has(ipKey)) continue;
      seenDeviceIps.add(ipKey);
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

    // 5. Daily Trend Line (unique IPs per day & category, capped at 7 days max)
    const trendDays = range === "today" ? 1 : 7;
    const daysMap = {};
    for (let d = trendDays - 1; d >= 0; d--) {
      const dayDate = new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
      daysMap[dayDate] = { audio: new Set(), image: new Set(), video: new Set() };
    }
    for (const e of scoped) {
      const dayKey = (e.ts || e.created_at || "").split("T")[0];
      if (daysMap[dayKey] && daysMap[dayKey][e.category] !== undefined) {
        daysMap[dayKey][e.category].add(e.ip_hash || e.id);
      }
    }
    const trendLine = Object.entries(daysMap).map(([date, sets]) => ({
      date,
      audio: sets.audio.size,
      image: sets.image.size,
      video: sets.video.size,
    }));

    // 6. Geo Countries & Cities (1 vote per unique IP in range)
    const geoMap = {};
    const cityMap = {};
    const seenGeoIps = new Set();
    for (const e of scoped) {
      const ipKey = e.ip_hash || e.id;
      if (seenGeoIps.has(ipKey)) continue;
      seenGeoIps.add(ipKey);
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
      this.weeklySummaries.clear();
      let deletedCount = deletedMemory;
      if (isDbConnected()) {
        try {
          const res = await Event.deleteMany({});
          await WeeklySummary.deleteMany({});
          if (typeof res?.deletedCount === "number") {
            deletedCount = Math.max(deletedCount, res.deletedCount);
          }
        } catch (err) {
          console.warn("[MongoDB] Clear all deleteMany failed:", err.message);
        }
      }
      return { deletedCount, remainingCount: 0 };
    }

    // Archive completed days into WeeklySummary before purging raw logs older than threshold (max 7 days)
    await this.syncWeeklySummariesFromEvents(this.events);

    const thresholdDays = Math.min(7, Math.max(1, Number(days || this.adminSettings.retentionDays || 7)));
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

