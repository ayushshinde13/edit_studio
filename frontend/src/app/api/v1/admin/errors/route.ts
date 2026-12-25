import { NextRequest, NextResponse } from "next/server";
import { getErrorLogs } from "@/lib/supabase/server";
import { getBackendApiUrl } from "@/lib/api/backendUrl";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const token = req.cookies.get("edito_admin_auth")?.value;
  const backendUrl = getBackendApiUrl();

  try {
    const res = await fetch(`${backendUrl}/admin/errors`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // Backend offline or unreachable, fall back to Next.js in-memory store
  }

  const errors = await getErrorLogs();
  return NextResponse.json(errors);
}
