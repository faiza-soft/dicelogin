import fs from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

// The picture shown when a link to the site is shared: the background from public/images and the site's own logo
export const alt = "DiceLogin — an antidetect browser for many accounts";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const dataUrl = async (file: string, type: string) =>
  `data:${type};base64,${(await fs.readFile(path.join(process.cwd(), "public", file))).toString("base64")}`;

export default async function OpenGraphImage() {
  const [background, logo] = await Promise.all([
    dataUrl("images/og-default.jpg", "image/jpeg"),
    dataUrl("brand/dicelogin-logo-dark.png", "image/png"),
  ]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", backgroundColor: "#0b0b0e" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={background} alt="" width={1200} height={630} style={{ position: "absolute", inset: 0, width: 1200, height: 630, objectFit: "cover" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 72px", width: 680, height: "100%" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt="" width={380} height={88} style={{ width: 380, height: 88, objectFit: "contain", objectPosition: "left" }} />
          <div style={{ marginTop: 36, fontSize: 54, fontWeight: 700, lineHeight: 1.12, color: "#f4f4f5" }}>
            Run many accounts, each in its own browser
          </div>
          <div style={{ marginTop: 20, fontSize: 26, color: "#a1a1aa" }}>Separate profiles, a proxy for each, team sharing and automation.</div>
        </div>
      </div>
    ),
    size,
  );
}
