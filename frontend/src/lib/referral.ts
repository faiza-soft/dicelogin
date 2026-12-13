// A referral link (?ref=CODE on any page) is remembered in this browser for 30 days, so it still counts
// when the visitor signs up later. The newest link wins.

const KEY = "dicelogin.ref";
const DAYS = 30;

export const rememberReferral = (code: string) => {
  const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
  if (c.length < 6) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ code: c, at: Date.now() }));
  } catch {
    /* storage unavailable */
  }
};

export const storedReferral = (): string | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { code?: string; at?: number } | null;
    if (!v?.code || !v.at || Date.now() - v.at > DAYS * 86_400_000) return null;
    return v.code;
  } catch {
    return null;
  }
};

export const forgetReferral = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
};
