import { SITE_URL } from "./sitemap-data";

/**
 * Organization Schema for E-E-A-T and Knowledge Graph
 */
export function generateOrganizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "EditsHub",
    url: SITE_URL,
    logo: `${SITE_URL}/icon.png`,
    foundingDate: "2026",
    description:
      "Free client-side music, audio, photo, and video creative studio. Private stem separation, audio toolbox, canvas photo tools, and WebGL video editor powered by WebAssembly and WebGPU.",
    knowsAbout: [
      "Audio Stem Separation",
      "In-Browser Audio Editing",
      "Photo Editing and Background Removal",
      "Watermark Removal",
      "Browser Video Editing",
      "WebAssembly and WebGPU Media Processing",
    ],
    sameAs: [
      "https://github.com/ayushshinde13/edit_studio",
      "https://twitter.com/editshub",
    ],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      url: `${SITE_URL}/settings`,
    },
  };
}

/**
 * WebSite Schema with SearchAction for site search box rich result
 */
export function generateWebSiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "EditsHub",
    url: SITE_URL,
    description: "Free in-browser creative studio for audio, images, and videos.",
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE_URL}/overview?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

/**
 * WebApplication / SoftwareApplication Schema for rich software results in Google Search & LLM engines
 */
export function generateSoftwareApplicationSchema(tool: {
  name: string;
  description: string;
  route: string;
  applicationCategory?: string;
  steps?: string[];
}) {
  const canonicalUrl = `${SITE_URL}${tool.route.startsWith("/") ? tool.route : `/${tool.route}`}`;
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: `${tool.name} - EditsHub`,
    url: canonicalUrl,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
    description: tool.description,
    applicationCategory: tool.applicationCategory || "MultimediaApplication",
    operatingSystem: "Any (Modern Web Browser)",
    browserRequirements: "Requires WebAssembly & WebAudio support (Chrome, Safari, Firefox, Edge, Opera)",
    isAccessibleForFree: true,
    publisher: {
      "@type": "Organization",
      name: "EditsHub",
      url: SITE_URL,
    },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
    },
    featureList: tool.steps || [
      "100% Client-Side In-Browser Processing",
      "Zero Server Uploads (Full Privacy)",
      "High-Fidelity Audio, Photo & Video Export",
    ],
  };
}

/**
 * CollectionPage + ItemList Schema for Hub & Overview Pages (SEO, AIO & GEO)
 */
export function generateCollectionSchema({
  name,
  description,
  path,
  items,
}: {
  name: string;
  description: string;
  path: string;
  items: { name: string; path: string; description?: string }[];
}) {
  const pageUrl = `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url: pageUrl,
    isPartOf: {
      "@type": "WebSite",
      name: "EditsHub",
      url: SITE_URL,
    },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((item, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: item.name,
        description: item.description,
        url: `${SITE_URL}${item.path.startsWith("/") ? item.path : `/${item.path}`}`,
      })),
    },
  };
}

/**
 * BreadcrumbList Schema for Google rich breadcrumbs & navigation in SERPs
 */
export function generateBreadcrumbSchema(
  items: { name: string; path: string }[]
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${SITE_URL}${item.path.startsWith("/") ? item.path : `/${item.path}`}`,
    })),
  };
}
