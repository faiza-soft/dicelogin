---
title: Local API
description: Start and stop profiles from your own scripts with Puppeteer, Playwright or Selenium.
section: Automation
order: 8
---


## Turn it on

DiceLogin desktop app → **Settings → Automation → Local API**. It is off by default. When on, it listens on `http://127.0.0.1:17900` (port can be changed) and only programs on the same computer can reach it.

Every request needs the API key from that page:

```
Authorization: Bearer <API key>
```

DiceLogin must be open and signed in. Requests run in the team currently selected in the app, with your role and group access, and they use the same profile locks as the app (a profile open on another computer answers `409` unless you send `"force": true`).

## Endpoints

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/api/v1/status` | — | `version`, `signedIn` |
| GET | `/api/v1/profiles` | `?group=<name or id>&q=<text>` | `profile_id`, `name`, `browser`, `os`, `group`, `tags`, `proxy`, `running_here`, `open_on` |
| POST | `/api/v1/browser/start` | `{ "profile_id": "...", "force": false }` | `ws_endpoint`, `debug_port` (`already_open: true` if it was already started by the API) |
| POST | `/api/v1/browser/stop` | `{ "profile_id": "..." }` | `stopped` |
| GET | `/api/v1/browser/status` | `?profile_id=...` | `running`, `ws_endpoint` |

Responses are `{ "success": true, "data": ... }` or `{ "success": false, "error": { "code", "message" } }`.

| Status | Code | Meaning |
|---|---|---|
| 401 | `UNAUTHORIZED` | missing or wrong API key |
| 403 | `FORBIDDEN` | called from a web page, or with a host other than 127.0.0.1 / localhost |
| 409 | `OPEN_ON_ANOTHER_COMPUTER` | someone has this profile open; retry with `"force": true` to take it over |
| 409 | `OPEN_WITHOUT_AUTOMATION` | the profile was opened by hand in DiceLogin; stop it first |
| 423 | `PIN_REQUIRED` | the profile has a PIN; send it as `"pin": "1234"` in the start request |
| 403 | `WRONG_PIN` | the PIN isn't right |
| 429 | `PIN_LOCKED` | 5 wrong PINs; wait 15 minutes |
| 422 | `LAUNCH_FAILED` | the browser could not start (e.g. proxy down, DiceFox profile) |
| 503 | `APP_NOT_READY` | DiceLogin isn't open or signed in |

## Puppeteer

```js
import puppeteer from "puppeteer-core";

const api = "http://127.0.0.1:17900/api/v1";
const headers = { "Content-Type": "application/json", Authorization: `Bearer ${process.env.DICELOGIN_KEY}` };

const { data } = await (await fetch(`${api}/browser/start`, {
  method: "POST", headers, body: JSON.stringify({ profile_id: "PROFILE_ID" }),
})).json();

const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint, defaultViewport: null });
const page = await browser.newPage();
await page.goto("https://example.com");

await browser.disconnect(); // leave the profile running, or:
await fetch(`${api}/browser/stop`, { method: "POST", headers, body: JSON.stringify({ profile_id: "PROFILE_ID" }) });
```

## Playwright

```js
import { chromium } from "playwright";

const browser = await chromium.connectOverCDP(data.ws_endpoint);
const context = browser.contexts()[0]; // the profile's own cookies and storage
const page = await context.newPage();
```

## Selenium

Use `debug_port` with `options.add_experimental_option("debuggerAddress", f"127.0.0.1:{debug_port}")`.

## Limits

- DiceCore (Chrome) profiles only for now; DiceFox answers `422`.
- The DevTools port the browser opens is bound to 127.0.0.1 and exists only while that profile runs.
