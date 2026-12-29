import { tr } from "@/i18n/t";
// Cookie export formats. Input is DiceLogin's normalized cookie (domain without the leading dot,
// hostOnly flag, expires in Unix seconds or missing for session cookies).

export type Cookie = DiceLoginCookie;

export type CookieFormat = "json" | "base64" | "netscape" | "playwright";

export const FORMAT_LABEL: Record<CookieFormat, string> = {
  json: tr("JSON (Cookie-Editor, EditThisCookie)"),
  base64: tr("Base64 JSON"),
  netscape: tr("cookies.txt (Netscape)"),
  playwright: tr("Playwright storage state"),
};

export const FORMAT_EXT: Record<CookieFormat, string> = { json: "json", base64: "txt", netscape: "txt", playwright: "json" };

const fullDomain = (c: Cookie) => (c.hostOnly ? c.domain : `.${c.domain}`);

/** Cookie-Editor / EditThisCookie style array */
export const toCookieEditorJson = (list: Cookie[]) =>
  JSON.stringify(
    list.map((c) => ({
      domain: fullDomain(c),
      hostOnly: c.hostOnly,
      name: c.name,
      value: c.value,
      path: c.path,
      secure: c.secure,
      httpOnly: c.httpOnly,
      sameSite: c.sameSite ? c.sameSite.toLowerCase() : "unspecified",
      session: c.expires === undefined,
      ...(c.expires !== undefined ? { expirationDate: c.expires } : {}),
    })),
    null,
    2,
  );

/** Netscape cookies.txt — 7 tab-separated columns; httpOnly cookies get the "#HttpOnly_" prefix */
export const toNetscape = (list: Cookie[]) =>
  [
    "# Netscape HTTP Cookie File",
    "# Exported by DiceLogin",
    "",
    ...list.map((c) =>
      [
        `${c.httpOnly ? "#HttpOnly_" : ""}${fullDomain(c)}`,
        c.hostOnly ? "FALSE" : "TRUE",
        c.path,
        c.secure ? "TRUE" : "FALSE",
        String(c.expires ?? 0),
        c.name,
        c.value,
      ].join("\t"),
    ),
  ].join("\n") + "\n";

/** Playwright's storageState({ cookies, origins }) */
export const toPlaywright = (list: Cookie[]) =>
  JSON.stringify(
    {
      cookies: list.map((c) => ({
        name: c.name,
        value: c.value,
        domain: fullDomain(c),
        path: c.path,
        expires: c.expires ?? -1,
        httpOnly: c.httpOnly,
        secure: c.secure,
        sameSite: c.sameSite ?? "Lax",
      })),
      origins: [],
    },
    null,
    2,
  );

/** The Cookie-Editor JSON (without spaces) as base64 of its UTF-8 bytes, on one line */
export const toBase64Json = (list: Cookie[]) => {
  const bytes = new TextEncoder().encode(JSON.stringify(JSON.parse(toCookieEditorJson(list))));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};

export const formatCookies = (list: Cookie[], format: CookieFormat) =>
  format === "netscape"
    ? toNetscape(list)
    : format === "playwright"
      ? toPlaywright(list)
      : format === "base64"
        ? toBase64Json(list)
        : toCookieEditorJson(list);

/** Group by site for the editor ("example.com" also holds ".example.com" cookies) */
export const bySite = (list: Cookie[]) => {
  const map = new Map<string, Cookie[]>();
  for (const c of list) {
    const key = c.domain.replace(/^www\./, "");
    map.set(key, [...(map.get(key) ?? []), c]);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
};

export const cookieKey = (c: Cookie) => `${c.hostOnly ? "" : "."}${c.domain}|${c.path}|${c.name}`;
