import type { Metadata } from "next";
import RequireAuth from "@/components/layout/RequireAuth";
import { WorkspaceProvider } from "@/features/account/WorkspaceProvider";
import AccountShell from "@/features/account/AccountShell";

export const metadata: Metadata = { title: { default: "Account", template: "%s · Account · DiceLogin" }, robots: { index: false } };

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <WorkspaceProvider>
        <AccountShell>{children}</AccountShell>
      </WorkspaceProvider>
    </RequireAuth>
  );
}
