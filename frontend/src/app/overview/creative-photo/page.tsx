import type { Metadata } from "next";
import { constructMetadata } from "@/lib/seo/metadata";
import { SuiteManualView } from "@/components/SuiteManualView";

export const metadata: Metadata = constructMetadata({
  title: "Creative Photo Studio User Manual & Guide — Edito Studio",
  description:
    "Step-by-step user manual for Edito's Creative Photo Studio: Background Remover, Watermark Inpainting, Bulk Image Resizer, Photo Canvas Editor, Collage & Filters.",
  path: "/overview/creative-photo",
});

export default function CreativePhotoManualPage() {
  return <SuiteManualView suite="creative-photo" />;
}
