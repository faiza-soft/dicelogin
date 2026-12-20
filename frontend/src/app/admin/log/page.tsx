"use client";

import Link from "next/link";
import { History, X } from "lucide-react";
import { useApiData } from "@/lib/useApiData";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, formatDateTime } from "@/components/common/Panel";
import { usePaged } from "@/lib/usePaged";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { FilterSelect, ListToolbar } from "@/features/admin/ui/ListToolbar";
import { useUrlFilters } from "@/features/admin/ui/useUrlFilters";
import { useAuth } from "@/provider/authProvider";
import { canOpen } from "@/lib/roles";

type Row = {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  targetLabel: string;
  details: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
};

const ACTIONS: Record<string, string> = {
  "user.block": "Blocked",
  "user.unblock": "Unblocked",
  "billing.yearly-discount": "Changed the yearly discount",
  "user.sign-out": "Signed out everywhere",
  "user.reset-2fa": "Reset 2FA of",
  "user.verify": "Verified",
  "staff.add": "Gave a staff role to",
  "staff.role": "Changed the staff role of",
  "staff.remove": "Removed the staff role of",
  "user.create": "Created",
  "user.email": "Changed the email of",
  "user.delete": "Deleted",
  "user.sign-out-device": "Signed out a device of",
  "user.password-reset": "Sent a password reset to",
  "workspace.member-remove": "Removed a member from the team of",
  "workspace.invite-cancel": "Cancelled an invite to the team of",
  "ticket.update": "Updated ticket",
  "abuse.update": "Updated an abuse report about",
  "invoice.paid": "Marked paid",
  "invoice.refund": "Refunded",
  "invoice.void": "Voided",
  "payment.approve": "Approved a payment for",
  "payment.reject": "Rejected a payment for",
  "subscription.set": "Changed the plan of",
  "coupon.create": "Created coupon",
  "coupon.update": "Edited coupon",
  "coupon.enable": "Turned on coupon",
  "coupon.disable": "Turned off coupon",
  "coupon.delete": "Deleted coupon",
  "plan.update": "Edited plan",
  "payment_method.create": "Added payment method",
  "payment_method.update": "Edited payment method",
  "payment_method.disable": "Turned off payment method",
  "payment_method.delete": "Deleted payment method",
  "launch_promo.set": "Set the launch offer",
  "launch_promo.end": "Ended the launch offer",
  "announcement.create": "Posted announcement",
  "announcement.update": "Edited announcement",
  "announcement.delete": "Deleted announcement",
  "release.create": "Published release",
  "release.update": "Edited release",
  "release.delete": "Deleted release",
  "release.minimum": "Set the minimum version",
  "download.upload": "Uploaded installer",
  "download.delete": "Deleted installer",
  "banner.create": "Added offer banner",
  "banner.update": "Edited offer banner",
  "banner.delete": "Deleted offer banner",
  "content.create": "Created page",
  "content.update": "Edited page",
  "content.delete": "Deleted page",
  "content.order": "Reordered",
  "content.media.upload": "Uploaded picture",
  "content.media.delete": "Deleted picture",
  "errors.delete": "Deleted an error report",
  "errors.clear": "Deleted error reports",
  "settings.site": "Changed site settings",
  "maintenance.on": "Turned maintenance on",
  "maintenance.off": "Turned maintenance off",
  "invoice.create": "Made an invoice for",
  "subscription.price-lock": "Kept a price for",
  "subscription.price-unlock": "Removed the kept price of",
  "plan.price-lock": "Kept the price for everyone on",
  "plan.custom-create": "Made a Custom plan for",
  "lead.update": "Updated the Custom plan request of",
  "user.send-email": "Emailed",
  "saved-reply.create": "Added the saved reply",
  "saved-reply.update": "Changed the saved reply",
  "saved-reply.delete": "Deleted the saved reply",
  "email.create": "Wrote the email",
  "email.delete": "Deleted the draft email",
  "email.send": "Sent the email",
  "export.users": "Exported users:",
  "export.invoices": "Exported invoices:",
  "export.payments": "Exported payments:",
  "export.subscriptions": "Exported subscriptions:",
  "images.move": "Started moving stored pictures to",
  "referral.settings": "Changed the settings of",
  "credit.adjust": "Changed the account credit of",
  "grant.set": "Gave extra limits to",
  "grant.remove": "Removed the extra limits of",
  "manual_payments.update": "Turned sending payments by hand on or off",
  "gateway.update": "Changed the payment gateway",
  "gateway.remove": "Deleted the credentials of the payment gateway",
  "gateway-payment.close": "Closed a gateway payment for",
};

/** The areas the log can be narrowed to (an action starts with one of these) */
const AREAS: { prefix: string; label: string }[] = [
  { prefix: "user.", label: "Accounts" },
  { prefix: "staff.", label: "Staff" },
  { prefix: "workspace.", label: "Workspaces" },
  { prefix: "ticket.", label: "Support tickets" },
  { prefix: "abuse.", label: "Abuse reports" },
  { prefix: "invoice.", label: "Invoices" },
  { prefix: "payment.", label: "Payments" },
  { prefix: "subscription.", label: "Subscriptions" },
  { prefix: "coupon.", label: "Coupons" },
  { prefix: "referral.", label: "Referrals" },
  { prefix: "credit.", label: "Account credit" },
  { prefix: "grant.", label: "Extra limits" },
  { prefix: "plan.", label: "Plans" },
  { prefix: "lead.", label: "Sales" },
  { prefix: "email.", label: "Emails" },
  { prefix: "saved-reply.", label: "Saved replies" },
  { prefix: "export.", label: "Exports" },
  { prefix: "images.", label: "Pictures" },
  { prefix: "payment_method.", label: "Payment methods" },
  { prefix: "manual_payments.", label: "Payment methods" },
  { prefix: "gateway", label: "Payment gateways" },
  { prefix: "launch_promo.", label: "Launch offer" },
  { prefix: "announcement.", label: "Announcements" },
  { prefix: "banner.", label: "Offer banners" },
  { prefix: "release.", label: "Releases" },
  { prefix: "download.", label: "Installer files" },
  { prefix: "content.", label: "Content" },
  { prefix: "errors.", label: "App errors" },
  { prefix: "settings.", label: "Site settings" },
  { prefix: "security.", label: "Security" },
  { prefix: "maintenance.", label: "Maintenance" },
];

/** Where a log line's target opens: accounts and workspaces have a page; settings, coupons and the like don't */
const targetHref = (r: Row) =>
  !r.targetId ? null : r.targetType === "workspace" ? `/admin/workspaces/${r.targetId}` : r.targetType === "user" || r.targetType === "staff" ? `/admin/users/${r.targetId}` : null;

const detailText = (d: Record<string, unknown> | null) => {
  if (!d) return "";
  if (typeof d.amount === "number" && typeof d.reason === "string")
    return `${d.amount > 0 ? "+" : "−"}$${(Math.abs(d.amount) / 100).toFixed(2)} “${d.reason}”`;
  if (typeof d.reason === "string") return `“${d.reason}”${typeof d.abuseReportId === "string" ? " (from an abuse report)" : ""}`;
  if (typeof d.subject === "string") return `“${d.subject}”`;
  if (typeof d.total === "number" && typeof d.kind === "string") return `to ${d.total.toLocaleString()} ${d.total === 1 ? "person" : "people"}`;
  const changed = Array.isArray(d.changed) && d.changed.length ? ` (new ${d.changed.join(", ")})` : "";
  if (d.from && d.to && typeof d.from !== "object") return `${d.from === d.to ? String(d.to) : `${String(d.from)} → ${String(d.to)}`}${changed}`;
  return "";
};

const columns: Column<Row>[] = [
  {
    key: "action",
    header: "Action",
    mobile: "title",
    cell: (r) => (
      <>
        <span className="text-foreground">{ACTIONS[r.action] ?? r.action} </span>
        {targetHref(r) ? (
          <Link href={targetHref(r)!} className="font-medium text-foreground hover:text-primary tap">
            {r.targetLabel}
          </Link>
        ) : (
          <span className="font-medium">{r.targetLabel}</span>
        )}
        {detailText(r.details) && <span className="text-muted-foreground"> · {detailText(r.details)}</span>}
      </>
    ),
  },
  { key: "when", header: "When", className: "whitespace-nowrap text-muted-foreground", cell: (r) => formatDateTime(r.createdAt) },
  { key: "staff", header: "Staff", className: "text-foreground", cell: (r) => r.actorEmail },
  { key: "ip", header: "IP", className: "font-mono text-xs text-muted-foreground", cell: (r) => r.ip ?? "—" },
];

export default function AdminLogPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "log");
  const isSuper = user?.role === "SUPER_ADMIN";
  // ?target= comes from an account's page ("Full log"): only actions on that account
  const [filters, setFilters] = useUrlFilters({ action: "", actor: "", target: "" });
  const { action, actor } = filters;
  const target = filters.target.slice(0, 40);
  const staff = useApiData<{ staff: { id: string; email: string }[] }>(allowed && isSuper ? "/admin/staff" : null);
  const list = usePaged<Row>(allowed ? "/admin/log" : "/admin/me", { action, actor: isSuper ? actor : "", target });
  const targetLabel = target ? (list.items.find((r) => r.targetId === target)?.targetLabel ?? "one account") : "";

  if (!allowed) return <NoAccess text="Only super admins and admins can see the admin log." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin log"
        description={user?.role === "SUPER_ADMIN" ? "Every action taken by DiceLogin staff." : "Actions you have taken in the admin area."}
      />
      <ListToolbar>
        <FilterSelect
          label="Area"
          value={action}
          onChange={(v) => setFilters({ action: v })}
          options={[{ value: "", label: "Every area" }, ...AREAS.map((a) => ({ value: a.prefix, label: a.label }))]}
        />
        {isSuper && (
          <FilterSelect
            label="Staff member"
            value={actor}
            onChange={(v) => setFilters({ actor: v })}
            options={[{ value: "", label: "Every staff member" }, ...(staff.data?.staff ?? []).map((s) => ({ value: s.id, label: s.email }))]}
          />
        )}
        {target && (
          <span className="inline-flex h-9 items-center gap-2 rounded-md border border-primary/30 bg-primary-soft px-3 text-sm text-foreground">
            Actions on {targetLabel}
            <button type="button" aria-label="Show every account" onClick={() => setFilters({ target: "" })} className="text-muted-foreground hover:text-foreground">
              <X size={14} />
            </button>
          </span>
        )}
      </ListToolbar>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <DataTable
        rows={list.items}
        rowKey={(r) => r.id}
        columns={columns}
        loading={list.loading}
        empty={{ icon: History, title: action || actor || target ? "Nothing matches" : "No staff actions yet" }}
        pager={list.pager}
      />
    </div>
  );
}
