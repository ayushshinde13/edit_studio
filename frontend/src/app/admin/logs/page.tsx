"use client";

import * as React from "react";
import {
  ListOrdered,
  Search,
  Download,
  Pause,
  Play,
  RotateCcw,
  Clock,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Input } from "@/design-system/primitives/input";
import { Badge } from "@/design-system/primitives/badge";
import { Card } from "@/design-system/primitives/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

interface AdminLogItem {
  id: string;
  ts: string;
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
  device_class?: string;
  os?: string;
  browser?: string;
  backend_used?: string;
  metadata?: Record<string, unknown>;
}

export default function AdminLogsPage() {
  const [logs, setLogs] = React.useState<AdminLogItem[]>([]);
  const [total, setTotal] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [timezone, setTimezone] = React.useState<"UTC" | "IST">("IST");
  const [isPaused, setIsPaused] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState<"csv" | "json" | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const [toolFilter, setToolFilter] = React.useState("all");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [actionFilter, setActionFilter] = React.useState("all");
  const [countryFilter, setCountryFilter] = React.useState("all");
  const [ipSearch, setIpSearch] = React.useState("");

  const [selectedRow, setSelectedRow] = React.useState<AdminLogItem | null>(null);

  const buildLogsQuery = React.useCallback(() => {
    return new URLSearchParams({
      page: page.toString(),
      pageSize: "50",
      tool: toolFilter,
      category: categoryFilter,
      action: actionFilter,
      country: countryFilter,
      ipSearch,
    });
  }, [page, toolFilter, categoryFilter, actionFilter, countryFilter, ipSearch]);

  const fetchLogs = React.useCallback(
    async (force = false) => {
      if (isPaused && !force) return;
      if (force) setIsRefreshing(true);
      try {
        const q = buildLogsQuery();
        const res = await fetch(`/api/v1/admin/logs?${q.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (res.status === 401) {
            throw new Error("Session expired. Please sign in again.");
          }
          throw new Error(`Server returned ${res.status}`);
        }
        const data = await res.json();
        setLogs(data.items || []);
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 1);
        if (force) {
          const syncedAt = new Date().toLocaleTimeString("en-IN", {
            timeZone: "Asia/Kolkata",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
          });
          setStatusMessage(`Logs synced at ${syncedAt} IST.`);
        } else {
          setStatusMessage(null);
        }
      } catch (e) {
        console.error(e);
        const msg = e instanceof Error ? e.message : "Network error";
        setStatusMessage(`Could not refresh logs (${msg}).`);
      } finally {
        setIsRefreshing(false);
      }
    },
    [buildLogsQuery, isPaused]
  );

  React.useEffect(() => {
    if (isPaused) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const q = buildLogsQuery();
        const res = await fetch(`/api/v1/admin/logs?${q.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (res.status === 401) {
            throw new Error("Session expired. Please sign in again.");
          }
          throw new Error(`Server returned ${res.status}`);
        }
        const data = await res.json();
        if (!cancelled) {
          setLogs(data.items || []);
          setTotal(data.total || 0);
          setTotalPages(data.totalPages || 1);
          setStatusMessage(null);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) {
          const msg = e instanceof Error ? e.message : "Network error";
          setStatusMessage(`Could not refresh logs (${msg}).`);
        }
      }
    };
    void poll();
    const interval = setInterval(() => {
      void poll();
    }, 8000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [buildLogsQuery, isPaused]);

  const formatTimestamp = (isoString: string) => {
    const d = new Date(isoString);
    if (timezone === "UTC") {
      return d.toISOString().replace("T", " ").substring(0, 19);
    } else {
      return d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
    }
  };

  const handleExport = async (format: "csv" | "json") => {
    setIsExporting(format);
    setStatusMessage(null);
    try {
      const q = new URLSearchParams({
        format,
        category: categoryFilter,
        tool: toolFilter,
        action: actionFilter,
      });
      const res = await fetch(`/api/v1/admin/logs/export?${q.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `editshub_analytics_logs_${Date.now()}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setStatusMessage(`Exported ${format.toUpperCase()} successfully.`);
    } catch (err) {
      console.error("Log export error:", err);
      setStatusMessage(`Failed to export ${format.toUpperCase()}.`);
    } finally {
      setIsExporting(null);
    }
  };

  return (
    <div className="container mx-auto max-w-7xl px-4 py-6 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-[#29292E]">
        <div>
          <div className="flex items-center gap-2">
            <ListOrdered className="h-5 w-5 text-[#FF5B63]" />
            <h1 className="text-xl sm:text-2xl font-bold text-[#F5F5F5] tracking-tight">
              Live Activity Stream
            </h1>
          </div>
          <p className="text-xs text-[#A1A1AA] mt-0.5">
            Real-time feed with masked IP addresses and zero file content exposure.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-xs h-7 px-2"
            disabled={isRefreshing}
            onClick={() => fetchLogs(true)}
          >
            <RefreshCw className={`h-3 w-3 mr-1 ${isRefreshing ? "animate-spin" : ""}`} />
            {isRefreshing ? "Syncing" : "Refresh"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-xs h-7 px-2"
            title="Switch between IST and UTC timestamps"
            onClick={() => {
              setTimezone((tz) => {
                const next = tz === "UTC" ? "IST" : "UTC";
                setStatusMessage(`Timestamps switched to ${next}.`);
                return next;
              });
            }}
          >
            <Clock className="h-3 w-3 mr-1" />
            {timezone}
          </Button>

          <Button
            type="button"
            size="sm"
            variant={isPaused ? "default" : "outline"}
            className="text-xs h-7 px-2"
            onClick={() => {
              setIsPaused((prev) => {
                const next = !prev;
                setStatusMessage(next ? "Live auto-refresh paused." : "Live auto-refresh resumed.");
                return next;
              });
            }}
          >
            {isPaused ? <Play className="h-3 w-3 mr-1" /> : <Pause className="h-3 w-3 mr-1" />}
            {isPaused ? "Resume" : "Pause"}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-xs h-7 px-2"
            disabled={isExporting !== null}
            onClick={() => handleExport("csv")}
          >
            <Download className="h-3 w-3 mr-1" />
            {isExporting === "csv" ? "..." : "CSV"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-xs h-7 px-2"
            disabled={isExporting !== null}
            onClick={() => handleExport("json")}
          >
            {isExporting === "json" ? "..." : "JSON"}
          </Button>
        </div>
      </div>

      {statusMessage && (
        <div className="px-3 py-1.5 rounded-[4px] border border-[#29292E] bg-[#121214] text-[11px] font-mono text-[#A1A1AA]">
          {statusMessage}
        </div>
      )}

      {/* Filter Controls Bar */}
      <Card className="p-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#A1A1AA] absolute left-2.5 top-2.5" />
            <Input
              placeholder="Filter IP or Hash..."
              value={ipSearch}
              onChange={(e) => {
                setIpSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8 h-8 text-xs bg-[#18181B] border-[#29292E]"
            />
          </div>

          <Input
            placeholder="Filter tool slug..."
            value={toolFilter === "all" ? "" : toolFilter}
            onChange={(e) => {
              setToolFilter(e.target.value.trim() || "all");
              setPage(1);
            }}
            className="h-8 text-xs bg-[#18181B] border-[#29292E]"
          />

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-[6px] bg-[#18181B] border border-[#29292E] px-2 text-xs text-[#F5F5F5] focus:outline-none focus:border-[#741522]"
          >
            <option value="all">All Categories</option>
            <option value="audio">Audio Hub</option>
            <option value="image">Photo Studio</option>
            <option value="video">Video Studio</option>
            <option value="general">General</option>
          </select>

          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-[6px] bg-[#18181B] border border-[#29292E] px-2 text-xs text-[#F5F5F5] focus:outline-none focus:border-[#741522]"
          >
            <option value="all">All Actions</option>
            <option value="page_view">Page View</option>
            <option value="tool_open">Tool Open</option>
            <option value="tool_process">Process File</option>
            <option value="tool_export">Export File</option>
            <option value="error">Errors</option>
          </select>

          <select
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 rounded-[6px] bg-[#18181B] border border-[#29292E] px-2 text-xs text-[#F5F5F5] focus:outline-none focus:border-[#741522]"
          >
            <option value="all">All Countries</option>
            <option value="IN">India (IN)</option>
            <option value="US">United States (US)</option>
            <option value="GB">United Kingdom (GB)</option>
            <option value="CA">Canada (CA)</option>
            <option value="AU">Australia (AU)</option>
            <option value="AE">UAE (AE)</option>
            <option value="DE">Germany (DE)</option>
            <option value="SG">Singapore (SG)</option>
            <option value="JP">Japan (JP)</option>
          </select>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setToolFilter("all");
              setCategoryFilter("all");
              setActionFilter("all");
              setCountryFilter("all");
              setIpSearch("");
              setPage(1);
              setStatusMessage("Filters cleared.");
            }}
            className="text-xs h-8 text-[#A1A1AA] hover:text-[#F5F5F5]"
          >
            <RotateCcw className="h-3 w-3 mr-1" />
            Reset Filters
          </Button>
        </div>
      </Card>

      {/* Log Activity Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-[#F5F5F5]">
            <thead className="bg-[#18181B] text-[#A1A1AA] border-b border-[#29292E] uppercase font-mono text-[10px]">
              <tr>
                <th className="p-2.5">Timestamp ({timezone})</th>
                <th className="p-2.5">Masked IP</th>
                <th className="p-2.5">Location</th>
                <th className="p-2.5">Category</th>
                <th className="p-2.5">Tool Used</th>
                <th className="p-2.5">Action</th>
                <th className="p-2.5">Status</th>
                <th className="p-2.5">Metadata Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#29292E]/60">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-xs text-[#A1A1AA]">
                    No activity logs recorded yet. Events will appear here in real time as visitors use EditsHub tools.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => setSelectedRow(log)}
                    className="hover:bg-[#18181B] cursor-pointer transition-colors"
                  >
                  <td className="p-2.5 font-mono text-[#A1A1AA] whitespace-nowrap">
                    {formatTimestamp(log.ts)}
                  </td>
                  <td className="p-2.5 font-mono text-[#FF5B63] whitespace-nowrap">
                    {log.ip_masked}
                  </td>
                  <td className="p-2.5 whitespace-nowrap">
                    {log.city}
                    {log.region || log.metadata?.region
                      ? `, ${log.region || log.metadata?.region}`
                      : ""}{" "}
                    ({log.country_code})
                  </td>
                  <td className="p-2.5 capitalize">{log.category}</td>
                  <td className="p-2.5 font-semibold text-[#F5F5F5] whitespace-nowrap">
                    {log.tool}
                  </td>
                  <td className="p-2.5">
                    <span className="capitalize px-1.5 py-0.5 rounded bg-[#18181B] border border-[#29292E] text-[#A1A1AA] font-mono text-[10px]">
                      {log.action}
                    </span>
                  </td>
                  <td className="p-2.5">
                    {log.ok ? (
                      <Badge variant="success" className="text-[9px] py-0">
                        Success
                      </Badge>
                    ) : (
                      <Badge variant="error" className="text-[9px] py-0">
                        {log.error_type || "Error"}
                      </Badge>
                    )}
                  </td>
                  <td className="p-2.5 font-mono text-[10px] text-[#A1A1AA] max-w-xs truncate">
                    {JSON.stringify(log.metadata)}
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>

        <div className="p-3 border-t border-[#29292E] flex items-center justify-between text-xs text-[#A1A1AA] bg-[#0D0D0F]">
          <span>
            Page <strong className="text-[#F5F5F5] font-mono">{page}</strong> of{" "}
            <strong className="text-[#F5F5F5] font-mono">{totalPages}</strong> ({total} events)
          </span>

          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 text-xs px-2"
            >
              <ChevronLeft className="h-3 w-3 mr-0.5" />
              Prev
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="h-7 text-xs px-2"
            >
              Next
              <ChevronRight className="h-3 w-3 ml-0.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Row Detail Dialog */}
      {selectedRow && (
        <Dialog open={!!selectedRow} onOpenChange={() => setSelectedRow(null)}>
          <DialogContent className="max-w-md p-4 glass-modal text-[#F5F5F5] rounded-[8px]">
            <DialogHeader className="pb-2 border-b border-[#29292E]">
              <DialogTitle className="text-sm font-semibold flex items-center justify-between">
                <span>Event Telemetry Detail</span>
                {selectedRow.ok ? (
                  <Badge variant="success">OK</Badge>
                ) : (
                  <Badge variant="error">{selectedRow.error_type}</Badge>
                )}
              </DialogTitle>
              <DialogDescription className="font-mono text-[10px] text-[#A1A1AA]">
                ID: {selectedRow.id}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2.5 text-xs pt-2">
              <div className="grid grid-cols-2 gap-2 p-2.5 rounded-[6px] bg-[#121214] border border-[#29292E]">
                <div>
                  <span className="text-[#A1A1AA] text-[10px]">Tool:</span>
                  <div className="text-[#F5F5F5] font-medium">{selectedRow.tool}</div>
                </div>
                <div>
                  <span className="text-[#A1A1AA] text-[10px]">Action:</span>
                  <div className="text-[#F5F5F5] font-medium uppercase font-mono">{selectedRow.action}</div>
                </div>
                <div>
                  <span className="text-[#A1A1AA] text-[10px]">Masked IP:</span>
                  <div className="text-[#FF5B63] font-mono">{selectedRow.ip_masked}</div>
                </div>
                <div>
                  <span className="text-[#A1A1AA] text-[10px]">Location:</span>
                  <div className="text-[#F5F5F5]">
                    {[selectedRow.city, selectedRow.metadata?.region, selectedRow.country_code]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                </div>
              </div>

              <div>
                <span className="text-[#A1A1AA] text-[10px] block mb-1">
                  Metadata (Zero file content):
                </span>
                <pre className="p-2.5 rounded-[6px] bg-[#0D0D0F] border border-[#29292E] text-[10px] font-mono text-[#10b981] overflow-x-auto">
                  {JSON.stringify(selectedRow.metadata, null, 2)}
                </pre>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
