import { NextResponse } from "next/server";
import { getBackendApiUrl } from "@/lib/api/backendUrl";

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: { code: "BAD_REQUEST", message: "Email and password are required." } },
        { status: 400 }
      );
    }

    // Call backend API (Render in production, localhost in local dev)
    const backendUrl = getBackendApiUrl();
    try {
      const backendRes = await fetch(`${backendUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(25000),
      });

      if (backendRes.ok) {
        const data = await backendRes.json();
        const response = NextResponse.json(data);
        if (data.token) {
          response.cookies.set("edito_admin_auth", data.token, {
            path: "/",
            maxAge: 86400,
            sameSite: "strict",
            httpOnly: false,
          });
        }
        return response;
      }

      const errBody = await backendRes.json().catch(() => ({}));
      return NextResponse.json(
        errBody.error ? errBody : { error: { code: "UNAUTHORIZED", message: "Invalid email or password." } },
        { status: backendRes.status }
      );
    } catch {
      return NextResponse.json(
        {
          error: {
            code: "BACKEND_OFFLINE",
            message: "Authentication backend is unreachable or starting up. Please retry in a few seconds.",
          },
        },
        { status: 503 }
      );
    }
  } catch (err: any) {
    return NextResponse.json(
      { error: { code: "SERVER_ERROR", message: err.message || "Authentication failed." } },
      { status: 500 }
    );
  }
}

