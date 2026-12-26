import type { Metadata } from "next";
import { constructMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = constructMetadata({
  title: "Settings & System Diagnostics",
  description: "Configure local storage, hardware performance mode, and WebGPU diagnostics on EditsHub.",
  path: "/settings",
});

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

