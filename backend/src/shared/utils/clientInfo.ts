import { Request } from "express";
import { isDesktopClient } from "./authTransport.js";

// Login কোন device থেকে — Settings → Signed-in devices-এ দেখায়

/** "Chrome on Windows" — browser login-এ নাম (user agent থেকে) */
export const browserName = (ua: string) => {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} on ${os}` : browser;
};

export type ClientInfo = { name: string; client: "desktop" | "web"; ip?: string | null };

/** Desktop app নিজের PC-র নাম পাঠায়; browser-এ user agent থেকে */
export const clientInfo = (req: Request): ClientInfo => {
  const desktop = isDesktopClient(req);
  const sent = typeof req.body?.deviceName === "string" ? req.body.deviceName.trim().slice(0, 80) : "";
  return {
    client: desktop ? "desktop" : "web",
    name: sent || (desktop ? "DiceLogin app" : browserName(req.get("user-agent") ?? "")),
    ip: req.ip ?? null,
  };
};
