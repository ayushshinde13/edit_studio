import { NextRequest, NextResponse } from "next/server";
import { maskIP, hashIP } from "@/lib/privacy/anonymize";
import { resolveStateInfo } from "@/lib/privacy/stateLookup";
import { getAdminSettings, recordEvents, type StoredEvent } from "@/lib/supabase/server";
import { getBackendApiUrl } from "@/lib/api/backendUrl";

interface GeoCacheEntry {
  country: string;
  city: string;
  region: string;
  expiresAt: number;
}

const geoCache = new Map<string, GeoCacheEntry>();

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, "").trim();
  return (
    !clean ||
    clean === "::1" ||
    clean === "127.0.0.1" ||
    clean === "localhost" ||
    clean.startsWith("10.") ||
    clean.startsWith("192.168.") ||
    clean.startsWith("fc") ||
    clean.startsWith("fd") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(clean)
  );
}

function guessFromTimezone(tz?: string): { country: string; city: string } | null {
  if (!tz) return null;
  if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta") return { country: "IN", city: "India" };
  if (tz.startsWith("America/")) {
    const cityPart = tz.split("/").pop()?.replace(/_/g, " ") || "Unknown";
    return { country: "US", city: cityPart };
  }
  if (tz === "Europe/London") return { country: "GB", city: "London" };
  if (tz === "Europe/Berlin") return { country: "DE", city: "Berlin" };
  if (tz === "Asia/Tokyo") return { country: "JP", city: "Tokyo" };
  if (tz === "Asia/Dubai") return { country: "AE", city: "Dubai" };
  if (tz === "Asia/Singapore") return { country: "SG", city: "Singapore" };
  if (tz.startsWith("Australia/")) {
    return { country: "AU", city: tz.split("/").pop()?.replace(/_/g, " ") || "Unknown" };
  }
  return null;
}

function safeDecodeHeader(val: string | null): string {
  if (!val) return "";
  try {
    return decodeURIComponent(val).trim();
  } catch {
    return val.trim();
  }
}

async function resolveGeoInfo(
  ip: string,
  headerCountry: string,
  headerCity: string,
  headerRegion: string,
  clientTimezone?: string
): Promise<{ country: string; city: string; region: string; stateCode: string }> {
  if (
    headerCountry &&
    headerCountry !== "UNKNOWN" &&
    headerCity &&
    headerCity !== "Unknown" &&
    headerRegion
  ) {
    const state = resolveStateInfo(headerCountry, headerRegion);
    return {
      country: headerCountry,
      city: headerCity,
      region: state.stateName,
      stateCode: state.stateCode,
    };
  }

  const normalizedIp = ip.replace(/^::ffff:/, "").trim();
  const isLocal = isPrivateOrLocalIp(normalizedIp);
  const cacheKey = isLocal ? "__local_isp__" : normalizedIp;
  const cached = geoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    const finalCountry =
      headerCountry && headerCountry !== "UNKNOWN" ? headerCountry : cached.country;
    const state = resolveStateInfo(finalCountry, headerRegion || cached.region);
    return {
      country: finalCountry,
      city: headerCity && headerCity !== "Unknown" ? headerCity : cached.city,
      region: state.stateName,
      stateCode: state.stateCode,
    };
  }

  try {
    const endpoint = isLocal
      ? "https://ipwho.is/"
      : `https://ipwho.is/${encodeURIComponent(normalizedIp)}`;
    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(1800),
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success && (data.country_code || data.city)) {
        const finalCountry = data.country_code || headerCountry || "UNKNOWN";
        const rawState =
          headerRegion || data.region || data.region_code || "";
        const state = resolveStateInfo(finalCountry, rawState);
        const resolved = {
          country: finalCountry,
          city: (headerCity && headerCity !== "Unknown" ? headerCity : data.city) || "Unknown",
          region: state.stateName,
        };
        geoCache.set(cacheKey, {
          ...resolved,
          expiresAt: Date.now() + (isLocal ? 60 * 60 * 1000 : 12 * 60 * 60 * 1000),
        });
        return {
          ...resolved,
          stateCode: state.stateCode,
        };
      }
    }
  } catch {
    // Fall through to header / timezone heuristic when offline
  }

  const tzGuess = guessFromTimezone(clientTimezone);
  const fallbackCountry =
    (headerCountry && headerCountry !== "UNKNOWN" ? headerCountry : tzGuess?.country) || "UNKNOWN";
  const fallbackState = resolveStateInfo(fallbackCountry, headerRegion);
  return {
    country: fallbackCountry,
    city: (headerCity && headerCity !== "Unknown" ? headerCity : tzGuess?.city) || "Unknown",
    region: fallbackState.stateName,
    stateCode: fallbackState.stateCode,
  };
}

export async function POST(req: NextRequest) {
  try {
    const adminCookie = req.cookies.get("edito_admin_auth")?.value;
    if (adminCookie) {
      const cfg = await getAdminSettings();
      if (cfg.settings.excludeAdminSession) {
        return NextResponse.json({ ok: true, count: 0, excluded: "admin_session" });
      }
    }

    const body = await req.json();
    const rawEvents = Array.isArray(body?.events) ? body.events : [];

    if (rawEvents.length === 0) {
      return NextResponse.json({ ok: true, count: 0 });
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip") ||
      "127.0.0.1";
    const headerCountry =
      req.headers.get("cf-ipcountry") ||
      req.headers.get("x-vercel-ip-country") ||
      req.headers.get("x-country-code") ||
      "";
    const headerCity =
      safeDecodeHeader(req.headers.get("cf-ipcity")) ||
      safeDecodeHeader(req.headers.get("x-vercel-ip-city")) ||
      "";
    const headerRegion =
      safeDecodeHeader(req.headers.get("cf-region")) ||
      safeDecodeHeader(req.headers.get("cf-region-code")) ||
      safeDecodeHeader(req.headers.get("x-vercel-ip-country-region")) ||
      "";
    const firstTimezone = rawEvents.find(
      (e: { metadata?: { timezone?: string } }) => e?.metadata?.timezone
    )?.metadata?.timezone;
    const geo = await resolveGeoInfo(ip, headerCountry, headerCity, headerRegion, firstTimezone);

    const ua = req.headers.get("user-agent") || "";
    if (
      /HeadlessChrome|Vercel|bot|crawler|spider|Lighthouse|Playwright|Puppeteer|curl\/|wget|WhatsApp|facebookexternalhit|Twitterbot|Slackbot/i.test(
        ua
      )
    ) {
      return NextResponse.json({ ok: true, count: 0, excluded: "bot" });
    }

    const ip_masked = maskIP(ip);
    const ip_hash = hashIP(ip);

    let os = "Desktop OS";
    if (/windows/i.test(ua)) os = "Windows";
    else if (/macintosh|mac os x/i.test(ua)) os = "macOS";
    else if (/android/i.test(ua)) os = "Android";
    else if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
    else if (/linux/i.test(ua)) os = "Linux";

    let browser = "Other";
    if (/chrome|crios/i.test(ua) && !/edg/i.test(ua)) browser = "Chrome";
    else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser = "Safari";
    else if (/firefox|fxios/i.test(ua)) browser = "Firefox";
    else if (/edg/i.test(ua)) browser = "Edge";

    interface IncomingEventPayload {
      session_hash?: string;
      category?: string;
      tool?: string;
      action?: string;
      ok?: boolean;
      error_type?: string;
      backend_used?: string;
      metadata?: Record<string, unknown>;
    }
    const mappedEvents: StoredEvent[] = (rawEvents as IncomingEventPayload[]).map(
      (e, index: number) => ({
      id: `evt-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 6)}`,
      ts: new Date().toISOString(),
      session_hash: e.session_hash || "anon_sess",
      ip_hash,
      ip_masked,
      country_code: geo.country,
      region: geo.region,
      state_code: geo.stateCode,
      city: geo.city,
      category: e.category || "general",
      tool: e.tool || "Studio",
      action: e.action || "page_view",
      ok: e.ok !== undefined ? Boolean(e.ok) : true,
      error_type: e.error_type,
      device_class: /mobile|iphone|android/i.test(ua)
        ? "mobile"
        : /ipad|tablet/i.test(ua)
          ? "tablet"
          : "desktop",
      os,
      browser,
      webgpu_supported: Boolean(e.metadata?.webgpu_supported),
      backend_used: e.backend_used || (e.metadata?.webgpu_supported ? "webgpu" : "wasm"),
      metadata: {
        ...(e.metadata || {}),
        ...(geo.region ? { region: geo.region } : {}),
        ...(geo.stateCode ? { stateCode: geo.stateCode } : {}),
      },
    }));

    await recordEvents(mappedEvents);

    const backendUrl = getBackendApiUrl();
    try {
      await fetch(`${backendUrl}/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-forwarded-for": ip,
        },
        body: JSON.stringify({ events: mappedEvents }),
        signal: AbortSignal.timeout(4000),
      });
    } catch {
      // Backend offline; Next.js in-memory fallback already recorded it
    }

    return NextResponse.json({ ok: true, count: mappedEvents.length });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Invalid event payload";
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message } },
      { status: 400 }
    );
  }
}
