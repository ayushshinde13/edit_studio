import Link from "next/link";
import {
  ShieldCheck,
  Lock,
  HardDrive,
  EyeOff,
  ServerOff,
  ArrowLeft,
  ChevronRight,
  HelpCircle,
} from "lucide-react";
import { Card } from "@/design-system/primitives/card";
import { SITE_URL } from "@/lib/seo/sitemap-data";
import { generateBreadcrumbSchema } from "@/lib/seo/schema";

const PRIVACY_FAQS = [
  {
    q: "Does EditsHub ever upload my audio, video, or photo files to a server?",
    a: "No. Every audio stem separator, cutter, converter, video watermark remover, resizer, and photo editor runs 100% locally inside your browser using WebAssembly, WebAudio API, WebCodecs, and WebGPU. Your media files never leave your device.",
  },
  {
    q: "Where are my saved Local Projects stored?",
    a: "Projects created or auto-saved inside the studio are stored strictly in your browser's local IndexedDB storage on your own device. You can export, inspect, or delete any saved project at any time from Local Projects or Settings.",
  },
  {
    q: "Can I disable anonymous usage telemetry?",
    a: "Yes. EditsHub only tracks anonymous feature-level metrics (without filenames, media bytes, or personal identifiers), and you can disable telemetry completely inside App Settings or via your browser's Do Not Track setting.",
  },
  {
    q: "Does EditsHub require an account, login, or tracking cookies?",
    a: "No account, email, password, or advertising cookie is required to use any of the 20+ tools on EditsHub.",
  },
];

export default function PrivacyPolicyPage() {
  const lastUpdated = "January 2027";
  const pageUrl = `${SITE_URL}/privacy`;

  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Privacy Policy", path: "/privacy" },
  ]);

  const webPageSchema = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "EditsHub Privacy Policy — 100% Client-Side & Zero Data Retention",
    url: pageUrl,
    description:
      "Learn how EditsHub processes audio, video, and images 100% locally in your browser with zero server uploads, zero file retention, and GDPR/CCPA privacy compliance.",
    inLanguage: "en",
    isPartOf: {
      "@type": "WebSite",
      name: "EditsHub",
      url: SITE_URL,
    },
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: PRIVACY_FAQS.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };

  const pillars = [
    {
      icon: ServerOff,
      title: "100% In-Browser Execution (Zero Uploads)",
      desc: "All audio stem separation, video-to-audio extraction, waveform trimming, video delogo/resizing, and photo canvas editing execute 100% locally on your machine using WebAssembly (WASM), WebAudio API, WebCodecs, and WebGPU.",
    },
    {
      icon: Lock,
      title: "Zero File & Media Retention Guarantee",
      desc: "We never store, read, or retain your audio tracks, video clips, photos, or exported media on any remote server. Closing your browser tab immediately releases temporary processing memory.",
    },
    {
      icon: EyeOff,
      title: "No Advertising Cookies or Ad Pixels",
      desc: "EditsHub does not sell user information and does not embed third-party ad networks, cross-site fingerprinting trackers, or marketing pixels.",
    },
    {
      icon: HardDrive,
      title: "Local IndexedDB Workspace Control",
      desc: "Your Local Projects workspace is stored strictly in your own browser's IndexedDB database. You remain in full control and can clear individual projects or reset local storage in one click.",
    },
  ];

  return (
    <article id="top" className="w-full max-w-4xl mx-auto px-4 py-8 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      {/* Breadcrumb + Back link */}
      <nav aria-label="Breadcrumb" className="flex items-center justify-between gap-2 text-xs text-[#6b7280] dark:text-[var(--text-muted)]">
        <div className="flex items-center gap-1.5">
          <Link href="/" className="hover:text-[#fb6b6a] transition-colors">
            Home
          </Link>
          <ChevronRight className="h-3 w-3" />
          <span className="text-[#111827] dark:text-[var(--text-primary)] font-medium">
            Privacy Policy
          </span>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 hover:text-[#fb6b6a] dark:hover:text-[var(--accent-hover)] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Studio</span>
        </Link>
      </nav>

      {/* Header */}
      <header className="space-y-3 pb-6 border-b border-[#e5e7eb] dark:border-[var(--border)]">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#10b981]/10 border border-[#10b981]/30 text-[#10b981] text-xs font-mono">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>100% Client-Side • Zero Data Retention</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827] dark:text-white">
          EditsHub Privacy Policy &amp; Security Architecture
        </h1>

        <p className="text-sm text-[#4b5563] dark:text-[var(--text-muted)] leading-relaxed max-w-3xl">
          At EditsHub, privacy is built directly into the engineering architecture. Every audio tool,
          AI stem separator, image editor, and video editor executes inside your own browser sandbox
          with zero remote media uploads.
        </p>

        <div className="text-[11px] font-mono text-[#6b7280] dark:text-[#71717a]">
          Last Updated: {lastUpdated} • Version 1.3.0
        </div>
      </header>

      {/* Primary Zero-Upload Commitment Card */}
      <Card className="p-6 border-[#fb6b6a]/30 bg-[#fb6b6a]/5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="h-8 w-8 rounded-[4px] bg-[#fb6b6a] text-white flex items-center justify-center shrink-0 mt-0.5">
            <Lock className="h-4 w-4" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-[#111827] dark:text-white">
              Zero Server Upload Guarantee (100% Private Local Processing)
            </h2>
            <p className="text-xs text-[#374151] dark:text-[var(--text-primary)] leading-relaxed">
              We do not upload, store, harvest, or inspect any user media files. Your songs, voice recordings,
              video clips, and photos stay strictly in your computer or mobile browser memory (RAM) from upload
              through final export.
            </p>
            <p className="text-xs text-[#374151] dark:text-[var(--text-primary)] leading-relaxed font-mono">
              EditsHub 100% secure hai — aapki audio, video, ya photo files kabhi kisi remote server par upload ya save nahi hoti hain.
            </p>
          </div>
        </div>
      </Card>

      {/* 4 Core Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {pillars.map((p) => {
          const Icon = p.icon;
          return (
            <Card key={p.title} className="p-5 glass-card space-y-2.5">
              <div className="h-7 w-7 rounded-[4px] bg-[#fb6b6a]/10 text-[#fb6b6a] flex items-center justify-center">
                <Icon className="h-4 w-4" />
              </div>
              <h2 className="text-sm font-semibold text-[#111827] dark:text-white">
                {p.title}
              </h2>
              <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] leading-relaxed">
                {p.desc}
              </p>
            </Card>
          );
        })}
      </div>

      {/* Detailed Technical & Compliance Sections */}
      <div className="space-y-6 pt-4 border-t border-[#e5e7eb] dark:border-[var(--border)] text-xs text-[#4b5563] dark:text-[var(--text-muted)] leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#111827] dark:text-white">
            1. How Media Processing Works (Client-Side DSP, WebCodecs &amp; WebGPU)
          </h2>
          <p>
            Unlike traditional cloud SaaS editors that upload your audio stems, portraits, or videos to remote servers,
            EditsHub uses modern browser APIs including WebAssembly (FFmpeg WASM), WebGPU, WebCodecs (hardware H.264/AAC),
            and Web Audio API. Tools across our{" "}
            <Link href="/audio" className="text-[#fb6b6a] underline underline-offset-2">
              Audio Hub
            </Link>
            ,{" "}
            <Link href="/creative" className="text-[#fb6b6a] underline underline-offset-2">
              Photo Studio
            </Link>
            , and{" "}
            <Link href="/video" className="text-[#fb6b6a] underline underline-offset-2">
              Video Studio
            </Link>{" "}
            run locally inside your browser’s isolated security sandbox.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#111827] dark:text-white">
            2. What We Never Collect vs. Anonymous Telemetry
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="p-3 rounded-[4px] border border-red-800/30 bg-red-950/10 space-y-1">
              <span className="font-semibold text-red-500 dark:text-red-400 block">
                ✕ What We NEVER Collect:
              </span>
              <ul className="list-disc list-inside space-y-0.5 text-[11px] text-red-600 dark:text-red-300">
                <li>Your audio, video, or photo files</li>
                <li>File names, ID3 tags, or media contents</li>
                <li>Names, personal emails, or passwords</li>
                <li>Payment details or credit card info</li>
                <li>Precise GPS or personal identity</li>
              </ul>
            </div>

            <div className="p-3 rounded-[4px] border border-[#10b981]/30 bg-[#10b981]/10 space-y-1">
              <span className="font-semibold text-[#10b981] block">
                ✓ Anonymous Telemetry Only (Opt-Out Available):
              </span>
              <ul className="list-disc list-inside space-y-0.5 text-[11px] text-emerald-700 dark:text-[#10b981]">
                <li>One-way salted hash for abuse rate limiting</li>
                <li>Aggregate region &amp; country metrics</li>
                <li>Tool usage counts (e.g. Stem Separator)</li>
                <li>WebGPU vs WASM engine compatibility rate</li>
                <li>Device viewport class (Desktop vs Mobile)</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#111827] dark:text-white">
            3. Local Projects &amp; Browser Storage (IndexedDB)
          </h2>
          <p>
            When you edit media inside any studio, your active project can be cached locally in your browser’s{" "}
            <Link href="/studio" className="text-[#fb6b6a] underline underline-offset-2">
              Local Projects
            </Link>{" "}
            workspace using IndexedDB so switching between tabs or tools does not lose your work. This data never leaves
            your device and can be deleted individually or completely cleared in{" "}
            <Link href="/settings" className="text-[#fb6b6a] underline underline-offset-2">
              App Settings
            </Link>
            .
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#111827] dark:text-white">
            4. Privacy Opt-Out, GDPR &amp; User Control
          </h2>
          <p>
            Because EditsHub stores no user media on remote servers, you retain 100% ownership of every input and export.
            You may opt out of anonymous feature telemetry anytime inside{" "}
            <Link href="/settings" className="text-[#fb6b6a] underline underline-offset-2">
              App Settings
            </Link>{" "}
            or by enabling &quot;Do Not Track&quot; in your browser settings.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#111827] dark:text-white">
            5. Contact
          </h2>
          <p>
            For questions regarding our client-side security model or privacy architecture, contact us via the in-app
            feedback option or at{" "}
            <span className="font-mono text-[#111827] dark:text-white">privacy@editshub.in</span>.
          </p>
        </section>
      </div>

      {/* FAQ Section for Users & Search Engines */}
      <Card className="p-6 glass-card space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-[#fb6b6a]" />
          <h2 className="text-base font-semibold text-[#111827] dark:text-white">
            Privacy &amp; Security FAQs
          </h2>
        </div>
        <div className="space-y-3">
          {PRIVACY_FAQS.map((faq) => (
            <div
              key={faq.q}
              className="border-b border-[#e5e7eb] dark:border-[var(--border)] last:border-0 pb-3 last:pb-0"
            >
              <h3 className="text-xs font-semibold text-[#111827] dark:text-[var(--text-primary)] mb-1">
                {faq.q}
              </h3>
              <p className="text-xs text-[#6b7280] dark:text-[var(--text-muted)] leading-relaxed">
                {faq.a}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <div className="pt-4 border-t border-[#e5e7eb] dark:border-[var(--border)] flex items-center justify-between">
        <Link href="/" className="text-xs text-[#fb6b6a] hover:underline font-medium">
          ← Return to EditsHub
        </Link>
        <a
          href="#top"
          className="inline-flex items-center justify-center h-7 px-3 rounded-[4px] border glass-subtle text-xs text-[#111827] dark:text-[var(--text-primary)] hover:border-[#fb6b6a]"
        >
          Top ↑
        </a>
      </div>
    </article>
  );
}
