"use client";

import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import type { Plan } from "@/content/site";
import { cn } from "@/lib/utils";

/**
 * `paidFrom` (e.g. "1 January 2027") is set during the launch offer: the prices are shown as
 * the prices after the offer, and every button starts a free account instead of a payment.
 */
export default function PricingTable({ plans, paidFrom }: { plans: Plan[]; paidFrom?: string }) {
  const [yearly, setYearly] = useState(true);

  return (
    <div>
      <div className="flex flex-col items-center gap-3">
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-lg bg-muted p-1">
          {[
            { v: false, label: "Monthly" },
            { v: true, label: "Yearly · 2 months free" },
          ].map((o) => (
            <button
              key={o.label}
              role="radio"
              aria-checked={yearly === o.v}
              onClick={() => setYearly(o.v)}
              className={cn(
                "h-9 rounded-md px-4 text-sm font-medium transition-colors",
                yearly === o.v ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        {paidFrom && (
          <p className="text-sm text-muted-foreground">
            Until then, every plan is free — these prices start on {paidFrom}.
          </p>
        )}
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {plans.map((p) => {
          const price = yearly ? Math.round((p.yearly / 12) * 100) / 100 : p.monthly;
          return (
            <div
              key={p.id}
              className={cn(
                "relative flex flex-col rounded-2xl bg-card p-6",
                p.highlight ? "border-2 border-primary shadow-lg shadow-primary/5" : "border border-border",
              )}
            >
              {p.highlight && (
                <span className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                  Most popular
                </span>
              )}
              <h2 className="text-lg font-semibold text-foreground">{p.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
              <p className="mt-6 text-4xl font-semibold text-foreground">
                ${price % 1 ? price.toFixed(2) : price}
                <span className="text-sm font-normal text-muted-foreground"> / month</span>
              </p>
              <p className="mt-1 h-4 text-xs text-muted-foreground">
                {p.monthly > 0 && yearly ? `$${p.yearly} billed yearly` : p.monthly > 0 ? "billed monthly" : "free forever"}
              </p>
              <Link
                href={
                  p.monthly === 0 || paidFrom
                    ? "/signup"
                    : `/account/billing?plan=${p.id}&interval=${yearly ? "year" : "month"}`
                }
                className={cn("mt-6 w-full", p.highlight ? "btn-primary" : "btn-secondary")}
              >
                {p.monthly === 0 || paidFrom ? "Start free" : `Choose ${p.name}`}
              </Link>
              <ul className="mt-6 space-y-2.5 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2.5 text-foreground">
                    <Check size={16} className="mt-0.5 shrink-0 text-primary" /> {f}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
