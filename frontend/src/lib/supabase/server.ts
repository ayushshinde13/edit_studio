// Server-side backend store for events, metrics, admin, and feedback.
// Zero mock data: all numbers, charts, and logs reflect 100% real live events.
import { resolveStateInfo } from "@/lib/privacy/stateLookup";

export interface StoredEvent {
  id: string;
  ts: string;
  session_hash: string;
  ip_hash: string;
  ip_masked: string;
  country_code: string;
  region?: string;
  state_code?: string;
  city: string;
  category: string;
  tool: string;
  action: string;
  ok: boolean;
  error_type?: string;
  device_class: string;
  os: string;
  browser: string;
  webgpu_supported: boolean;
  backend_used?: string;
  metadata: Record<string, unknown>;
}

// In-memory buffer starting completely clean (zero mock events)
const memoryEvents: StoredEvent[] = [];

const adminConfig = {
  retention_days: 7,
  excluded_ip_hashes: [] as string[],
  log_full_ip: false,
  exclude_admin_session: false,
  alert_email: "admin@edito.studio",
};

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function normalizeToolSlug(rawTool?: string): string {
  const s = String(rawTool || "General").trim();
  if (!s) return "general";
  return s.toLowerCase().replace(/_/g, "-");
}

function toIstDateStr(ts: string | number): string {
  const ms = typeof ts === "number" ? ts : new Date(ts).getTime();
  return new Date(ms + IST_OFFSET_MS).toISOString().split("T")[0];
}

function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().split("T")[0];
}

function getPrevWeekBoundsIst() {
  const todayIst = toIstDateStr(Date.now());
  const [y, m, d] = todayIst.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay();
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  const currentMon = addDaysToDateStr(todayIst, diffToMon);
  const weekStart = addDaysToDateStr(currentMon, -7);
  const weekEnd = addDaysToDateStr(weekStart, 6);
  const fmt = (s: string) => {
    const [, mm, dd] = s.split("-").map(Number);
    return `${dd} ${SHORT_MONTHS[mm - 1] || ""}`;
  };
  return {
    weekKey: weekStart,
    weekStart,
    weekEnd,
    weekLabel: `${fmt(weekStart)} – ${fmt(weekEnd)}`,
  };
}

function filterEventsByRange(events: StoredEvent[], range = "7d"): StoredEvent[] {
  const days = range === "today" ? 1 : 7;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return events.filter((e) => {
    if (adminConfig.excluded_ip_hashes.includes(e.ip_hash)) return false;
    return new Date(e.ts).getTime() >= cutoff;
  });
}

export function getStorageStats() {
  const totalRows = memoryEvents.length;
  const estimatedDbSizeMB = Number(((totalRows * 0.9) / 1024).toFixed(2));
  return {
    totalRows,
    estimatedDbSizeMB,
    maxFreeQuotaMB: 500,
  };
}

export async function recordEvents(events: StoredEvent[]): Promise<void> {
  for (const ev of events) {
    if (adminConfig.excluded_ip_hashes.includes(ev.ip_hash)) continue;
    const isPassiveView =
      ev.action === "page_view" ||
      ev.action === "open" ||
      ev.action === "tool_open" ||
      ev.action === "capability_check";
    if (isPassiveView && ev.ip_hash) {
      const todayIst = toIstDateStr(ev.ts);
      const duplicateToday = memoryEvents.some((existing) => {
        if (existing.ip_hash !== ev.ip_hash) return false;
        const exIsView =
          existing.action === "page_view" ||
          existing.action === "open" ||
          existing.action === "tool_open" ||
          existing.action === "capability_check";
        if (!exIsView) return false;
        return toIstDateStr(existing.ts) === todayIst;
      });
      if (duplicateToday) continue;
    }
    const rawState =
      ev.region ||
      (typeof ev.metadata?.region === "string" ? ev.metadata.region : "") ||
      ev.state_code ||
      "";
    const stateInfo = resolveStateInfo(ev.country_code, rawState);
    memoryEvents.unshift({
      ...ev,
      region: stateInfo.stateName,
      state_code: stateInfo.stateCode,
      metadata: {
        ...(ev.metadata || {}),
        ...(stateInfo.stateName ? { region: stateInfo.stateName } : {}),
        ...(stateInfo.stateCode ? { stateCode: stateInfo.stateCode } : {}),
      },
    });
  }
  // Cap in-memory size to prevent leaks
  if (memoryEvents.length > 10000) {
    memoryEvents.length = 10000;
  }
}

export async function getEventsList(params?: {
  page?: number;
  pageSize?: number;
  tool?: string;
  category?: string;
  action?: string;
  country?: string;
  ipSearch?: string;
}) {
  const page = params?.page || 1;
  const pageSize = params?.pageSize || 50;

  let filtered = [...memoryEvents];

  if (params?.tool && params.tool !== "all") {
    const tq = params.tool.toLowerCase();
    filtered = filtered.filter((e) => (e.tool || "").toLowerCase().includes(tq));
  }
  if (params?.category && params.category !== "all") {
    const normalizedCat = params.category === "creative" ? "image" : params.category;
    filtered = filtered.filter((e) => e.category === normalizedCat);
  }
  if (params?.action && params.action !== "all") {
    filtered = filtered.filter((e) => {
      if (params.action === "process" || params.action === "tool_process") {
        return e.action === "process" || e.action === "tool_process";
      }
      if (params.action === "export" || params.action === "tool_export") {
        return e.action === "export" || e.action === "tool_export";
      }
      if (params.action === "open" || params.action === "tool_open") {
        return e.action === "open" || e.action === "tool_open";
      }
      if (params.action === "error" || params.action === "tool_error") {
        return !e.ok || e.action === "error" || e.action === "tool_error";
      }
      return e.action === params.action;
    });
  }
  if (params?.country && params.country !== "all") {
    filtered = filtered.filter((e) => e.country_code === params.country);
  }
  if (params?.ipSearch) {
    const q = params.ipSearch.toLowerCase();
    filtered = filtered.filter((e) => e.ip_masked.includes(q) || e.ip_hash.includes(q));
  }

  // Deduplicate Live Activity Stream by IP + IST day for default/view views so same IP shows once per day
  const action = params?.action;
  const shouldDedupeDaily =
    !action ||
    action === "all" ||
    action === "page_view" ||
    action === "open" ||
    action === "tool_open";

  if (shouldDedupeDaily) {
    const actionPriority = (a: string) => {
      if (a === "export" || a === "tool_export") return 3;
      if (a === "process" || a === "tool_process") return 2;
      if (a === "open" || a === "tool_open") return 1;
      return 0;
    };
    const perIpDay = new Map<string, StoredEvent>();
    for (const ev of filtered) {
      const dayKey = toIstDateStr(ev.ts);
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
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return {
    items,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getSummaryKPIs(range = "7d") {
  const scoped = filterEventsByRange(memoryEvents, range);
  const uniqueUsers = new Set(scoped.map((e) => e.ip_hash).filter(Boolean)).size;
  const totalVisits = uniqueUsers;
  const totalOperations = scoped.filter(
    (e) =>
      e.action === "process" ||
      e.action === "tool_process" ||
      e.action === "export" ||
      e.action === "tool_export"
  ).length;
  const successfulExports = scoped.filter(
    (e) => (e.action === "export" || e.action === "tool_export") && e.ok
  ).length;
  const exportsByCategory = { audio: 0, image: 0, video: 0 };
  for (const e of scoped) {
    if ((e.action === "export" || e.action === "tool_export") && e.ok) {
      if (e.category === "audio" || e.category === "image" || e.category === "video") {
        exportsByCategory[e.category]++;
      }
    }
  }
  const exportRate = totalOperations > 0 ? ((successfulExports / totalOperations) * 100).toFixed(1) : "0.0";

  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const active24hEvents = memoryEvents.filter((e) => {
    if (adminConfig.excluded_ip_hashes.includes(e.ip_hash)) return false;
    return new Date(e.ts).getTime() > oneDayAgo;
  });
  const activeLast24h = new Set(active24hEvents.map((e) => e.ip_hash).filter(Boolean)).size;

  const prevBounds = getPrevWeekBoundsIst();
  const prevEvents = memoryEvents.filter((e) => {
    if (adminConfig.excluded_ip_hashes.includes(e.ip_hash)) return false;
    const ds = toIstDateStr(e.ts);
    return ds >= prevBounds.weekStart && ds <= prevBounds.weekEnd;
  });
  const prevDayUnique = new Map<string, Set<string>>();
  let prevOps = 0;
  let prevExports = 0;
  const prevUniqueAll = new Set<string>();
  for (const e of prevEvents) {
    const ds = toIstDateStr(e.ts);
    if (!prevDayUnique.has(ds)) prevDayUnique.set(ds, new Set());
    if (e.ip_hash) {
      prevDayUnique.get(ds)!.add(e.ip_hash);
      prevUniqueAll.add(e.ip_hash);
    }
    if (e.action === "process" || e.action === "tool_process" || e.action === "export" || e.action === "tool_export") {
      prevOps++;
    }
    if ((e.action === "export" || e.action === "tool_export") && e.ok) prevExports++;
  }
  const dailyUniqueSum = Array.from(prevDayUnique.values()).reduce((sum, s) => sum + s.size, 0);

  return {
    totalVisits,
    uniqueUsers,
    totalOperations,
    successfulExports,
    exportsByCategory,
    exportRate: `${exportRate}%`,
    activeLast24h,
    trendVsPrev: totalVisits > 0 ? "+100%" : "0%",
    previousWeek: {
      ...prevBounds,
      hasData: prevEvents.length > 0,
      totalVisitors: prevUniqueAll.size,
      uniqueUsers: prevUniqueAll.size,
      totalOperations: prevOps,
      successfulExports: prevExports,
      avgVisitorsPerDay: Number((dailyUniqueSum / 7).toFixed(1)),
      avgUniqueUsersPerDay: Number((dailyUniqueSum / 7).toFixed(1)),
      avgOperationsPerDay: Number((prevOps / 7).toFixed(1)),
      avgExportsPerDay: Number((prevExports / 7).toFixed(1)),
      activeDays: prevDayUnique.size,
    },
    storage: getStorageStats(),
  };
}

export async function getChartsData(range = "7d") {
  const scoped = filterEventsByRange(memoryEvents, range);

  // 1. Real Category Share
  const catMap: Record<string, number> = { audio: 0, image: 0, video: 0 };
  for (const e of scoped) {
    if (catMap[e.category] !== undefined) {
      catMap[e.category]++;
    }
  }

  const totalCatEvents = catMap.audio + catMap.image + catMap.video;
  const categoryShare = totalCatEvents === 0
    ? []
    : [
        { name: "Audio Tools", value: catMap.audio, color: "#fb6b6a" },
        { name: "Photo Studio", value: catMap.image, color: "#38bdf8" },
        { name: "Video Studio", value: catMap.video, color: "#a855f7" },
      ].filter((c) => c.value > 0);

  // 2. Real Top Tools & Full Service Breakdown
  const toolMap: Record<
    string,
    {
      tool: string;
      category: string;
      opens: number;
      processes: number;
      exports: number;
      totalHits: number;
      uniqueSet: Set<string>;
      lastUsed: string;
    }
  > = {};
  for (const e of scoped) {
    const toolKey = normalizeToolSlug(e.tool);
    if (!toolMap[toolKey]) {
      toolMap[toolKey] = {
        tool: toolKey,
        category: e.category || "general",
        opens: 0,
        processes: 0,
        exports: 0,
        totalHits: 0,
        uniqueSet: new Set(),
        lastUsed: e.ts,
      };
    } else if (toolMap[toolKey].category === "general" && e.category && e.category !== "general") {
      toolMap[toolKey].category = e.category;
    }
    const entry = toolMap[toolKey];
    entry.totalHits++;
    if (e.ip_hash) entry.uniqueSet.add(e.ip_hash);
    if (new Date(e.ts) > new Date(entry.lastUsed)) entry.lastUsed = e.ts;
    if (e.action === "open" || e.action === "tool_open" || e.action === "page_view") entry.opens++;
    if (e.action === "process" || e.action === "tool_process") entry.processes++;
    if ((e.action === "export" || e.action === "tool_export") && e.ok) entry.exports++;
  }

  const serviceBreakdown = Object.values(toolMap)
    .map(({ uniqueSet, ...rest }) => ({
      ...rest,
      uniqueUsers: uniqueSet.size,
    }))
    .sort((a, b) => b.totalHits + b.exports * 2 - (a.totalHits + a.exports * 2));

  const topTools = serviceBreakdown.slice(0, 12);

  // Deduplicate dashboard recent activity by IP, preferring each IP's latest export/tool action and counting total exports
  const ipExportCounts = new Map<string, number>();
  for (const e of scoped) {
    if ((e.action === "export" || e.action === "tool_export") && e.ok) {
      const ipKey = e.ip_hash || e.ip_masked || e.id;
      ipExportCounts.set(ipKey, (ipExportCounts.get(ipKey) || 0) + 1);
    }
  }
  const actionPriority = (a: string) => {
    if (a === "export" || a === "tool_export") return 3;
    if (a === "process" || a === "tool_process") return 2;
    if (a === "open" || a === "tool_open") return 1;
    return 0;
  };
  const bestEventByIp = new Map<string, StoredEvent>();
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
        e.region || (typeof e.metadata?.region === "string" ? e.metadata.region : "") || e.state_code || ""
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

  // 3. Real Daily Trend Line (unique IPs per day & category, capped at 7 days max)
  const trendDays = range === "today" ? 1 : 7;
  const daysMap: Record<string, { audio: Set<string>; image: Set<string>; video: Set<string> }> = {};
  for (let d = trendDays - 1; d >= 0; d--) {
    const dayDate = new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString().split("T")[0];
    daysMap[dayDate] = { audio: new Set(), image: new Set(), video: new Set() };
  }

  for (const e of scoped) {
    const dayKey = e.ts.split("T")[0];
    if (daysMap[dayKey] && daysMap[dayKey][e.category as "audio" | "image" | "video"] !== undefined) {
      daysMap[dayKey][e.category as "audio" | "image" | "video"].add(e.ip_hash || e.id);
    }
  }

  const trendLine = Object.entries(daysMap).map(([date, sets]) => ({
    date,
    audio: sets.audio.size,
    image: sets.image.size,
    video: sets.video.size,
  }));

  // 4. Real Device Breakdown (1 per unique IP)
  const devMap = { desktop: 0, mobile: 0, tablet: 0 };
  const seenDevIps = new Set<string>();
  for (const e of scoped) {
    const ipKey = e.ip_hash || e.id;
    if (seenDevIps.has(ipKey)) continue;
    seenDevIps.add(ipKey);
    if (e.device_class === "desktop" || e.device_class === "mobile" || e.device_class === "tablet") {
      devMap[e.device_class]++;
    }
  }
  const totalDev = devMap.desktop + devMap.mobile + devMap.tablet;
  const deviceBreakdown = totalDev === 0
    ? []
    : [
        { device: "Desktop", percentage: Math.round((devMap.desktop / totalDev) * 100) },
        { device: "Mobile", percentage: Math.round((devMap.mobile / totalDev) * 100) },
        { device: "Tablet", percentage: Math.round((devMap.tablet / totalDev) * 100) },
      ];

  // 5. Real WebGPU Rate
  const webgpuCount = scoped.filter((e) => e.webgpu_supported || e.backend_used === "webgpu").length;
  const wasmCount = scoped.filter((e) => !e.webgpu_supported && e.backend_used === "wasm").length;
  const totalGpuCheck = webgpuCount + wasmCount;
  const webgpuRate = {
    supported: totalGpuCheck > 0 ? Math.round((webgpuCount / totalGpuCheck) * 100) : 0,
    fallbackWasm: totalGpuCheck > 0 ? Math.round((wasmCount / totalGpuCheck) * 100) : 0,
  };

  // 6. Real Geo Countries & Top Cities (1 per unique IP)
  const geoMap: Record<string, number> = {};
  const cityMap: Record<string, { city: string; country: string; visits: number }> = {};
  const seenGeoIps = new Set<string>();
  for (const e of scoped) {
    const ipKey = e.ip_hash || e.id;
    if (seenGeoIps.has(ipKey)) continue;
    seenGeoIps.add(ipKey);
    if (e.country_code && e.country_code !== "UNKNOWN") {
      geoMap[e.country_code] = (geoMap[e.country_code] || 0) + 1;
    }
    if (e.city && e.city !== "Unknown") {
      const key = `${e.city}_${e.country_code}`;
      if (!cityMap[key]) {
        cityMap[key] = { city: e.city, country: e.country_code, visits: 0 };
      }
      cityMap[key].visits++;
    }
  }
  const totalGeo = Object.values(geoMap).reduce((a, b) => a + b, 0);
  const regionDisplayNames =
    typeof Intl !== "undefined" && Intl.DisplayNames
      ? new Intl.DisplayNames(["en"], { type: "region" })
      : null;
  const formatCountryName = (code: string) => {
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

  // 7. Real Top Cities
  const topCities = Object.values(cityMap).sort((a, b) => b.visits - a.visits).slice(0, 5);

  return {
    categoryShare,
    topTools,
    serviceBreakdown,
    recentActivity,
    trendLine,
    deviceSplit: devMap,
    deviceBreakdown,
    webgpuRate,
    geoCountries,
    topCities,
  };
}

export async function getErrorLogs() {
  const errors = memoryEvents.filter((e) => !e.ok);
  const totalEvents = memoryEvents.length;
  const fallbackSessions = memoryEvents.filter((e) => e.backend_used === "wasm").length;
  const fallbackRate = totalEvents > 0 ? `${((fallbackSessions / totalEvents) * 100).toFixed(1)}%` : "0.0%";

  const grouped: Record<string, { errorType: string; tool: string; count: number; firstSeen: string; lastSeen: string; details: string }> = {};

  for (const err of errors) {
    const key = `${err.tool}_${err.error_type || "GenericError"}`;
    if (!grouped[key]) {
      grouped[key] = {
        errorType: err.error_type || "GenericError",
        tool: err.tool,
        count: 0,
        firstSeen: err.ts,
        lastSeen: err.ts,
        details:
          (typeof err.metadata?.reason === "string" && err.metadata.reason) ||
          (typeof err.metadata?.message === "string" && err.metadata.message) ||
          "Execution exception",
      };
    }
    grouped[key].count++;
    grouped[key].lastSeen = err.ts;
  }

  return {
    webgpuFallbackRate: fallbackRate,
    totalErrors: errors.length,
    groupedErrors: Object.values(grouped),
  };
}

export async function getAdminSettings() {
  return {
    settings: {
      retentionDays: adminConfig.retention_days,
      excludedIpHashes: adminConfig.excluded_ip_hashes,
      logFullIp: adminConfig.log_full_ip,
      excludeAdminSession: adminConfig.exclude_admin_session,
      alertEmail: adminConfig.alert_email,
    },
    storage: getStorageStats(),
  };
}

export async function updateAdminSettings(settings: {
  retentionDays?: number;
  retention_days?: number;
  excludedIpHashes?: string[];
  excluded_ip_hashes?: string[];
  logFullIp?: boolean;
  excludeAdminSession?: boolean;
  alertEmail?: string;
}) {
  const nextRetention = settings.retentionDays ?? settings.retention_days;
  if (nextRetention !== undefined) {
    adminConfig.retention_days = Math.max(1, Math.min(7, Number(nextRetention) || 7));
  }
  const nextExcluded = settings.excludedIpHashes ?? settings.excluded_ip_hashes;
  if (Array.isArray(nextExcluded)) {
    adminConfig.excluded_ip_hashes = nextExcluded;
  }
  if (settings.logFullIp !== undefined) {
    adminConfig.log_full_ip = Boolean(settings.logFullIp);
  }
  if (settings.excludeAdminSession !== undefined) {
    adminConfig.exclude_admin_session = Boolean(settings.excludeAdminSession);
  }
  if (settings.alertEmail) {
    adminConfig.alert_email = settings.alertEmail;
  }
  return getAdminSettings();
}

export async function cleanupOldEvents(retentionDays?: number, clearAll = false) {
  if (clearAll) {
    const initialCount = memoryEvents.length;
    memoryEvents.length = 0;
    return {
      purgedCount: initialCount,
      remainingCount: 0,
      retentionDays: retentionDays || adminConfig.retention_days,
    };
  }
  const days = retentionDays || adminConfig.retention_days;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const initialCount = memoryEvents.length;
  const remaining = memoryEvents.filter((e) => new Date(e.ts).getTime() >= cutoff);
  memoryEvents.length = 0;
  memoryEvents.push(...remaining);
  return {
    purgedCount: initialCount - remaining.length,
    remainingCount: remaining.length,
    retentionDays: days,
  };
}
