// A small argument reader: positionals, --flag, --flag value, --flag=value, and repeated flags.

/** Flags that never take a value */
const SWITCHES = new Set(["json", "local", "headless", "force", "help", "dry-run", "cookies", "all", "version"]);

/**
 * @param {string[]} argv
 * @returns {{ _: string[], flags: Record<string, string | true | string[]> }}
 */
export const parseArgs = (argv) => {
  const _ = [];
  /** @type {Record<string, string | true | string[]>} */
  const flags = {};
  const put = (name, value) => {
    const had = flags[name];
    if (had === undefined || had === true) flags[name] = value;
    else flags[name] = Array.isArray(had) ? [...had, value] : [had, value];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") {
      _.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq > 0) put(a.slice(2, eq), a.slice(eq + 1));
      else {
        const name = a.slice(2);
        const next = argv[i + 1];
        if (SWITCHES.has(name) || next === undefined || next.startsWith("--")) flags[name] = true;
        else put(name, argv[++i]);
      }
    } else if (a === "-h") flags.help = true;
    else _.push(a);
  }
  return { _, flags };
};

/** The last value of a flag as text (undefined when missing or a bare switch) */
export const str = (flags, name) => {
  const v = flags[name];
  const last = Array.isArray(v) ? v[v.length - 1] : v;
  return typeof last === "string" ? last : undefined;
};

/** Every value of a repeatable flag; "a,b" counts as two */
export const list = (flags, name) => {
  const v = flags[name];
  const all = Array.isArray(v) ? v : typeof v === "string" ? [v] : [];
  return all.flatMap((x) => x.split(",")).map((x) => x.trim()).filter(Boolean);
};

export const int = (flags, name) => {
  const s = str(flags, name);
  if (s === undefined) return undefined;
  const n = Number(s);
  if (!Number.isInteger(n)) throw new UsageError(`--${name} needs a whole number.`);
  return n;
};

export class UsageError extends Error {}
