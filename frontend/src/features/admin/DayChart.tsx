/**
 * One value a day (e.g. sign-ups or money in, last 30 days): one series in the brand colour, a tooltip per
 * bar on hover, and a table for screen readers. Negative days (more refunded than paid) show as empty.
 */
export default function DayChart({
  title,
  days,
  format = (v) => v.toLocaleString(),
  total,
}: {
  title: string;
  days: { day: string; value: number }[];
  format?: (value: number) => string;
  /** the text on the right; the sum of the days by default */
  total?: string;
}) {
  const max = Math.max(1, ...days.map((d) => d.value));
  const sum = days.reduce((s, d) => s + d.value, 0);
  const label = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] font-semibold text-foreground">{title}</span>
        <span className="text-sm text-muted-foreground">{total ?? `${format(sum)} total`}</span>
      </figcaption>
      <div aria-hidden className="mt-5 flex h-40 items-end gap-[2px] border-b border-border">
        {days.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 items-end">
            {/* hit target is the full column, bigger than the bar */}
            <div
              className="w-full rounded-t-[4px] bg-primary transition-opacity group-hover:opacity-80"
              style={{ height: d.value > 0 ? `${Math.max(3, (d.value / max) * 100)}%` : "0%" }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-hover:block">
              <span className="text-muted-foreground">{label(d.day)}</span> · <span className="font-medium">{format(d.value)}</span>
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
          <caption>{title}, per day</caption>
          <thead>
            <tr>
              <th>Day</th>
              <th>Value</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day}>
                <td>{label(d.day)}</td>
                <td>{format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
