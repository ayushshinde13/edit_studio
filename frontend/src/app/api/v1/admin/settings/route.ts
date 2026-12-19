import { NextRequest, NextResponse } from "next/server";
import { getAdminSettings, updateAdminSettings } from "@/lib/supabase/server";
import { hashIP } from "@/lib/privacy/anonymize";

export async function GET(req: NextRequest) {
  const token = req.cookies.get("edito_admin_auth")?.value;
  const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";

  try {
    const res = await fetch(`${backendUrl}/admin/settings`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
    });
    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }
  } catch {
    // Fall back to Next.js in-memory config
  }

  const data = await getAdminSettings();
  return NextResponse.json(data);
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const token = req.cookies.get("edito_admin_auth")?.value;
    const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip") ||
      "127.0.0.1";

    let nextPayload = { ...body };
    if (body.rawIpToExclude && typeof body.rawIpToExclude === "string") {
      const hashed = hashIP(body.rawIpToExclude);
      const current = await getAdminSettings();
      const list = current.settings.excludedIpHashes || [];
      if (!list.includes(hashed)) {
        nextPayload.excludedIpHashes = [...list, hashed];
      }
      delete nextPayload.rawIpToExclude;
    }
    if (body.addCurrentIp) {
      const hashed = hashIP(ip);
      const current = await getAdminSettings();
      const list = current.settings.excludedIpHashes || [];
      if (!list.includes(hashed)) {
        nextPayload.excludedIpHashes = [...list, hashed];
      }
    }

    const updatedLocal = await updateAdminSettings(nextPayload);

    try {
      const res = await fetch(`${backendUrl}/admin/settings`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          "x-forwarded-for": ip,
        },
        body: JSON.stringify(nextPayload),
      });
      if (res.ok) {
        const backendData = await res.json();
        return NextResponse.json({ ok: true, ...backendData });
      }
    } catch {
      // Backend offline; Next.js fallback persisted
    }

    return NextResponse.json({ ok: true, ...updatedLocal });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}
