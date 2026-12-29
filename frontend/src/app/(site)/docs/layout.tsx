import { DocsShell } from "@/features/site/pages/ContentPages";

export const revalidate = 60;

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <DocsShell lang="en">{children}</DocsShell>;
}
