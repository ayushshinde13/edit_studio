/**
 * Resolves the Express backend `/api/v1` base URL across local development and Vercel deployments.
 * Normalizes trailing slashes, ensures `/api/v1` suffix when omitted, and defaults to the deployed
 * Render backend in production when env vars are unset or scoped only to another environment.
 */
export function getBackendApiUrl(): string {
  const raw =
    process.env.API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    (process.env.VERCEL || process.env.NODE_ENV === "production"
      ? "https://edit-studio-lf0r.onrender.com/api/v1"
      : "http://localhost:5000/api/v1");

  const stripped = raw.replace(/\/+$/, "");
  if (stripped.endsWith("/api/v1")) return stripped;
  return `${stripped}/api/v1`;
}
