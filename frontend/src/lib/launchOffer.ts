/** "31 December 2026" — the last free day (the offer ends at the start of the next one, UTC) */
/** "1 January 2027" — the first paid day */
export const firstPaidDay = (until: string) =>
  new Date(until).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

export const lastFreeDay = (until: string) =>
  new Date(new Date(until).getTime() - 1).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
