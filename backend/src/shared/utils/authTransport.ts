import { Request, Response } from "express";
import { setCookies } from "./cookies.js";

// দুই ধরনের client:
//  - Browser (dev UI / web): httpOnly cookie — token কখনো JS-এ যায় না
//  - Desktop app (Electron): "X-DiceLogin-Client: desktop" header → token JSON body-তে;
//    access token memory-তে, refresh token Windows DPAPI দিয়ে encrypted থাকে।
//    Backend অন্য domain-এ deploy হলেও কাজ করে (cross-site cookie লাগে না)।

export const isDesktopClient = (req: Request) => req.get("x-dicelogin-client") === "desktop";

/** Access token: Authorization: Bearer → নইলে cookie */
export const readAccessToken = (req: Request): string | undefined => {
  const header = req.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || undefined;
  return req.cookies?.accessToken;
};

/** Refresh token: desktop body → নইলে cookie */
export const readRefreshToken = (req: Request): string | undefined => {
  const fromBody = req.body?.refreshToken;
  if (typeof fromBody === "string" && fromBody) return fromBody;
  return req.cookies?.refreshToken;
};

/** "Keep me signed in" on a browser sign-in: on unless the form says `remember: false` */
export const wantsToStay = (req: Request) => req.body?.remember !== false;

/**
 * নতুন token client-কে দেওয়া — desktop হলে body-তে, নইলে cookie-তে.
 * Cookies outlive the browser unless `persistent` is false; a refresh keeps what the sign-in chose.
 */
export const sendTokens = (
  req: Request,
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
  body: Record<string, unknown>,
  persistent = req.cookies?.sessionOnly !== "1",
) => {
  if (isDesktopClient(req)) {
    res.json({ ...body, accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
    return;
  }
  setCookies(res, tokens.accessToken, tokens.refreshToken, persistent);
  res.json(body);
};
