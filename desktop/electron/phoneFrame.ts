// Android and iOS profiles (DiceCore): the page is shown as a phone in the middle of an ordinary window, with a
// bar above it — like Chrome's own device mode, but without the DevTools panel.
// How: Chrome may load its DevTools from another folder (--custom-devtools-frontend) and open them docked in every
// tab (--auto-open-devtools-for-tabs). Docked DevTools decide where the page sits inside the tab; ours draw only
// the bar and a background, and put the page in the middle at the phone's size. They send no DevTools commands,
// so pages can't tell. The price: these profiles have no real DevTools (F12).
import fs from "fs";
import path from "path";

export type PhoneFrame = { label: string; width: number; height: number };

const html = `<!doctype html>
<html><head><meta charset="utf-8"><link rel="stylesheet" href="frame.css"></head>
<body><div id="bar"><span id="name"></span><span id="size"></span></div><script src="frame.js"></script></body></html>
`;

const css = `html,body{margin:0;height:100%;overflow:hidden;background:#eef0f5;font:12px "Segoe UI",system-ui,sans-serif;color:#3c4043;user-select:none}
#bar{height:27px;border-bottom:1px solid #dadce0;background:#f8f9fa;display:flex;align-items:center;justify-content:center;gap:14px}
#name{font-weight:600}
@media (prefers-color-scheme:dark){html,body{background:#202124;color:#e8eaed}#bar{background:#292a2d;border-color:#3c4043}}
`;

const script = (f: PhoneFrame) => `"use strict";
const PHONE = ${JSON.stringify(f)};
const BAR = 28;
let id = 0;
const send = (method, ...params) => { try { DevToolsHost.sendMessageToEmbedder(JSON.stringify({ id: ++id, method, params })); } catch {} };
// what Chrome calls on its DevTools; nothing to do here
const noop = () => {};
window.DevToolsAPI = new Proxy({}, { get: () => noop });
document.getElementById("name").textContent = PHONE.label;
const place = () => {
  const width = Math.min(PHONE.width, innerWidth);
  // always the phone's full height (the page is told so from its first script on); DiceLogin makes the window
  // tall enough, and a smaller one cuts off the bottom
  const height = PHONE.height;
  const room = innerHeight - BAR;
  document.getElementById("size").textContent = width + " × " + height;
  // in the middle both ways
  send("setInspectedPageBounds", { x: Math.max(0, Math.round((innerWidth - width) / 2)), y: BAR + Math.max(0, Math.round((room - height) / 2)), width, height });
};
send("setIsDocked", true);
send("loadCompleted");
place();
addEventListener("resize", place);
`;

/** Writes the frame for this profile; returns the folder for --custom-devtools-frontend */
export const writePhoneFrame = (profileDir: string, frame: PhoneFrame) => {
  const dir = path.join(profileDir, "phone_frame");
  fs.mkdirSync(dir, { recursive: true });
  // Chrome asks for devtools_app.html (and may ask for the older inspector.html)
  for (const name of ["devtools_app.html", "inspector.html"]) fs.writeFileSync(path.join(dir, name), html);
  fs.writeFileSync(path.join(dir, "frame.css"), css);
  fs.writeFileSync(path.join(dir, "frame.js"), script(frame));
  return `file:///${dir.replace(/\\/g, "/")}/`;
};

/** The phone's page height in a frame: the screen without a phone browser's status and address bars */
export const framePageHeight = (screenHeight: number) => Math.round(screenHeight * 0.86);
