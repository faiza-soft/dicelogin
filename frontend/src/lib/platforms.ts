// The systems DiceLogin runs on and the installer for each (the release lists a link per key)

export type DownloadKey = "windows" | "macArm64" | "macX64" | "linuxAppImage" | "linuxDeb";
export type Downloads = Partial<Record<DownloadKey, string>>;
export type Os = "windows" | "mac" | "linux";

export const SYSTEMS: {
  os: Os;
  name: string;
  requirement: string;
  files: { key: DownloadKey; label: string; hint: string }[];
  install: string;
}[] = [
  {
    os: "windows",
    name: "Windows",
    requirement: "Windows 10 or 11, 64-bit",
    files: [{ key: "windows", label: "Windows installer", hint: ".exe · 64-bit" }],
    install: "Run the installer. If Windows SmartScreen asks, choose More info → Run anyway.",
  },
  {
    os: "mac",
    name: "macOS",
    requirement: "macOS 12 Monterey or later — Apple silicon (M1 or later) or Intel",
    files: [
      { key: "macArm64", label: "Mac with Apple silicon", hint: ".dmg · M1, M2, M3, M4" },
      { key: "macX64", label: "Mac with Intel", hint: ".dmg · Intel processor" },
    ],
    install:
      "Open the .dmg and drag DiceLogin to Applications. The first time, if macOS says it can't check the app, open System Settings → Privacy & Security and choose Open Anyway.",
  },
  {
    os: "linux",
    name: "Linux",
    requirement: "64-bit Ubuntu 22.04, Debian 12, Fedora 39 or similar",
    files: [
      { key: "linuxAppImage", label: "AppImage", hint: "any distribution · updates itself" },
      { key: "linuxDeb", label: "Debian / Ubuntu", hint: ".deb package" },
    ],
    install: "AppImage: make it executable (chmod +x) and run it. Debian / Ubuntu: sudo apt install ./DiceLogin-…-amd64.deb",
  },
];

/** Which system this visitor is on (the website reads it in the browser); "phone" = Android, iPhone or iPad */
export const detectOs = (): Os | "phone" | null => {
  if (typeof navigator === "undefined") return null;
  const n = navigator as Navigator & { userAgentData?: { platform?: string; mobile?: boolean } };
  const p = `${n.userAgentData?.platform ?? ""} ${navigator.platform} ${navigator.userAgent}`;
  // iPadOS says "Macintosh" but has a touch screen
  if (n.userAgentData?.mobile || /android|iphone|ipad|ipod|mobile/i.test(p) || (/mac/i.test(p) && navigator.maxTouchPoints > 1)) return "phone";
  if (/win/i.test(p)) return "windows";
  if (/mac/i.test(p)) return "mac";
  if (/linux|x11|cros/i.test(p)) return "linux";
  return null;
};
