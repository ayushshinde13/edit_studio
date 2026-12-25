import { NextRequest, NextResponse } from "next/server";
import { getChartsData } from "@/lib/supabase/server";
import { getBackendApiUrl } from "@/lib/api/backendUrl";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const range = searchParams.get("range") || "7d";
  const token = req.cookies.get("edito_admin_auth")?.value;
  const backendUrl = getBackendApiUrl();

  try {
    const res = await fetch(`${backendUrl}/admin/charts?range=${encodeURIComponent(range)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // Backend offline or unreachable, fall back to Next.js in-memory store
  }

  const charts = await getChartsData(range);
  return NextResponse.json(charts);
}
