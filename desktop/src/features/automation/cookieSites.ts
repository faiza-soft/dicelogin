import type { RunParams } from "@/services/automation.service";

// Cookie Robot: the text box ↔ the run's settings. The last list is kept on this computer.

const KEY = "dicelogin.cookieRobot";
export const MAX_SITES = 100;

export type RobotForm = { sites: string; pagesPerSite: number; minSeconds: number; maxSeconds: number };

/** Well-known sites that work without signing in */
export const POPULAR_SITES = [
  "wikipedia.org",
  "youtube.com",
  "reddit.com",
  "bbc.com",
  "cnn.com",
  "imdb.com",
  "amazon.com",
  "ebay.com",
  "etsy.com",
  "booking.com",
  "tripadvisor.com",
  "weather.com",
  "espn.com",
  "theguardian.com",
  "forbes.com",
];

export const DEFAULT_ROBOT: RobotForm = { sites: "", pagesPerSite: 2, minSeconds: 8, maxSeconds: 20 };

/** One site per line (commas work too) → web addresses, each once; what can't be read is told apart */
export const parseSites = (text: string) => {
  const sites: string[] = [];
  const bad: string[] = [];
  for (const part of text.split(/[\s,]+/).filter(Boolean)) {
    const url = /^[a-z][a-z\d+.-]*:\/\//i.test(part) ? part : `https://${part}`;
    const ok = URL.canParse(url) && /^https?:$/.test(new URL(url).protocol) && new URL(url).hostname.includes(".");
    if (!ok) bad.push(part);
    else if (!sites.includes(url)) sites.push(url);
  }
  return { sites, bad };
};

export const robotParams = (f: RobotForm): RunParams => ({
  sites: parseSites(f.sites).sites,
  pagesPerSite: f.pagesPerSite,
  minSeconds: f.minSeconds,
  maxSeconds: f.maxSeconds,
});

export const robotReady = (f: RobotForm) => {
  const { sites, bad } = parseSites(f.sites);
  return sites.length > 0 && sites.length <= MAX_SITES && !bad.length && f.minSeconds >= 3 && f.maxSeconds <= 120 && f.maxSeconds >= f.minSeconds;
};

/** A run's settings → the form (editing a schedule) */
export const robotForm = (p: RunParams | null | undefined): RobotForm => ({
  sites: (p?.sites ?? []).join("\n"),
  pagesPerSite: p?.pagesPerSite ?? DEFAULT_ROBOT.pagesPerSite,
  minSeconds: p?.minSeconds ?? DEFAULT_ROBOT.minSeconds,
  maxSeconds: p?.maxSeconds ?? DEFAULT_ROBOT.maxSeconds,
});

export const readLastRobot = (): RobotForm => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as RobotForm | null;
    return s ? { ...DEFAULT_ROBOT, ...s } : DEFAULT_ROBOT;
  } catch {
    return DEFAULT_ROBOT;
  }
};

export const saveLastRobot = (f: RobotForm) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(f));
  } catch {
    /* no storage */
  }
};
