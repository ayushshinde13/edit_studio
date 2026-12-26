import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: {
    absolute: "EditsHub | Admin Console",
  },
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  async function signOutAction() {
    "use server";
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    cookieStore.delete("edito_admin_auth");
    const { redirect } = await import("next/navigation");
    redirect("/admin/login");
  }

  return <AdminShell signOutAction={signOutAction}>{children}</AdminShell>;
}
