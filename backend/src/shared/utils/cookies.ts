import { Response } from "express";

/** the refresh token lives as long as this (jwt.ts "30d") */
const REFRESH_MS = 30 * 24 * 60 * 60 * 1000;
const base = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

/**
 * Sign-in cookies. `persistent` ("Keep me signed in"): they outlive the browser for 30 days; otherwise they
 * are session cookies, gone when the browser closes — and a "sessionOnly" cookie keeps it that way on refresh.
 */
export const setCookies = (res: Response, access: string, refresh: string, persistent = true) => {
  res.cookie("accessToken", access, { ...base, ...(persistent ? { maxAge: 15 * 60 * 1000 } : {}) });
  res.cookie("refreshToken", refresh, { ...base, ...(persistent ? { maxAge: REFRESH_MS } : {}) });
  if (persistent) res.clearCookie("sessionOnly", { path: "/" });
  else res.cookie("sessionOnly", "1", base);
};

export const clearCookies = (res: Response) => {
  res.clearCookie("accessToken", { path: "/" });
  res.clearCookie("refreshToken", { path: "/" });
  res.clearCookie("sessionOnly", { path: "/" });
};
