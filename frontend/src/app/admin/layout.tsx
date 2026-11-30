import type { Metadata } from "next";
import RequireAuth from "@/components/layout/RequireAuth";
import AdminShell from "@/features/admin/AdminShell";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · DiceLogin" }, robots: { index: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth staff>
      <AdminShell>{children}</AdminShell>
    </RequireAuth>
  );
}
