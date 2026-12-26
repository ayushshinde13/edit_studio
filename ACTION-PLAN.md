# EditsHub (`https://www.editshub.in`) — SEO, AEO, AIO & GEO Action Plan

## Completed Actions (Codebase Ready to Deploy)

1. **[P0 - Critical] Fix Duplicate `<title>` Prefix & Admin Title Formatting** — ✅ Done
   - Files: `frontend/src/lib/seo/metadata.ts`, `frontend/src/app/admin/layout.tsx`
   - Verified in built HTML: `<title>EditsHub | ...</title>` (no double brand prefix).
2. **[P0 - Critical] Remove Restricted `FAQPage` & Deprecated `HowTo` Schemas** — ✅ Done
   - Files: `frontend/src/lib/seo/schema.ts`, `frontend/src/app/audio/[tool]/page.tsx`, `frontend/src/app/stems/page.tsx`
   - Kept user-facing FAQ cards while emitting only valid `WebSite`, `Organization`, `WebApplication`, `CollectionPage`, `ItemList`, and `BreadcrumbList` JSON-LD.
3. **[P0 - Critical] Configure `https://www.editshub.in` Canonical Root & Clean `sitemap.xml`** — ✅ Done
   - Files: `frontend/src/lib/seo/sitemap-data.ts`, `frontend/.env.example`, `frontend/src/app/audio/[tool]/page.tsx`, `backend/server.js`
   - Excluded 307-redirecting `/` from sitemap, added `/creative/video-to-audio` (36 canonical URLs total).
4. **[P1 - High] Complete AI/Search Crawler Rules in `robots.txt` & Update `llms.txt` / `llms-full.txt`** — ✅ Done
   - Files: `frontend/src/app/robots.ts`, `frontend/public/llms.txt`, `frontend/public/llms-full.txt`
   - Allowed `Googlebot`, `Bingbot`, `GPTBot`, `OAI-SearchBot`, `ChatGPT-User`, `ClaudeBot`, `Claude-Web`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`, `Bytespider`, `meta-externalagent`, `Amazonbot`, `CCBot`.
5. **[P1 - High] Add Security Headers Alongside COOP/COEP** — ✅ Done
   - Files: `frontend/next.config.ts`, `frontend/public/_headers`
   - Added `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`.
6. **[P2 - Medium] Add `CollectionPage` JSON-LD & AEO Quick Answers on Hubs** — ✅ Done
   - Files: `frontend/src/app/overview/page.tsx`, `frontend/src/components/OverviewShowcase.tsx`, `frontend/src/app/creative/page.tsx`, `frontend/src/app/video/page.tsx`, `frontend/src/app/audio/page.tsx`

---

## Pending Post-Deployment Actions (User / Ops)

1. **[P0 - Ops] Push Code & Update Environment Variables**
   - Push latest commits (`git push origin main`) so Vercel and Render deploy.
   - Set Vercel Environment Variable: `NEXT_PUBLIC_SITE_URL=https://www.editshub.in` (Production & Preview).
   - Set Render Environment Variable: `FRONTEND_URL=https://www.editshub.in`.
2. **[P1 - Search Console] Verify Domain & Submit Sitemap**
   - Verify `https://www.editshub.in` in Google Search Console and Bing Webmaster Tools.
   - Submit `https://www.editshub.in/sitemap.xml` and inspect `/overview`, `/stems`, `/creative/video-studio`, and `/audio/vocal-remover` with URL Inspection.
3. **[P2 - Field CWV Check] Measure Live LCP, INP, and CLS**
   - Once live on `https://www.editshub.in`, run PageSpeed Insights (Mobile + Desktop) to confirm real INP (not FID), LCP <= 2.5s, and CLS <= 0.1.
