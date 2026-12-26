import { store } from "../services/store.js";
import { hashIp } from "../middleware/anonymize.js";

export function getSummary(req, res) {
  const range = req.query.range || "7d";
  const stats = store.getSummaryStats(range);
  res.json({
    updatedAt: new Date().toISOString(),
    ...stats,
  });
}

export function getCharts(req, res) {
  const range = req.query.range || "7d";
  const data = store.getChartData(range);
  res.json({
    updatedAt: new Date().toISOString(),
    ...data,
  });
}

export function getLogs(req, res) {
  const { page, limit, pageSize, category, tool, action, country, ipSearch, startDate, endDate } =
    req.query;

  const effectiveLimit = parseInt(limit || pageSize || "50", 10);
  const results = store.getEvents({
    page: parseInt(page || "1", 10),
    limit: effectiveLimit,
    category,
    tool,
    action,
    country,
    ipSearch,
    startDate,
    endDate,
  });

  res.json(results);
}

export function exportLogs(req, res) {
  const { category, tool, action, format = "csv" } = req.query;
  const { items } = store.getEvents({ page: 1, limit: 5000, category, tool, action });

  if (format === "json") {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="editshub_analytics_logs.json"`);
    return res.status(200).send(JSON.stringify(items, null, 2));
  }

  const headers =
    "Timestamp,IP_Masked,Country,State,StateCode,City,Category,Tool,Action,Status,Device,OS,Browser,Backend\n";
  const rows = items
    .map(
      (e) =>
        `"${e.ts}","${e.ip_masked}","${e.country_code}","${e.region || e.metadata?.region || ""}","${e.state_code || e.metadata?.stateCode || ""}","${e.city || "Unknown"}","${e.category}","${e.tool}","${e.action}","${e.ok ? "Success" : e.error_type || "Failed"}","${e.device_class}","${e.os}","${e.browser}","${e.backend_used || "wasm"}"`
    )
    .join("\n");

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="editshub_logs_${Date.now()}.csv"`);
  res.status(200).send(headers + rows);
}

export function getErrors(req, res) {
  const groupedErrors = store.getErrorLogs();
  const charts = store.getChartData("7d");
  const totalErrors = groupedErrors.reduce((acc, g) => acc + (g.count || 0), 0);

  res.json({
    updatedAt: new Date().toISOString(),
    webgpuFallbackRate: `${charts.fallbackStats.fallbackRatePercent}%`,
    totalErrors,
    fallbackStats: charts.fallbackStats,
    groupedErrors,
  });
}

export function getSettings(req, res) {
  res.json({
    settings: store.adminSettings,
    storage: store.getStorageStats(),
  });
}

export function updateSettings(req, res) {
  const {
    retentionDays,
    retention_days,
    excludedIpHashes,
    excluded_ip_hashes,
    logFullIp,
    excludeAdminSession,
    alertEmail,
    addCurrentIp,
    rawIpToExclude,
  } = req.body || {};

  const nextRetention = retentionDays ?? retention_days;
  if (nextRetention !== undefined) {
    store.adminSettings.retentionDays = Math.max(1, Math.min(7, parseInt(nextRetention, 10) || 7));
  }
  const nextExcluded = excludedIpHashes ?? excluded_ip_hashes;
  if (Array.isArray(nextExcluded)) {
    store.adminSettings.excludedIpHashes = nextExcluded;
  }
  if (addCurrentIp && req.clientInfo?.ipHash) {
    if (!store.adminSettings.excludedIpHashes.includes(req.clientInfo.ipHash)) {
      store.adminSettings.excludedIpHashes = [
        ...store.adminSettings.excludedIpHashes,
        req.clientInfo.ipHash,
      ];
    }
  }
  if (typeof rawIpToExclude === "string" && rawIpToExclude.trim()) {
    const hashed = hashIp(rawIpToExclude.trim());
    if (!store.adminSettings.excludedIpHashes.includes(hashed)) {
      store.adminSettings.excludedIpHashes = [...store.adminSettings.excludedIpHashes, hashed];
    }
  }
  if (logFullIp !== undefined) {
    store.adminSettings.logFullIp = Boolean(logFullIp);
  }
  if (excludeAdminSession !== undefined) {
    store.adminSettings.excludeAdminSession = Boolean(excludeAdminSession);
  }
  if (alertEmail) {
    store.adminSettings.alertEmail = String(alertEmail).trim();
  }

  store.adminSettings.updatedAt = new Date().toISOString();
  res.json({
    ok: true,
    success: true,
    settings: store.adminSettings,
    storage: store.getStorageStats(),
  });
}

export async function runCleanup(req, res) {
  const { days, retentionDays, clearAll } = req.body || {};
  const threshold = days ?? retentionDays;
  const isClearAll = Boolean(clearAll);
  const result = await store.purgeOldEvents(threshold, isClearAll);
  res.json({
    ok: true,
    success: true,
    purgedCount: result.deletedCount,
    message: isClearAll
      ? `Cleared all ${result.deletedCount} analytics log events.`
      : `Purged ${result.deletedCount} log events older than ${threshold || store.adminSettings.retentionDays} days.`,
    ...result,
  });
}

