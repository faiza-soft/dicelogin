/** Daily sign-ups, last 30 days — one series, brand colour, hover tooltip per bar, table for screen readers */
export default function SignupsChart({ days }: { days: { day: string; signups: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.signups));
  const total = days.reduce((s, d) => s + d.signups, 0);
  const label = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

  return (
    <figure>
      <figcaption className="flex items-baseline justify-between">
        <span className="text-[15px] font-semibold text-foreground">Sign-ups, last 30 days</span>
        <span className="text-sm text-muted-foreground">{total.toLocaleString()} total</span>
      </figcaption>
      <div aria-hidden className="mt-5 flex h-40 items-end gap-[2px] border-b border-border">
        {days.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 items-end">
            {/* hit target is the full column, bigger than the bar */}
            <div
              className="w-full rounded-t-[4px] bg-primary transition-opacity group-hover:opacity-80"
              style={{ height: d.signups ? `${Math.max(3, (d.signups / max) * 100)}%` : "0%" }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-hover:block">
              <span className="text-muted-foreground">{label(d.day)}</span> · <span className="font-medium">{d.signups}</span>
            </div>
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-1.5 flex justify-between text-[11px] text-subtle-foreground">
        <span>{label(days[0]?.day ?? "")}</span>
        <span>{label(days[days.length - 1]?.day ?? "")}</span>
      </div>
      {/* sr-only on a table doesn't hide it (a table grows to fit its rows) and makes the page taller */}
      <div className="sr-only">
        <table>
          <caption>Sign-ups per day</caption>
          <thead>
            <tr>
              <th>Day</th>
              <th>Sign-ups</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day}>
                <td>{label(d.day)}</td>
                <td>{d.signups}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
