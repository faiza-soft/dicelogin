// Store-এর link বা id থেকে extension চেনা
//  Chrome: https://chromewebstore.google.com/detail/<name>/<id>, পুরনো chrome.google.com/webstore/..., বা শুধু id
//  Firefox: https://addons.mozilla.org/<lang>/firefox/addon/<slug>/, বা শুধু slug

export type StoreRef = { engine: "chromium" | "firefox"; storeId: string };

const CHROME_ID = /^[a-p]{32}$/;
const FX_SLUG = /^[a-z0-9][a-z0-9._-]{1,99}$/i;

export const parseStoreInput = (input: string, engine: "chromium" | "firefox"): StoreRef | null => {
  const raw = input.trim();
  if (!raw) return null;

  let url: URL | null = null;
  try {
    url = new URL(raw);
  } catch {
    url = null;
  }

  if (url) {
    const host = url.hostname.toLowerCase();
    const parts = url.pathname.split("/").filter(Boolean);
    if (host === "chromewebstore.google.com" || (host === "chrome.google.com" && parts[0] === "webstore")) {
      const id = parts.find((p) => CHROME_ID.test(p));
      return id ? { engine: "chromium", storeId: id } : null;
    }
    if (host === "addons.mozilla.org") {
      const i = parts.indexOf("addon");
      const slug = i >= 0 ? decodeURIComponent(parts[i + 1] ?? "") : "";
      return FX_SLUG.test(slug) ? { engine: "firefox", storeId: slug } : null;
    }
    return null; // অন্য কোনো site — নেওয়া হয় না
  }

  if (engine === "chromium") return CHROME_ID.test(raw) ? { engine, storeId: raw } : null;
  return FX_SLUG.test(raw) ? { engine, storeId: raw } : null;
};

export const storePageUrl = (engine: string, storeId: string) =>
  engine === "firefox"
    ? `https://addons.mozilla.org/firefox/addon/${encodeURIComponent(storeId)}/`
    : `https://chromewebstore.google.com/detail/${storeId}`;
