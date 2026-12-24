import { NextRequest, NextResponse } from "next/server";
import { cleanupOldEvents } from "@/lib/supabase/server";
import { getBackendApiUrl } from "@/lib/api/backendUrl";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const token = req.cookies.get("edito_admin_auth")?.value;
    const backendUrl = getBackendApiUrl();

    const retentionDays = body.retentionDays ?? body.days;
    const localResult = await cleanupOldEvents(retentionDays);

    try {
      const res = await fetch(`${backendUrl}/admin/cleanup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ days: retentionDays, retentionDays }),
      });
      if (res.ok) {
        const backendData = await res.json();
        return NextResponse.json({ ok: true, ...backendData });
      }
    } catch {
      // Backend offline; Next.js fallback cleanup returned
    }

    return NextResponse.json({ ok: true, ...localResult });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}
