import { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo/sitemap-data";

/**
 * Next.js Robots.txt generation
 * Optimized for Search Engines (Google, Bing) and AI / AEO / AIO / GEO Crawlers.
 */
export default function robots(): MetadataRoute.Robots {
  const publicPaths = [
    "/",
    "/overview",
    "/overview/",
    "/stems",
    "/audio/",
    "/video",
    "/creative/",
    "/studio",
    "/settings",
    "/privacy",
    "/llms.txt",
    "/llms-full.txt",
    "/sitemap.xml",
  ];
  const aiPublicPaths = [
    "/",
    "/overview",
    "/overview/",
    "/stems",
    "/audio/",
    "/video",
    "/creative/",
    "/privacy",
    "/llms.txt",
    "/llms-full.txt",
  ];
  const disallowedPaths = ["/admin/", "/api/"];

  return {
    rules: [
      {
        userAgent: "*",
        allow: publicPaths,
        disallow: disallowedPaths,
      },
      {
        userAgent: "Googlebot",
        allow: publicPaths,
        disallow: disallowedPaths,
      },
      {
        userAgent: "Bingbot",
        allow: publicPaths,
        disallow: disallowedPaths,
      },
      // OpenAI Search & ChatGPT crawlers
      {
        userAgent: "GPTBot",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      {
        userAgent: "OAI-SearchBot",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      {
        userAgent: "ChatGPT-User",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      // Anthropic Claude crawlers
      {
        userAgent: "ClaudeBot",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      {
        userAgent: "Claude-Web",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      // Perplexity AI crawler
      {
        userAgent: "PerplexityBot",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      // Google Gemini & Vertex AI crawler
      {
        userAgent: "Google-Extended",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      // Apple Intelligence crawler
      {
        userAgent: "Applebot-Extended",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      // ByteDance AI crawler
      {
        userAgent: "Bytespider",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      // Meta AI & Amazon crawlers
      {
        userAgent: "meta-externalagent",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      {
        userAgent: "Amazonbot",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
      // Common Crawl
      {
        userAgent: "CCBot",
        allow: aiPublicPaths,
        disallow: disallowedPaths,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
