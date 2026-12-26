import type { Metadata } from "next";
import { constructMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = constructMetadata({
  title: "Multitrack Studio Workspace",
  description: "Your local in-browser audio projects and multitrack studio sessions on EditsHub.",
  path: "/studio",
});

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

