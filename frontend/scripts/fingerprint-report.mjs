// The month's automatic fingerprint checks, as a page on the website (/fingerprint-report):
//   node scripts/fingerprint-report.mjs 2027-01      (needs the GitHub CLI, signed in)
// Reads the weekly runs of CI (its job logs: every ✓ and ✗ of the real-browser tests) and writes
// content/reports/<month>.md. A report that exists keeps its text: only "Automatic checks" is replaced.
// Read the result before publishing it. GitHub keeps the logs for 90 days.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const HEADING = "## Automatic checks";
const run = promisify(execFile);
const gh = async (...args) => (await run("gh", args, { maxBuffer: 200 * 1024 * 1024 })).stdout;

/** every check in a job's log, each once */
export const checksIn = (log) => {
  const found = new Map();
  for (const line of log.split(/\r?\n/)) {
    const m = line.match(/ {2}([✓✗]) (.+)$/);
    if (!m) continue;
    const label = m[2].split(" — got ")[0].trim();
    found.set(label, m[1] === "✓" && found.get(label) !== false);
  }
  return { total: found.size, failed: [...found].filter(([, ok]) => !ok).map(([label]) => label) };
};

/** rows: { date, system, total, failed: string[] } */
export const section = (rows, weekly) => {
  const cell = (s) => s.replace(/[|<>`]/g, " ");
  const failed = rows.flatMap((r) => r.failed.map((f) => `- ${r.date}, ${r.system}: ${cell(f)}`));
  return [
    HEADING,
    "",
    weekly
      ? "Every Monday, real DiceCore and DiceFox browsers run against the newest Chrome and Firefox on GitHub's computers."
      : "No weekly run finished this month, so these are the results of the latest change to DiceLogin.",
    "",
    "| Date | System | Checks passed |",
    "|---|---|---|",
    ...rows.map((r) => `| ${r.date} | ${r.system} | ${r.total - r.failed.length} of ${r.total} |`),
    "",
    ...(failed.length ? ["These did not pass:", "", ...failed, ""] : []),
  ].join("\n");
};

/** the section put into a report, in place of the one it had */
export const withSection = (md, text) => {
  const at = md.indexOf(HEADING);
  if (at < 0) return `${md.trimEnd()}\n\n${text}`;
  const next = md.indexOf("\n## ", at + HEADING.length);
  return md.slice(0, at) + text + (next < 0 ? "" : md.slice(next));
};

const main = async (month) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? "")) throw new Error("Give the month: node scripts/fingerprint-report.mjs 2027-01");
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
  const list = async (event, limit) =>
    JSON.parse(await gh("run", "list", "--workflow", "CI", "--branch", "main", "--event", event, "--created", `${month}-01..${last}`, "--status", "completed", "--limit", limit, "--json", "databaseId,createdAt,conclusion"));
  const scheduled = (await list("schedule", "10")).filter((r) => r.conclusion !== "cancelled");
  const runs = scheduled.length ? scheduled.reverse() : (await list("push", "20")).filter((r) => r.conclusion !== "cancelled").slice(0, 1);
  if (!runs.length) throw new Error(`No finished CI run in ${month}.`);
  const rows = (
    await Promise.all(
      runs.map(async (r) => {
        const { jobs } = JSON.parse(await gh("run", "view", String(r.databaseId), "--json", "jobs"));
        return Promise.all(
          jobs
            .filter((j) => /real browsers/.test(j.name))
            .map(async (j) => ({ date: r.createdAt.slice(0, 10), system: j.name.split(" ")[0], ...checksIn(await gh("run", "view", "--job", String(j.databaseId), "--log")) })),
        );
      }),
    )
  )
    .flat()
    .filter((r) => r.total);
  if (!rows.length) throw new Error("The runs have no readable logs (older than 90 days?).");
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "content", "reports", `${month}.md`);
  const name = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const before = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : `---\ntitle: ${name}\ndate: ${new Date().toISOString().slice(0, 10)}\n---\n`;
  fs.writeFileSync(file, `${withSection(before, section(rows, scheduled.length > 0)).trimEnd()}\n`);
  console.log(`Wrote ${file}\n\n${section(rows, scheduled.length > 0)}`);
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv[2]).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
