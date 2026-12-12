/** Hours profiles were open per day — one series, brand colour, hover tooltip per bar, table for screen readers */
export default function UsageChart({ days }: { days: { date: string; opens: number; hours: number }[] }) {
  const max = Math.max(0.01, ...days.map((d) => d.hours));
  const label = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const fmt = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(1)} h`);

  return (
    <figure>
      <figcaption className="text-[15px] font-semibold text-foreground">Hours open per day</figcaption>
      <div className="mt-4 flex gap-2">
        {/* one recessive scale label at the top; the baseline is the axis */}
        <div aria-hidden className="flex h-40 w-10 shrink-0 flex-col justify-between text-right text-[11px] text-subtle-foreground">
          <span>{fmt(max)}</span>
          <span>0</span>
        </div>
        <div aria-hidden className="flex h-40 flex-1 items-end gap-[2px] border-b border-border">
          {days.map((d) => (
            <div key={d.date} className="group relative flex h-full flex-1 items-end">
              {/* hit target is the full column, bigger than the bar */}
              <div
                className="w-full rounded-t-[4px] bg-primary transition-opacity group-hover:opacity-80"
                style={{ height: d.hours ? `${Math.max(3, (d.hours / max) * 100)}%` : "0%" }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md group-hover:block">
                <span className="text-muted-foreground">{label(d.date)}</span> · <span className="font-medium">{fmt(d.hours)}</span>
                <span className="text-muted-foreground"> · {d.opens} {d.opens === 1 ? "open" : "opens"}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="ml-12 mt-1.5 flex justify-between text-[11px] text-subtle-foreground">
        <span>{label(days[0]?.date ?? "")}</span>
        <span>{label(days[days.length - 1]?.date ?? "")}</span>
      </div>
      {/* sr-only on a table doesn't hide it (a table grows to fit its rows) and makes the page taller */}
      <div className="sr-only">
        <table>
          <caption>Hours profiles were open, per day</caption>
          <thead>
            <tr>
              <th>Day</th>
              <th>Hours</th>
              <th>Opens</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <td>{label(d.date)}</td>
                <td>{d.hours}</td>
                <td>{d.opens}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
