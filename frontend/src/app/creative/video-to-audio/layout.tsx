import type { Metadata } from "next";
import { TOOLS } from "@/config/tools";
import { constructMetadata } from "@/lib/seo/metadata";
import { generateSoftwareApplicationSchema, generateBreadcrumbSchema } from "@/lib/seo/schema";

const tool = TOOLS.find((t) => t.slug === "video-to-audio")!;

export const metadata: Metadata = constructMetadata({
  title: tool.title,
  description: tool.description,
  path: "/creative/video-to-audio",
  keywords: tool.keywords,
});

export default function Layout({ children }: { children: React.ReactNode }) {
  const appSchema = generateSoftwareApplicationSchema({
    ...tool,
    route: "/creative/video-to-audio",
  });
  const breadcrumbSchema = generateBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Creative Studio", path: "/creative" },
    { name: "Extract Audio from Video", path: "/creative/video-to-audio" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(appSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      {children}
    </>
  );
}
