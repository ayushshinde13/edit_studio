import { NextRequest, NextResponse } from "next/server";
import { getEventsList } from "@/lib/supabase/server";
import { getBackendApiUrl } from "@/lib/api/backendUrl";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "csv";
  const category = searchParams.get("category") || undefined;
  const tool = searchParams.get("tool") || undefined;
  const action = searchParams.get("action") || undefined;
  const token = req.cookies.get("edito_admin_auth")?.value;
  const backendUrl = getBackendApiUrl();

  const backendQuery = new URLSearchParams({ format });
  if (category && category !== "all") backendQuery.set("category", category);
  if (tool && tool !== "all") backendQuery.set("tool", tool);
  if (action && action !== "all") backendQuery.set("action", action);

  try {
    const res = await fetch(`${backendUrl}/admin/logs/export?${backendQuery.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) {
      const text = await res.text();
      return new NextResponse(text, {
        headers: {
          "Content-Type":
            format === "json" ? "application/json" : "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="editshub_analytics_logs.${format === "json" ? "json" : "csv"}"`,
        },
      });
    }
  } catch {
    // Fallback to Next.js in-memory export
  }

  const { items } = await getEventsList({ page: 1, pageSize: 5000, category, tool, action });

  if (format === "json") {
    return new NextResponse(JSON.stringify(items, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="editshub_analytics_logs.json"',
      },
    });
  }

  const headers = [
    "Timestamp",
    "IP_Masked",
    "Country",
    "State",
    "StateCode",
    "City",
    "Category",
    "Tool",
    "Action",
    "Status",
    "Device",
    "OS",
    "Browser",
    "Backend",
  ];
  const rows = items.map((e) => [
    `"${e.ts}"`,
    `"${e.ip_masked}"`,
    `"${e.country_code}"`,
    `"${e.region || (typeof e.metadata?.region === "string" ? e.metadata.region : "")}"`,
    `"${e.state_code || (typeof e.metadata?.stateCode === "string" ? e.metadata.stateCode : "")}"`,
    `"${e.city}"`,
    `"${e.category}"`,
    `"${e.tool}"`,
    `"${e.action}"`,
    `"${e.ok ? "Success" : e.error_type || "Failed"}"`,
    `"${e.device_class}"`,
    `"${e.os}"`,
    `"${e.browser}"`,
    `"${e.backend_used || "webgpu"}"`,
  ]);

  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="editshub_analytics_logs.csv"',
    },
  });
}
