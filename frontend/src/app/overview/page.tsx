import type { Metadata } from "next";
import { constructMetadata } from "@/lib/seo/metadata";
import { OverviewShowcase } from "@/components/OverviewShowcase";
import { TOOLS } from "@/config/tools";
import { generateCollectionSchema, generateBreadcrumbSchema } from "@/lib/seo/schema";

export const metadata: Metadata = constructMetadata({
  title: "Overview — EditsHub Browser Music, Audio, Photo & Video Studio",
  description:
    "Discover EditsHub: 20+ client-side audio, photo, and video tools running locally in your browser with Web Audio, WebAssembly, and WebGPU. Zero uploads.",
  path: "/overview",
});

export default function OverviewPage() {
  const collectionSchema = generateCollectionSchema({
    name: "EditsHub All-in-One Creative Studio",
    description:
      "20+ browser-based audio, photo, and video editing tools running locally with zero server uploads.",
    path: "/overview",
    items: TOOLS.map((t) => ({
      name: t.name,
      path: t.route,
      description: t.shortDesc,
    })),
  });
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Overview", path: "/overview" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <OverviewShowcase />
    </>
  );
}
