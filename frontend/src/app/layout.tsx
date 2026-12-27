import type { Metadata } from "next";
import "./globals.css";
import { SITE_URL } from "@/lib/seo/sitemap-data";
import { generateWebSiteSchema, generateOrganizationSchema } from "@/lib/seo/schema";
import { ThemeProvider } from "@/design-system/themes/theme-provider";
import { ResponsiveShell } from "@/design-system/layouts/responsive-shell";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "EditsHub — Free In-Browser Music & Creative Studio",
    template: "EditsHub | %s",
  },
  description:
    "100% client-side, zero-upload media suite. Stem separator, precision waveform cutter, watermark inpainting, photo canvas, and bulk image resizer.",
  keywords: [
    "browser media editor",
    "stem separator free",
    "online audio cutter",
    "watermark remover",
    "bulk image resizer",
    "client-side video editor",
  ],
  authors: [{ name: "EditsHub Team" }],
  creator: "EditsHub",
  publisher: "EditsHub",
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: SITE_URL,
  },
  openGraph: {
    title: "EditsHub - Browser-Based Audio, Image & Video Studio",
    description: "100% private in-browser stem separation, audio toolbox, and photo editor. Zero server uploads.",
    url: SITE_URL,
    siteName: "EditsHub",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "EditsHub - Browser-Based Audio, Image & Video Studio",
    description: "100% private in-browser media editing suite. No uploads.",
    creator: "@editshub",
  },
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icon.png?v=4", type: "image/png", sizes: "32x32" },
      { url: "/icon-16.png?v=4", type: "image/png", sizes: "16x16" },
      { url: "/favicon.ico?v=4", sizes: "any" },
      { url: "/icons/icon-192.png?v=4", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=4", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-icon.png?v=4", sizes: "180x180", type: "image/png" },
      { url: "/icons/icon-192.png?v=4", sizes: "192x192", type: "image/png" },
    ],
    shortcut: ["/icon.png?v=4"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const websiteSchema = generateWebSiteSchema();
  const organizationSchema = generateOrganizationSchema();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Anton&family=Bangers&family=Fredoka:wght@600;700&family=JetBrains+Mono:wght@500;700&family=Oswald:wght@600;700&family=Playfair+Display:wght@600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Space+Grotesk:wght@600;700&display=swap"
        />
        <link rel="icon" type="image/png" sizes="32x32" href="/icon.png?v=4" />
        <link rel="icon" type="image/png" sizes="16x16" href="/icon-16.png?v=4" />
        <link rel="shortcut icon" href="/icon.png?v=4" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-icon.png?v=4" sizes="180x180" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
      </head>
      <body className="min-h-screen bg-[var(--bg-page)] dark:bg-transparent text-[var(--text-primary)] dark:text-[var(--text-primary)] selection:bg-[var(--accent)] dark:selection:bg-[var(--accent-btn)] selection:text-white">
        <ThemeProvider>
          <ResponsiveShell>{children}</ResponsiveShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
