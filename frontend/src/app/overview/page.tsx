import type { Metadata } from "next";
import { constructMetadata } from "@/lib/seo/metadata";
import { OverviewShowcase } from "@/components/OverviewShowcase";

export const metadata: Metadata = constructMetadata({
  title: "Overview — EditsHub Browser Music, Audio, Photo & Video Studio",
  description:
    "Discover EditsHub: 20+ client-side audio, photo, and video tools running locally in your browser with Web Audio, WebAssembly, and WebGPU. Zero uploads.",
  path: "/overview",
});

export default function OverviewPage() {
  return <OverviewShowcase />;
}
