import type { Metadata } from "next";
import { constructMetadata } from "@/lib/seo/metadata";
import { SuiteManualView } from "@/components/SuiteManualView";

export const metadata: Metadata = constructMetadata({
  title: "Video Editing Suite User Manual & Guide — EditsHub",
  description:
    "Step-by-step user manual for EditsHub's Video Studio: Video Watermark Remover, Video Resizer & Aspect Ratio Converter, Clip Trimmer, Speed Control & Audio Extractor.",
  path: "/overview/video-studio",
});

export default function VideoStudioManualPage() {
  return <SuiteManualView suite="video-studio" />;
}
