import { NextRequest, NextResponse } from "next/server";
import { getSummaryKPIs } from "@/lib/supabase/server";
import { getBackendApiUrl } from "@/lib/api/backendUrl";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const range = searchParams.get("range") || "7d";
  const token = req.cookies.get("edito_admin_auth")?.value;
  const backendUrl = getBackendApiUrl();

  try {
    const res = await fetch(`${backendUrl}/admin/summary?range=${encodeURIComponent(range)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json({
        totalVisits: data.totalVisitors ?? 0,
        uniqueUsers: data.uniqueUsers ?? 0,
        totalOperations: data.totalOperations ?? 0,
        successfulExports: data.successfulExports ?? 0,
        exportsByCategory: data.exportsByCategory ?? { audio: 0, image: 0, video: 0 },
        exportRate: `${data.exportRatePercent ?? 0.0}%`,
        activeLast24h: data.activeLast24Hours ?? 0,
        trendVsPrev: data.totalVisitors > 0 ? "+100%" : "0%",
        previousWeek: data.previousWeek ?? null,
        storage: data.storage,
      });
    }
  } catch {
    // Backend offline or unreachable, fall back to Next.js in-memory store
  }

  const summary = await getSummaryKPIs(range);
  return NextResponse.json(summary);
}
