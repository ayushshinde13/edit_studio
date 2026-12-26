import type { Metadata } from "next";
import { constructMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = constructMetadata({
  title: "Privacy Policy — 100% Secure & Zero Data Retention",
  description:
    "EditsHub is 100% private and secure. All audio, video, and photo processing runs locally in your browser. We never upload, collect, or store your files.",
  path: "/privacy",
});

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

