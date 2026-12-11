import type { Metadata } from "next";
import { constructMetadata } from "@/lib/seo/metadata";
import { AudioHubManual } from "@/components/AudioHubManual";

export const metadata: Metadata = constructMetadata({
  title: "Audio Hub User Manual & Guide — Edito Studio",
  description:
    "Step-by-step user manual for Edito's Audio Hub: Stem Separator, Vocal Remover, Audio Merger, Split Audio, Waveform Cutter, Mix, Speed, Volume & Format Converter.",
  path: "/overview/audio-hub",
});

export default function AudioHubManualPage() {
  return <AudioHubManual />;
}
