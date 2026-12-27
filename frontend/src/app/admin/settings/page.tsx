"use client";

import * as React from "react";
import {
  Settings as SettingsIcon,
  Trash2,
  HardDrive,
  EyeOff,
  CheckCircle2,
  X,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Card } from "@/design-system/primitives/card";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/design-system/primitives/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/design-system/primitives/badge";

export default function AdminSettingsPage() {
  const [retentionDays, setRetentionDays] = React.useState(7);
  const [excludeAdminSession, setExcludeAdminSession] = React.useState(false);
  const [excludedIps, setExcludedIps] = React.useState<string[]>([]);
  const [newIpToExclude, setNewIpToExclude] = React.useState("");
  const [totalRows, setTotalRows] = React.useState(0);
  const [estimatedDbSizeMB, setEstimatedDbSizeMB] = React.useState(0);
  const [maxFreeQuotaMB, setMaxFreeQuotaMB] = React.useState(500);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [isCleaning, setIsCleaning] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  const loadSettings = React.useCallback(async () => {
    try {
      const res = await fetch("/api/v1/admin/settings");
      if (!res.ok) return;
      const data = await res.json();
      const s = data.settings || {};
      const st = data.storage || {};
      setRetentionDays(s.retentionDays ?? s.retention_days ?? 7);
      setExcludeAdminSession(s.excludeAdminSession ?? s.exclude_admin_session ?? true);
      setExcludedIps(s.excludedIpHashes ?? s.excluded_ip_hashes ?? []);
      setTotalRows(st.totalRows ?? 0);
      setEstimatedDbSizeMB(st.estimatedDbSizeMB ?? 0);
      setMaxFreeQuotaMB(st.maxFreeQuotaMB ?? 500);
    } catch (e) {
      console.error("Failed to load admin settings:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const showTempMessage = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  const persistPatch = async (payload: Record<string, any>, successMsg: string) => {
    try {
      const res = await fetch("/api/v1/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Save failed");
      const data = await res.json();
      const s = data.settings || {};
      const st = data.storage || {};
      if (s.retentionDays !== undefined) setRetentionDays(s.retentionDays);
      if (s.excludeAdminSession !== undefined) setExcludeAdminSession(s.excludeAdminSession);
      if (Array.isArray(s.excludedIpHashes)) setExcludedIps(s.excludedIpHashes);
      if (st.totalRows !== undefined) setTotalRows(st.totalRows);
      if (st.estimatedDbSizeMB !== undefined) setEstimatedDbSizeMB(st.estimatedDbSizeMB);
      showTempMessage(successMsg);
    } catch (e: any) {
      showTempMessage("Failed to save settings: " + e.message);
    }
  };

  const quotaUsedPercent =
    maxFreeQuotaMB > 0
      ? Math.min(100, (estimatedDbSizeMB / maxFreeQuotaMB) * 100).toFixed(2)
      : "0.00";

  const handleRunCleanup = async (clearAll = false) => {
    const promptMsg = clearAll
      ? "Clear ALL analytics logs permanently? Dashboard counts and logs will reset to 0."
      : `Run data retention clean-up now? Purges raw logs older than ${retentionDays} days.`;
    if (confirm(promptMsg)) {
      setIsCleaning(true);
      try {
        const res = await fetch("/api/v1/admin/cleanup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ retentionDays, clearAll }),
        });
        const data = await res.json();
        showTempMessage(
          data.message ||
            `Purged ${data.purgedCount ?? data.deletedCount ?? 0} event rows successfully.`
        );
        await loadSettings();
      } catch (e: any) {
        showTempMessage("Cleanup failed: " + e.message);
      } finally {
        setIsCleaning(false);
      }
    }
  };

  const handleAddExcludedIp = async () => {
    const val = newIpToExclude.trim();
    if (!val) return;
    setNewIpToExclude("");
    await persistPatch(
      { rawIpToExclude: val },
      "IP hashed & added to telemetry exclusions."
    );
  };

  const handleExcludeCurrentIp = async () => {
    await persistPatch(
      { addCurrentIp: true },
      "Current IP hashed & added to telemetry exclusions."
    );
  };

  const handleRemoveExcludedIp = async (hashToRemove: string) => {
    const nextList = excludedIps.filter((ip) => ip !== hashToRemove);
    setExcludedIps(nextList);
    await persistPatch({ excludedIpHashes: nextList }, "Removed excluded IP hash.");
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 space-y-6">
      <div className="flex items-center justify-between gap-2.5 pb-3 border-b border-[#29292E]">
        <div className="flex items-center gap-2.5">
          <SettingsIcon className="h-5 w-5 text-[#FF5B63]" />
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#F5F5F5] tracking-tight">
              Retention Policies & Controls
            </h1>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Live database storage metrics, retention purging, and synced IP exclusion rules.
            </p>
          </div>
        </div>
        {loading && (
          <span className="text-[11px] font-mono text-[#A1A1AA]">Loading live config...</span>
        )}
      </div>

      {/* Live Storage Meter */}
      <Card className="p-4 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-[#F5F5F5] font-medium">
            <HardDrive className="h-4 w-4 text-[#FF5B63]" />
            <span>Database Storage Meter (Free {maxFreeQuotaMB}MB Cap)</span>
          </div>
          <span className="font-mono text-[#FF5B63] font-semibold text-xs">
            {estimatedDbSizeMB} MB / {maxFreeQuotaMB} MB ({quotaUsedPercent}%)
          </span>
        </div>

        <div className="w-full h-2 bg-[#18181B] rounded-full overflow-hidden border border-[#29292E]">
          <div
            className="h-full bg-[#FF5B63] rounded-full transition-all"
            style={{ width: `${Math.max(Number(quotaUsedPercent), totalRows > 0 ? 1 : 0)}%` }}
          />
        </div>

        <div className="flex justify-between text-[11px] text-[#A1A1AA] font-mono">
          <span>{totalRows.toLocaleString()} live rows logged</span>
          <span>Alert threshold: 80% (400 MB)</span>
        </div>
      </Card>

      {statusMessage && (
        <div className="p-2.5 rounded-[4px] border border-[#10b981]/30 bg-[#10b981]/10 text-xs text-[#10b981] flex items-center gap-1.5 font-mono">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Retention Purge */}
        <Card className="p-4 space-y-3">
          <div className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5 pb-2 border-b border-[#29292E]">
            <Trash2 className="h-3.5 w-3.5 text-[#FF5B63]" />
            <span>Data Retention Horizon</span>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-[#A1A1AA]">
              Purge Threshold (Max 7 Days Raw Logs · Weekly Avg Archived)
            </Label>
            <div className="grid grid-cols-3 gap-1.5">
              {[1, 3, 7].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => {
                    setRetentionDays(days);
                    persistPatch(
                      { retentionDays: days },
                      `Retention horizon saved to ${days} ${days === 1 ? "day" : "days"}.`
                    );
                  }}
                  className={`py-1 text-xs font-mono rounded-[4px] border transition-colors ${
                    retentionDays === days
                      ? "bg-[#FF5B63] text-white border-transparent"
                      : "border-[#29292E] bg-[#18181B] text-[#A1A1AA] hover:text-[#F5F5F5] hover:border-[#741522]"
                  }`}
                >
                  {days} {days === 1 ? "Day" : "Days"}
                </button>
              ))}
            </div>
          </div>

          <Button
            variant="destructive"
            onClick={() => handleRunCleanup(false)}
            disabled={isCleaning}
            className="w-full h-8 text-xs font-semibold"
          >
            <Trash2 className="h-3 w-3 mr-1" />
            {isCleaning ? "Purging..." : `Purge Logs Older than ${retentionDays} Days`}
          </Button>

          <Button
            variant="outline"
            onClick={() => handleRunCleanup(true)}
            disabled={isCleaning}
            className="w-full h-8 text-xs font-semibold border-[#741522] bg-[#4A1018]/60 text-[#FF5B63] hover:bg-[#4A1018] hover:text-[#FF737A]"
          >
            <Trash2 className="h-3 w-3 mr-1" />
            {isCleaning ? "Clearing..." : "Clear All Analytics Logs (Reset to 0)"}
          </Button>
        </Card>

        {/* IP Exclusion */}
        <Card className="p-4 space-y-3">
          <div className="text-xs font-semibold text-[#F5F5F5] flex items-center gap-1.5 pb-2 border-b border-[#29292E]">
            <EyeOff className="h-3.5 w-3.5 text-[#FF5B63]" />
            <span>Telemetry Exclusions</span>
          </div>

          <div className="flex items-center justify-between p-2 rounded-[4px] bg-[#18181B] border border-[#29292E]">
            <div>
              <span className="text-xs font-medium text-[#F5F5F5] block">
                Admin Session Exclusion
              </span>
              <span className="text-[10px] text-[#A1A1AA]">
                Skip analytics hits while logged in as Staff.
              </span>
            </div>
            <Switch
              checked={excludeAdminSession}
              onCheckedChange={(checked) => {
                setExcludeAdminSession(checked);
                persistPatch(
                  { excludeAdminSession: checked },
                  `Admin session exclusion ${checked ? "enabled" : "disabled"}.`
                );
              }}
            />
          </div>

          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-[#A1A1AA]">Excluded IP Hashes</Label>
              <button
                type="button"
                onClick={handleExcludeCurrentIp}
                className="text-[10px] text-[#FF5B63] hover:text-[#FF737A] hover:underline"
              >
                + Exclude My IP
              </button>
            </div>

            <div className="flex gap-1.5">
              <Input
                placeholder="e.g. 192.168.1.1"
                value={newIpToExclude}
                onChange={(e) => setNewIpToExclude(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddExcludedIp();
                  }
                }}
                className="h-7 text-xs bg-[#18181B] border-[#29292E]"
              />
              <Button
                size="sm"
                type="button"
                onClick={handleAddExcludedIp}
                className="h-7 text-xs px-2.5"
              >
                Add
              </Button>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {excludedIps.length === 0 ? (
                <span className="text-[10px] font-mono text-[#71717a]">
                  No excluded IP hashes yet.
                </span>
              ) : (
                excludedIps.map((ip) => (
                  <Badge
                    key={ip}
                    variant="secondary"
                    className="text-[10px] font-mono text-[#A1A1AA] inline-flex items-center gap-1 pr-1"
                  >
                    <span className="truncate max-w-[160px]">{ip}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExcludedIp(ip)}
                      aria-label={`Remove ${ip}`}
                      className="hover:text-[#FF5B63]"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </Badge>
                ))
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
