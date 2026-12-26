"use client";

import * as React from "react";
import Link from "next/link";
import {
  Users,
  Eye,
  Cpu,
  Download,
  Activity,
  TrendingUp,
  Globe,
  RefreshCw,
  Layers,
  Clock,
  CalendarDays,
} from "lucide-react";
import { Card } from "@/design-system/primitives/card";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  LineChart,
  Line,
} from "recharts";

const TOOL_LABELS: Record<string, string> = {
  "remove-watermark": "Watermark Remover",
  "remove-background": "Background Remover",
  "remove-video-watermark": "Video Watermark Remover",
  "photo-editor": "Photo Editor",
  "image-editor": "Image Editor",
  "apply-effects": "Apply Effects",
  "compress-image": "Compress Image",
  "resize-image": "Resize Image",
  "make-collage": "Collage Maker",
  "retouch": "Face Retouch",
  "video-editor": "Video Trimmer",
  "video-studio": "Video Studio",
  "resize-video": "Resize Video",
  "video-to-audio": "Video to Audio",
  "stem-separator": "Vocal / Stem Remover",
  "vocal-remover": "Vocal Remover",
  "stems": "Stem Studio",
};

function formatToolName(slug: string): string {
  const key = (slug || "general").toLowerCase().replace(/_/g, "-");
  if (TOOL_LABELS[key]) return TOOL_LABELS[key];
  return key
    .split("-")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

function getCategoryMeta(cat: string): { label: string; cls: string } {
  if (cat === "image") {
    return { label: "Photo", cls: "bg-sky-500/15 text-sky-400 border-sky-500/30" };
  }
  if (cat === "video") {
    return { label: "Video", cls: "bg-purple-500/15 text-purple-400 border-purple-500/30" };
  }
  if (cat === "audio") {
    return { label: "Audio", cls: "bg-[#fb6b6a]/15 text-[#fb6b6a] border-[#fb6b6a]/30" };
  }
  return { label: "App", cls: "bg-[#27272a] text-[#a1a1aa] border-[#3f3f46]" };
}

function formatActionLabel(action: string): { label: string; cls: string } {
  if (action === "tool_export" || action === "export") {
    return { label: "Exported", cls: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10" };
  }
  if (action === "tool_process" || action === "process") {
    return { label: "Processed", cls: "text-purple-400 border-purple-500/30 bg-purple-500/10" };
  }
  if (action === "tool_open" || action === "open") {
    return { label: "Opened", cls: "text-sky-400 border-sky-500/30 bg-sky-500/10" };
  }
  if (action === "tool_error" || action === "error") {
    return { label: "Failed", cls: "text-red-400 border-red-500/30 bg-red-500/10" };
  }
  return { label: "Visited", cls: "text-[#a1a1aa] border-[#27272a] bg-[#18181c]" };
}

interface AdminSummary {
  totalVisits?: number;
  uniqueUsers?: number;
  totalOperations?: number;
  successfulExports?: number;
  exportsByCategory?: { audio?: number; image?: number; video?: number };
  exportRate?: string;
  activeLast24h?: number;
  previousWeek?: {
    weekLabel?: string;
    hasData?: boolean;
    activeDays?: number;
    avgVisitorsPerDay?: number;
    totalVisitors?: number;
    avgUniqueUsersPerDay?: number;
    uniqueUsers?: number;
    avgOperationsPerDay?: number;
    totalOperations?: number;
    avgExportsPerDay?: number;
    successfulExports?: number;
  } | null;
}

interface ServiceBreakdownRow {
  tool: string;
  category: string;
  opens: number;
  processes?: number;
  exports: number;
  totalHits: number;
  uniqueUsers?: number;
}

interface ActivityRow {
  id: string;
  ts: string;
  ip_masked: string;
  country_code: string;
  city: string;
  region?: string;
  category: string;
  tool: string;
  action: string;
  exportCount?: number;
}

interface AdminCharts {
  categoryShare?: Array<{ name: string; value: number; color: string }>;
  topTools?: ServiceBreakdownRow[];
  serviceBreakdown?: ServiceBreakdownRow[];
  recentActivity?: ActivityRow[];
  trendLine?: Array<{ date: string; audio: number; image: number; video: number }>;
  geoCountries?: Array<{ code: string; name: string; visits: number; percentage: number }>;
  topCities?: Array<{ city: string; country: string; visits: number }>;
  deviceSplit?: { desktop?: number; mobile?: number; tablet?: number };
  deviceBreakdown?: Array<{ device: string; percentage: number }>;
  webgpuRate?: { supported?: number; fallbackWasm?: number };
  fallbackStats?: { fallbackRatePercent?: number };
}

export default function AdminDashboardPage() {
  const [dateRange, setDateRange] = React.useState<"today" | "7d">("7d");
  const [serviceCatFilter, setServiceCatFilter] = React.useState<"all" | "image" | "video" | "audio">("all");
  const [kpis, setKpis] = React.useState<AdminSummary | null>(null);
  const [charts, setCharts] = React.useState<AdminCharts | null>(null);
  const [loading, setLoading] = React.useState(true);

  const loadDashboardData = React.useCallback(async (range: "today" | "7d") => {
    const [summaryData, chartsData] = await Promise.all([
      fetch(`/api/v1/admin/summary?range=${range}`).then((r) => r.json()),
      fetch(`/api/v1/admin/charts?range=${range}`).then((r) => r.json()),
    ]);
    return { summaryData, chartsData };
  }, []);

  const fetchDashboard = React.useCallback(async () => {
    setLoading(true);
    try {
      const { summaryData, chartsData } = await loadDashboardData(dateRange);
      setKpis(summaryData);
      setCharts(chartsData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [dateRange, loadDashboardData]);

  React.useEffect(() => {
    let cancelled = false;
    const runFetch = async () => {
      try {
        const { summaryData, chartsData } = await loadDashboardData(dateRange);
        if (!cancelled) {
          setKpis(summaryData);
          setCharts(chartsData);
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void runFetch();
    const timer = setInterval(() => {
      void runFetch();
    }, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [dateRange, loadDashboardData]);

  const serviceBreakdown: ServiceBreakdownRow[] = charts?.serviceBreakdown || [];
  const filteredServices =
    serviceCatFilter === "all"
      ? serviceBreakdown
      : serviceBreakdown.filter((s) => s.category === serviceCatFilter);
  const recentActivity: ActivityRow[] = charts?.recentActivity || [];
  const filteredActivity =
    serviceCatFilter === "all"
      ? recentActivity
      : recentActivity.filter((ev) => ev.category === serviceCatFilter);
  const rangeLabel = dateRange === "today" ? "Today" : "Last 7 Days";
  const prevWeek = kpis?.previousWeek;

  const hasCategoryData = charts?.categoryShare && charts.categoryShare.length > 0;
  const hasToolData = charts?.topTools && charts.topTools.length > 0;
  const hasGeoCountries = charts?.geoCountries && charts.geoCountries.length > 0;
  const hasTopCities = charts?.topCities && charts.topCities.length > 0;

  const fallbackPct = (label: string) =>
    charts?.deviceBreakdown?.find((d) => d.device === label)?.percentage ?? 0;

  const totalDev =
    (charts?.deviceSplit?.desktop || 0) +
    (charts?.deviceSplit?.mobile || 0) +
    (charts?.deviceSplit?.tablet || 0);

  const hasBreakdownPct = Array.isArray(charts?.deviceBreakdown) && charts.deviceBreakdown.length > 0;
  const desktopPct =
    totalDev > 0
      ? Math.round(((charts?.deviceSplit?.desktop || 0) / totalDev) * 100)
      : fallbackPct("Desktop");
  const mobilePct =
    totalDev > 0
      ? Math.round(((charts?.deviceSplit?.mobile || 0) / totalDev) * 100)
      : fallbackPct("Mobile");
  const tabletPct =
    totalDev > 0
      ? Math.round(((charts?.deviceSplit?.tablet || 0) / totalDev) * 100)
      : fallbackPct("Tablet");
  const hasDeviceStats = totalDev > 0 || hasBreakdownPct;

  const webgpuSupportedPct =
    charts?.webgpuRate?.supported ??
    (charts?.fallbackStats
      ? Math.max(0, Math.round(100 - (charts.fallbackStats.fallbackRatePercent || 0)))
      : 0);
  const wasmFallbackPct =
    charts?.webgpuRate?.fallbackWasm ??
    Math.round(charts?.fallbackStats?.fallbackRatePercent ?? 0);

  return (
    <div className="container mx-auto max-w-7xl px-4 py-6 space-y-6">
      {/* Top Banner & Date Range Selector */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#27272a]">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Analytics & Operations Dashboard
          </h1>
          <p className="text-xs text-[#a1a1aa] mt-0.5">
            Real-time live telemetry, tool performance, and hardware capability insights.
          </p>
        </div>

        {/* Date Range Picker & Refresh */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchDashboard}
            disabled={loading}
            className="h-7 px-2.5 rounded-[6px] border border-[#27272a] bg-[#121215] text-xs text-[#a1a1aa] hover:text-white inline-flex items-center gap-1"
            title="Refresh dashboard stats"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <div className="flex items-center gap-1 bg-[#121215] p-1 rounded-[6px] border border-[#27272a]">
            {(["today", "7d"] as const).map((r) => (
              <button
                key={r}
                onClick={() => setDateRange(r)}
                className={`text-xs h-6 px-2.5 rounded-[4px] capitalize font-medium transition-colors ${
                  dateRange === r
                    ? "bg-[#fb6b6a] text-white"
                    : "text-[#a1a1aa] hover:text-white"
                }`}
              >
                {r === "today" ? "Today" : "7 Days"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Cards (Zero Mock: pure live counts) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="p-3.5 border-[#27272a] bg-[#121215]">
          <div className="flex items-center justify-between text-[#a1a1aa] mb-1">
            <span className="text-[11px] font-medium">Total Visitors</span>
            <Eye className="h-3.5 w-3.5 text-[#52525b]" />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {kpis?.totalVisits ?? 0}
          </div>
          <div className="text-[10px] text-[#a1a1aa] flex items-center gap-1 mt-1 font-mono">
            {(kpis?.totalVisits ?? 0) > 0 ? (
              <span className="text-[#10b981] flex items-center gap-0.5">
                <TrendingUp className="h-3 w-3" /> Live traffic
              </span>
            ) : (
              "0 recorded"
            )}
          </div>
        </Card>

        <Card className="p-3.5 border-[#27272a] bg-[#121215]">
          <div className="flex items-center justify-between text-[#a1a1aa] mb-1">
            <span className="text-[11px] font-medium">Unique Users</span>
            <Users className="h-3.5 w-3.5 text-[#52525b]" />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {kpis?.uniqueUsers ?? 0}
          </div>
          <div className="text-[10px] text-[#a1a1aa] mt-1 font-mono">Hashed IP Salted</div>
        </Card>

        <Card className="p-3.5 border-[#27272a] bg-[#121215]">
          <div className="flex items-center justify-between text-[#a1a1aa] mb-1">
            <span className="text-[11px] font-medium">Tool Operations</span>
            <Cpu className="h-3.5 w-3.5 text-[#52525b]" />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {kpis?.totalOperations ?? 0}
          </div>
          <div className="text-[10px] text-[#a1a1aa] mt-1 font-mono">In-browser tasks</div>
        </Card>

        <Card className="p-3.5 border-[#27272a] bg-[#121215]">
          <div className="flex items-center justify-between text-[#a1a1aa] mb-1">
            <span className="text-[11px] font-medium">Successful Exports</span>
            <Download className="h-3.5 w-3.5 text-[#fb6b6a]" />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {kpis?.successfulExports ?? 0}
          </div>
          <div className="text-[10px] text-[#fb6b6a] font-mono font-medium mt-1">
            {kpis?.exportRate ?? "0.0%"} conversion
          </div>
          {kpis?.exportsByCategory && (
            <div className="text-[10px] text-[#a1a1aa] font-mono mt-1 flex flex-wrap gap-x-2">
              <span className="text-sky-400">Photo: {kpis.exportsByCategory.image ?? 0}</span>
              <span className="text-purple-400">Video: {kpis.exportsByCategory.video ?? 0}</span>
              <span className="text-[#fb6b6a]">Audio: {kpis.exportsByCategory.audio ?? 0}</span>
            </div>
          )}
        </Card>

        <Card className="p-3.5 border-[#27272a] bg-[#121215] col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-[#a1a1aa] mb-1">
            <span className="text-[11px] font-medium">Active (Last 24h)</span>
            <Activity className="h-3.5 w-3.5 text-[#10b981]" />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {kpis?.activeLast24h ?? 0}
          </div>
          <div className="text-[10px] text-[#a1a1aa] mt-1 font-mono">
            {(kpis?.activeLast24h ?? 0) > 0 ? "Active today" : "0 active today"}
          </div>
        </Card>
      </div>

      {/* Previous Week Daily Average Rollup (Mon-Sun, updates when new week starts) */}
      <Card className="p-4 border-[#27272a] bg-[#121215]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#27272a]">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#fb6b6a]" />
            <div>
              <span className="text-xs font-semibold text-white">
                Previous Week Average (Mon–Sun)
              </span>
              <span className="ml-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#18181c] border border-[#27272a] text-[#fb6b6a]">
                {prevWeek?.weekLabel || "Last Week"}
              </span>
            </div>
          </div>
          <span className="text-[11px] font-mono text-[#a1a1aa]">
            {prevWeek?.hasData
              ? `${prevWeek.activeDays ?? 0}/7 active days · Archived automatically on new week`
              : "No visits recorded in last week yet · Updates every Monday"}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3">
          <div className="p-3 rounded-[6px] bg-[#09090b] border border-[#27272a]">
            <span className="text-[11px] text-[#a1a1aa] block">Avg Visitors / Day</span>
            <div className="text-lg font-bold text-white font-mono mt-0.5">
              {prevWeek?.avgVisitorsPerDay ?? 0}
            </div>
            <span className="text-[10px] font-mono text-[#71717a]">
              Weekly Total: {prevWeek?.totalVisitors ?? 0}
            </span>
          </div>

          <div className="p-3 rounded-[6px] bg-[#09090b] border border-[#27272a]">
            <span className="text-[11px] text-[#a1a1aa] block">Avg Unique Users / Day</span>
            <div className="text-lg font-bold text-white font-mono mt-0.5">
              {prevWeek?.avgUniqueUsersPerDay ?? 0}
            </div>
            <span className="text-[10px] font-mono text-[#71717a]">
              Weekly Unique: {prevWeek?.uniqueUsers ?? 0}
            </span>
          </div>

          <div className="p-3 rounded-[6px] bg-[#09090b] border border-[#27272a]">
            <span className="text-[11px] text-[#a1a1aa] block">Avg Operations / Day</span>
            <div className="text-lg font-bold text-white font-mono mt-0.5">
              {prevWeek?.avgOperationsPerDay ?? 0}
            </div>
            <span className="text-[10px] font-mono text-[#71717a]">
              Weekly Total: {prevWeek?.totalOperations ?? 0}
            </span>
          </div>

          <div className="p-3 rounded-[6px] bg-[#09090b] border border-[#27272a]">
            <span className="text-[11px] text-[#a1a1aa] block">Avg Exports / Day</span>
            <div className="text-lg font-bold text-[#fb6b6a] font-mono mt-0.5">
              {prevWeek?.avgExportsPerDay ?? 0}
            </div>
            <span className="text-[10px] font-mono text-[#71717a]">
              Weekly Total: {prevWeek?.successfulExports ?? 0}
            </span>
          </div>
        </div>
      </Card>

      {/* Category Share & Top Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Category Share Donut Chart */}
        <Card className="p-4 border-[#27272a] bg-[#121215]">
          <span className="text-xs font-semibold text-white mb-2 block">
            Category Share (% Operations)
          </span>
          <div className="h-52 w-full flex items-center justify-center">
            {hasCategoryData ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.categoryShare}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    stroke="#121215"
                    strokeWidth={2}
                  >
                    {charts?.categoryShare?.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: "#18181c", borderColor: "#27272a", fontSize: "11px" }}
                    formatter={(val) => [`${String(val ?? "")}`, "Operations"]}
                  />
                  <Legend verticalAlign="bottom" height={30} iconSize={8} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center p-4">
                <span className="text-xs text-[#a1a1aa] block">No operations recorded yet</span>
                <span className="text-[10px] text-[#52525b] mt-1 block">
                  Category breakdown will display as users process audio, images, or video.
                </span>
              </div>
            )}
          </div>
        </Card>

        {/* Top Tools Leaderboard Bar Chart */}
        <Card className="p-4 border-[#27272a] bg-[#121215] lg:col-span-2">
          <span className="text-xs font-semibold text-white mb-2 block">
            Top Tools Activity (Opened vs Processed vs Exported)
          </span>
          <div className="h-52 w-full flex items-center justify-center">
            {hasToolData ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.topTools}>
                  <XAxis dataKey="tool" stroke="#52525b" fontSize={10} tickLine={false} />
                  <YAxis stroke="#52525b" fontSize={10} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: "#18181c", borderColor: "#27272a", fontSize: "11px" }} />
                  <Legend verticalAlign="bottom" height={30} iconSize={8} />
                  <Bar dataKey="opens" name="Opened" fill="#3f3f46" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="processes" name="Processed" fill="#a855f7" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="exports" name="Exported" fill="#fb6b6a" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center p-4">
                <span className="text-xs text-[#a1a1aa] block">No tool activity recorded yet</span>
                <span className="text-[10px] text-[#52525b] mt-1 block">
                  Activity per tool (opens, processes, exports) will rank here in real time.
                </span>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Operations Trend Line */}
      <Card className="p-4 border-[#27272a] bg-[#121215]">
        <span className="text-xs font-semibold text-white mb-2 block">
          Daily Operations Trend
        </span>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={charts?.trendLine || []}>
              <XAxis dataKey="date" stroke="#52525b" fontSize={10} tickLine={false} />
              <YAxis stroke="#52525b" fontSize={10} tickLine={false} />
              <Tooltip contentStyle={{ backgroundColor: "#18181c", borderColor: "#27272a", fontSize: "11px" }} />
              <Legend verticalAlign="bottom" height={30} iconSize={8} />
              <Line type="monotone" dataKey="audio" stroke="#fb6b6a" strokeWidth={2} name="Audio Tools" dot={false} />
              <Line type="monotone" dataKey="image" stroke="#a855f7" strokeWidth={2} name="Photo Tools" dot={false} />
              <Line type="monotone" dataKey="video" stroke="#38bdf8" strokeWidth={2} name="Video Tools" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Geography & Devices */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 border-[#27272a] bg-[#121215]">
          <span className="text-xs font-semibold text-white mb-3 flex items-center gap-1.5">
            <Globe className="h-3.5 w-3.5 text-[#fb6b6a]" />
            Visitor Countries ({rangeLabel})
          </span>
          <div className="space-y-2.5">
            {hasGeoCountries ? (
              charts?.geoCountries?.map((c) => (
                <div key={c.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#f4f4f5] font-medium">
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#18181c] border border-[#27272a] text-[#fb6b6a] mr-1.5">
                        {c.code}
                      </span>
                      {c.name}
                    </span>
                    <span className="font-mono text-white text-[11px]">
                      {c.visits} ({c.percentage}%)
                    </span>
                  </div>
                  <div className="h-1 w-full bg-[#18181c] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#fb6b6a] rounded-full"
                      style={{ width: `${c.percentage}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#a1a1aa] italic py-4 text-center">
                No visitor locations recorded yet.
              </p>
            )}
          </div>
        </Card>

        <Card className="p-4 border-[#27272a] bg-[#121215]">
          <span className="text-xs font-semibold text-white mb-3 block">
            Top Visitor Cities ({rangeLabel})
          </span>
          <div className="space-y-2">
            {hasTopCities ? (
              charts?.topCities?.map((c) => (
                <div key={`${c.city}_${c.country}`} className="flex items-center justify-between text-xs py-1 border-b border-[#27272a]/40 last:border-none">
                  <span className="text-[#f4f4f5]">
                    {c.city} <span className="text-[#a1a1aa] font-mono text-[10px]">({c.country})</span>
                  </span>
                  <span className="font-mono text-sky-400 text-[11px] font-semibold">{c.visits} hits</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#a1a1aa] italic py-4 text-center">
                No city traffic recorded yet.
              </p>
            )}
          </div>
        </Card>

        <Card className="p-4 border-[#27272a] bg-[#121215] space-y-3">
          <span className="text-xs font-semibold text-white block">
            Hardware & Platform Split
          </span>
          {hasDeviceStats ? (
            <div>
              <div className="h-2 w-full bg-[#18181c] rounded-full flex overflow-hidden border border-[#27272a]">
                <div style={{ width: `${desktopPct}%` }} className="bg-[#fb6b6a]" title={`Desktop: ${desktopPct}%`} />
                <div style={{ width: `${mobilePct}%` }} className="bg-sky-400" title={`Mobile: ${mobilePct}%`} />
                <div style={{ width: `${tabletPct}%` }} className="bg-emerald-400" title={`Tablet: ${tabletPct}%`} />
              </div>
              <div className="flex justify-between text-[10px] text-[#a1a1aa] mt-1 font-mono">
                <span>Desktop: {desktopPct}%</span>
                <span>Mobile: {mobilePct}%</span>
                <span>Tablet: {tabletPct}%</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#a1a1aa] italic py-2 text-center">
              0 device sessions recorded
            </p>
          )}

          <div className="pt-2 border-t border-[#27272a] text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-[#10b981] font-mono text-[11px]">● WebGPU Native (Fast)</span>
              <span className="font-mono text-white text-[11px]">{webgpuSupportedPct}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-400 font-mono text-[11px]">● WASM Fallback (Safe)</span>
              <span className="font-mono text-white text-[11px]">{wasmFallbackPct}%</span>
            </div>
          </div>
        </Card>
      </div>

      {/* All Services Used Breakdown + Recent Visitors (Selected Window — Default 7 Days) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 border-[#27272a] bg-[#121215] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#27272a]">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[#fb6b6a]" />
                Services Used ({rangeLabel})
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                {filteredServices.reduce((sum, s) => sum + (s.exports || 0), 0)} exports
              </span>
            </div>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "image", label: "Photo" },
                  { id: "video", label: "Video" },
                  { id: "audio", label: "Audio" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setServiceCatFilter(tab.id)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                    serviceCatFilter === tab.id
                      ? "bg-[#fb6b6a] text-white border-transparent"
                      : "bg-[#18181c] text-[#a1a1aa] border-[#27272a] hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <Link href="/admin/logs" className="text-[11px] font-mono text-[#fb6b6a] hover:underline ml-1.5">
                Logs &rarr;
              </Link>
            </div>
          </div>
          {filteredServices.length === 0 ? (
            <p className="text-xs text-[#a1a1aa] italic py-6 text-center">
              No {serviceCatFilter === "all" ? "" : getCategoryMeta(serviceCatFilter).label.toLowerCase() + " "}services recorded in {rangeLabel.toLowerCase()} yet.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs text-[#f4f4f5]">
                <thead className="text-[10px] font-mono uppercase text-[#a1a1aa] border-b border-[#27272a]">
                  <tr>
                    <th className="py-1.5 pr-2">Tool Used</th>
                    <th className="py-1.5 px-2">Type</th>
                    <th className="py-1.5 px-2 text-right">Users</th>
                    <th className="py-1.5 px-2 text-right">Opens</th>
                    <th className="py-1.5 px-2 text-right">Used</th>
                    <th className="py-1.5 px-2 text-right">Exports</th>
                    <th className="py-1.5 pl-2 text-right">Hits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#27272a]/50">
                  {filteredServices.map((srv) => {
                    const cat = getCategoryMeta(srv.category);
                    return (
                      <tr key={srv.tool} className="hover:bg-[#18181c]">
                        <td className="py-2 pr-2 font-medium text-white whitespace-nowrap">
                          {formatToolName(srv.tool)}
                        </td>
                        <td className="py-2 px-2">
                          <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${cat.cls}`}>
                            {cat.label}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-sky-400">
                          {srv.uniqueUsers ?? 1}
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[#a1a1aa]">{srv.opens}</td>
                        <td className="py-2 px-2 text-right font-mono text-purple-400">{srv.processes ?? 0}</td>
                        <td className="py-2 px-2 text-right font-mono text-[#10b981]">{srv.exports}</td>
                        <td className="py-2 pl-2 text-right font-mono text-[#fb6b6a] font-semibold">
                          {srv.totalHits}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="p-4 border-[#27272a] bg-[#121215] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#27272a]">
            <span className="text-xs font-semibold text-white flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-400" />
              Who Used What ({rangeLabel})
            </span>
            <Link href="/admin/logs" className="text-[11px] font-mono text-sky-400 hover:underline">
              Inspect All &rarr;
            </Link>
          </div>
          {filteredActivity.length === 0 ? (
            <p className="text-xs text-[#a1a1aa] italic py-6 text-center">
              No visitor hits recorded in {rangeLabel.toLowerCase()} yet.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs text-[#f4f4f5]">
                <thead className="text-[10px] font-mono uppercase text-[#a1a1aa] border-b border-[#27272a]">
                  <tr>
                    <th className="py-1.5 pr-2">User (IP & City)</th>
                    <th className="py-1.5 px-2">Type</th>
                    <th className="py-1.5 px-2">Tool</th>
                    <th className="py-1.5 px-2">Action</th>
                    <th className="py-1.5 px-2 text-right">Exports</th>
                    <th className="py-1.5 pl-2 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#27272a]/50">
                  {filteredActivity.map((ev) => {
                    const locParts = [ev.city && ev.city !== "Unknown" ? ev.city : "", ev.region || "", ev.country_code]
                      .filter(Boolean);
                    const cat = getCategoryMeta(ev.category);
                    const act = formatActionLabel(ev.action);
                    const expCount = ev.exportCount ?? (ev.action === "tool_export" || ev.action === "export" ? 1 : 0);
                    return (
                      <tr key={ev.id} className="hover:bg-[#18181c]">
                        <td className="py-2 pr-2 whitespace-nowrap">
                          <div className="font-mono text-[11px] text-[#fb6b6a] leading-tight">
                            {ev.ip_masked}
                          </div>
                          <div className="text-[10px] text-[#a1a1aa]">
                            {locParts.join(", ") || "Unknown"}
                          </div>
                        </td>
                        <td className="py-2 px-2">
                          <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${cat.cls}`}>
                            {cat.label}
                          </span>
                        </td>
                        <td className="py-2 px-2 font-medium text-white whitespace-nowrap">
                          {formatToolName(ev.tool)}
                        </td>
                        <td className="py-2 px-2">
                          <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${act.cls}`}>
                            {act.label}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right font-mono">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border ${
                              expCount > 0
                                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30 font-semibold"
                                : "bg-[#18181c] text-[#71717a] border-[#27272a]"
                            }`}
                          >
                            {expCount}
                          </span>
                        </td>
                        <td className="py-2 pl-2 text-right font-mono text-[10px] text-[#a1a1aa] whitespace-nowrap">
                          {new Date(ev.ts).toLocaleTimeString("en-IN", {
                            timeZone: "Asia/Kolkata",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
