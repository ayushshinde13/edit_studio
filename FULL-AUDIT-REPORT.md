# EditsHub (`https://www.editshub.in`) — Full SEO, AEO, AIO & GEO Audit Report

- **Target Domain:** `https://www.editshub.in`
- **Codebase Audited:** `d:/studio/edit_studio/frontend` & `d:/studio/edit_studio/backend`
- **Audit Framework:** `frontend/src/.agents/seo/SKILL.md` (LLM-first audit + deterministic verification against Next.js build output)

---

## Executive Summary & Category Assessment

| Category | Weight | Status | Notes |
|---|---:|---|---|
| Technical SEO | 25% | ✅ Pass | Canonical URLs (`https://www.editshub.in`), `sitemap.xml` (36 canonical URLs, no redirect URLs), `robots.txt`, HSTS & security headers, COOP/COEP intact. |
| Content Quality & E-E-A-T | 20% | ✅ Pass | Comprehensive step-by-step manuals (`/overview/audio-hub`, `/overview/creative-photo`, `/overview/video-studio`), `/privacy` zero-data guarantee, client-side architecture details. |
| On-Page SEO | 15% | ✅ Pass | Fixed double `"EditsHub \| EditsHub \| ..."` `<title>` bug in `constructMetadata()` and `admin/layout.tsx`; fixed skipped heading hierarchy (`h1 -> h2 -> h3`) on `/audio`, `/creative`, `/video`. |
| Schema / Structured Data | 15% | ✅ Pass | JSON-LD only (`WebSite` + `SearchAction`, `Organization`, `WebApplication`, `CollectionPage` + `ItemList`, `BreadcrumbList`). Removed restricted `FAQPage`, deprecated `HowTo`, and unverified `aggregateRating`. |
| Performance (CWV) | 10% | ℹ️ Partial | Static pre-rendering across 66 Next.js routes verified via `npm run build`; live CrUX/PageSpeed CWV (LCP, INP, CLS) requires live URL access post-deployment (see Environment Limitations). |
| Image Optimization | 10% | ✅ Pass | Checked all `<img>` tags across `.tsx` files: 0 missing `alt` attributes; dynamic OG/Twitter card images configured (`/opengraph-image`, `/twitter-image`, `/stems/opengraph-image`, `/audio/[tool]/opengraph-image`). |
| AI Search Readiness (AEO / AIO / GEO) | 5% | ✅ Pass | Updated `public/llms.txt` and `public/llms-full.txt` to `https://www.editshub.in`, allowed 12 AI/search crawlers in `robots.ts`, added scannable `<dl>` Quick Answers on `/overview`, `/creative`, `/video`. |

---

## Confirmed Findings & Implemented Fixes

### 1. Duplicate Brand Prefix in Rendered `<title>` Tags — **Fixed** (Severity: 🔴 Critical, Confidence: Confirmed)
- **Finding:** Next.js root layout (`src/app/layout.tsx`) defines `title.template: "EditsHub | %s"`, while `constructMetadata()` (`src/lib/seo/metadata.ts`) also prepended `"EditsHub | "`, producing `<title>EditsHub | EditsHub | ...</title>` in built `.next/server/app/*.html` pages (and `"EditsHub | EditsHub | Admin Console"` in `src/app/admin/layout.tsx`).
- **Evidence:** Direct inspection of built HTML files in `.next/server/app/` (`overview.html`, `stems.html`, `creative/video-studio.html`, `creative.html`, `video.html`, `audio.html`).
- **Impact:** Inflated title lengths and repeated brand tokens in SERPs.
- **Fix:** Updated `constructMetadata()` in `src/lib/seo/metadata.ts` (`{ absolute: cleanTitle }` when brand is already present, otherwise clean title for root template) and `{ absolute: "EditsHub | Admin Console" }` in `src/app/admin/layout.tsx`. Rebuilt and verified single-prefix `<title>` output across all inspected HTML files.

### 2. Commercial `FAQPage` & Deprecated `HowTo` Schema Usage — **Fixed** (Severity: 🔴 Critical, Confidence: Confirmed)
- **Finding:** `src/lib/seo/schema.ts` exported `generateFAQSchema` (`FAQPage`) and `generateHowToSchema` (`HowTo`), and `src/app/audio/[tool]/page.tsx` + `src/app/stems/page.tsx` emitted `@type: "FAQPage"` JSON-LD. Additionally, `generateSoftwareApplicationSchema()` included static `aggregateRating` without on-page user reviews.
- **Evidence:** `Select-String` scan and file inspection of `schema.ts`, `audio/[tool]/page.tsx`, `stems/page.tsx`.
- **Impact:** Violates `SKILL.md` Critical Rules #2 (FAQPage restricted to gov/healthcare since Aug 2023) and #3 (HowTo deprecated Sep 2023), and risks structured data penalties for unverified ratings.
- **Fix:** Removed `generateFAQSchema`, `generateHowToSchema`, and unverified `aggregateRating`; replaced with `isAccessibleForFree: true`, `mainEntityOfPage`, `publisher`, and added `generateCollectionSchema()` (`CollectionPage` + `ItemList`) on `/overview`, `/audio`, `/creative`, `/video`.

### 3. Domain, Sitemap & Redirect URL Hygiene — **Fixed** (Severity: ⚠️ Warning, Confidence: Confirmed)
- **Finding:** `sitemap-data.ts` defaulted to `https://editshub.studio`, included the redirecting `/` route (`src/app/(app)/page.tsx` redirects to `/overview`), and omitted `/creative/video-to-audio`. `audio/[tool]/page.tsx` also imported `Link` from `"next/navigation"` instead of `"next/link"` and linked Home to `/`.
- **Evidence:** `Select-String` and `tsc --noEmit` output; built `sitemap.xml.body` inspection.
- **Fix:** Set `SITE_URL` fallback to `https://www.editshub.in` (ignoring any accidental `onrender.com` backend value), removed redirecting `/` from `sitemap-data.ts`, added `/creative/video-to-audio` (36 canonical `<loc>` entries), fixed `next/link` import, and pointed breadcrumbs to `/overview`.

### 4. AI Crawler Coverage, `llms.txt` & Security Headers — **Fixed** (Severity: ⚠️ Warning, Confidence: Confirmed)
- **Finding:** `robots.ts` lacked `Bytespider` (explicitly required by `SKILL.md` Rule #8) and newer AI search agents (`OAI-SearchBot`, `ChatGPT-User`, `Amazonbot`, `meta-externalagent`). `next.config.ts` and `public/_headers` only exposed COOP/COEP headers without HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, or `Permissions-Policy`. `public/llms.txt` and `public/llms-full.txt` used older domain references.
- **Fix:** Added all 12 AI/search crawler rules + `Googlebot`/`Bingbot`/`*` + `host` in `src/app/robots.ts`; added full security headers in `next.config.ts` & `public/_headers`; rewrote `public/llms.txt` and `public/llms-full.txt` for `https://www.editshub.in` with scannable AEO Q&As.

### 5. Hub Heading Hierarchy & AEO Direct Answer Blocks — **Fixed** (Severity: ⚠️ Warning, Confidence: Confirmed)
- **Finding:** `/creative`, `/video`, and `/audio` skipped `<h2>` between `<h1>` and card `<h3>` headings, and `/overview`, `/creative`, `/video` lacked explicit Q&A `<dl>` definition blocks for Answer Engines.
- **Fix:** Changed tool card titles to `<h2>` on `/creative`, `/video`, `/audio` and added `<dl>` Quick Answers sections on `/overview` (`OverviewShowcase.tsx`), `/creative`, and `/video`.

---

## Verification Evidence (Post-Final Edit)
- `npm run build` (`d:/studio/edit_studio/frontend`): **Passed** (exit code `0`, 66/66 routes generated, `/robots.txt` and `/sitemap.xml` built).
- Built HTML check (`.next/server/app/*.html`): Verified single `<title>`, `rel="canonical"` pointing to `https://www.editshub.in/...`, and JSON-LD `@type` arrays without `FAQPage` or `HowTo`.
- Multi-line `<img ...>` `alt=` audit across `frontend/src/**/*.tsx`: **0** missing `alt` attributes.
- Forbidden SEO patterns (`FAQPage`, `generateHowToSchema`, `"HowTo"`, `\bFID\b`): **0** occurrences in `frontend/src` and `frontend/public`.

---

## Environment Limitations
- The bundled Python scripts referenced in `SKILL.md` (`resources/`, `scripts/pagespeed.py`, `scripts/generate_report.py`, etc.) are not present in `frontend/src/.agents/seo/` (only `SKILL.md` exists).
- Live external checks (`PageSpeed Insights` API for real-user LCP/INP/CLS on `https://www.editshub.in`, live DNS/HTTPS response header probes, and Playwright screenshots) were not executed against the live domain in the sandboxed environment; therefore Core Web Vitals field metrics remain `Unknown / Post-Deploy Verification Pending`.
