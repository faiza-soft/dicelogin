"use client";

import Link from "next/link";
import { Receipt } from "lucide-react";
import Pill from "@/components/common/Badge";
import Pagination from "@/components/common/Pagination";
import { ErrorNote, Loading, Panel, formatDay } from "@/components/common/Panel";
import { formatMoney } from "@/lib/money";
import { usePaged } from "@/lib/usePaged";
import { STATUS_LABEL, STATUS_TONE, type Billing } from "./types";

type Invoice = Billing["invoices"][number];

/** Every invoice of the account, page by page */
export default function InvoicesPanel() {
  const list = usePaged<Invoice>("/billing/invoices", {}, { inUrl: false });

  return (
    <Panel title="Invoices" bodyClassName="p-0">
      {list.error ? (
        <div className="p-5">
          <ErrorNote message={list.error} onRetry={list.reload} />
        </div>
      ) : list.loading ? (
        <Loading />
      ) : list.items.length === 0 ? (
        <div className="flex items-center gap-3 p-5 text-sm text-muted-foreground">
          <Receipt size={16} /> No invoices yet.
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Invoice</th>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">For</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((i) => (
                  <tr key={i.id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <Link href={`/account/billing/invoices/${i.id}`} className="font-mono text-xs font-medium text-foreground hover:text-primary">
                        {i.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDay(i.createdAt)}</td>
                    <td className="px-4 py-3 text-foreground">{i.description}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">{formatMoney(i.total, i.currency)}</td>
                    <td className="px-4 py-3">
                      <Pill tone={STATUS_TONE[i.status]}>{STATUS_LABEL[i.status]}</Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...list.pager} className="border-t border-border px-4 py-3" />
        </>
      )}
    </Panel>
  );
}
