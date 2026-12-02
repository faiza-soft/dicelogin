---
title: Cloud API and webhooks
description: Manage profiles from your own servers, open them on your computers, and get told when things happen.
section: Automation
order: 9
---

The cloud API is for programs that run anywhere: your server, a scheduled job, an n8n or Zapier flow. With it you can create and change profiles, proxies and groups, read usage, and open or close profiles on computers that run DiceLogin.

The [Local API](/docs/local-api) runs only on the computer where DiceLogin is open, and is what you use to drive the browser itself (Puppeteer, Playwright, Selenium).

The API is part of the Solo, Team and Business plans.

## API keys

In **Account → API and webhooks**, the team owner or an admin creates a key and picks its permissions. The key is shown once. Send it with every request:

```
Authorization: Bearer dl_live_…
```

A key works in its team, with the owner's access, and only within its permissions:

| Permission | Allows |
|---|---|
| `profiles:read` | list profiles, read one (with its cookies and passwords), activity, usage |
| `profiles:write` | create, edit, duplicate, delete profiles and templates |
| `proxies:read` / `proxies:write` | saved proxies (reading, checking an unsaved proxy / adding, changing, checking, deleting) |
| `groups:read` / `groups:write` | groups |
| `launch` | open and close profiles on your computers; runs, flows and schedules |
| `webhooks` | manage webhooks |

Delete a key and it stops working at once. Every change made with a key shows in the audit log as `owner@example.com (API key "name")`.

**Limits:** Solo 30, Team 120, Business 300 requests a minute per key. Every response carries `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`. Over the limit you get `429` with `Retry-After`.

## Endpoints

Base URL: `https://api.dicelogin.com/api/v1`. The full description, for Postman, Insomnia or code generators, is at [`/api/v1/openapi.json`](https://api.dicelogin.com/api/v1/openapi.json).

| Method | Path | |
|---|---|---|
| GET | `/profiles` | all profiles (no passwords or cookies) |
| POST | `/profiles` | create a profile |
| GET | `/profiles/{id}` | one profile with its secrets |
| PATCH | `/profiles/{id}` | replace its settings |
| DELETE | `/profiles/{id}` | move to the trash |
| POST | `/profiles/{id}/clone` | duplicate |
| POST | `/profiles/bulk-create` | create many from a template |
| POST | `/profiles/bulk-edit` | change some settings of many |
| GET | `/profiles/{id}/activity` | opens, closes and failed opens |
| POST | `/profiles/{id}/launch` | open it on a computer |
| POST | `/profiles/{id}/stop` | close it |
| GET | `/devices` | computers you can open profiles on |
| GET, POST | `/groups` | groups |
| GET, POST | `/proxies` | saved proxies |
| POST | `/proxies/check` | check saved proxies |
| POST | `/proxy/check-proxy` | check a proxy that isn't saved |
| GET | `/usage?days=30` | usage statistics |
| GET, POST | `/webhooks` | webhooks |
| GET, POST | `/runs` | runs: a flow, a script, open or close on many profiles ([Automation](/docs/automation)) |
| GET | `/runs/{id}` | a run with each profile's result |
| POST | `/runs/{id}/cancel` | stop what hasn't started |
| GET, POST, PATCH, DELETE | `/flows` | flows |
| GET, POST, PUT, DELETE | `/schedules` | schedules |

Create a profile:

```bash
curl https://api.dicelogin.com/api/v1/profiles \
  -H "Authorization: Bearer $DICELOGIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Shop 12",
    "os": { "type": "windows", "version": "11" },
    "browser": { "type": "chromium", "version": 146, "versionMode": "auto" },
    "userAgent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
    "proxy": { "setting": "custom", "type": "socks5", "host": "203.0.113.10", "port": 1080, "username": "u", "password": "p" }
  }'
```

**Profiles with a PIN** answer `423 PIN_REQUIRED`. Unlock one with `POST /profiles/{id}/pin/verify { "pin": "1234" }`, then send the returned token as `X-Profile-Unlock` for the next 8 hours.

## Opening profiles on your computers

The browser runs on a computer with DiceLogin, never on our servers. To let the API open profiles on a computer, turn on **Settings → Automation → Allow remote control** in the DiceLogin app there. While the app is open and signed in, it appears in `GET /devices`.

```bash
curl -X POST https://api.dicelogin.com/api/v1/profiles/$ID/launch \
  -H "Authorization: Bearer $DICELOGIN_KEY" -H "Content-Type: application/json" \
  -d '{ "device_id": "…", "headless": false }'
```

- Without `device_id`, DiceLogin picks the computer the profile is open on or was last opened on. If no such computer is connected and only one computer is, it uses that one. Otherwise you get `409 CHOOSE_DEVICE` with the list.
- The answer is `202`: the command was sent. Whether the profile opened shows in its activity, and in the `profile.opened` or `launch.failed` webhooks.
- The automation port stays on that computer (`127.0.0.1`). To drive the browser with a script, run the script on that computer with the [Local API](/docs/local-api).

## Webhooks

Add a webhook in **Account → API and webhooks** (or `POST /webhooks`) with an https URL and the events you want:

| Event | When |
|---|---|
| `profile.created` / `profile.deleted` | a profile is made (also by duplicate or create many) or moved to the trash |
| `profile.opened` / `profile.closed` | a profile opens or closes on any computer (`data.source`: app, local-api, remote) |
| `launch.failed` | a profile couldn't open (`data.error`) |
| `proxy.ip_changed` | an open profile's proxy started using another IP |
| `snapshot.created` | a cloud backup of a profile was saved |
| `invoice.paid` | an invoice was paid |
| `run.finished` | every profile of a run is done, failed or cancelled (`data.counts`) |

Each delivery is a `POST` with JSON:

```json
{
  "id": "evt_…",
  "event": "profile.opened",
  "createdAt": "2026-12-02T10:15:00.000Z",
  "workspaceId": "…",
  "data": { "profileId": "…", "profileName": "Shop 12", "source": "remote", "device": "OFFICE-PC", "by": "you@example.com" }
}
```

**Check the signature.** The `X-DiceLogin-Signature` header looks like `t=1764670500,v1=5f2c…`. It is an HMAC-SHA256 of `<t>.<raw body>`, keyed with the webhook's secret:

```js
import crypto from "crypto";

function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // older than 5 minutes
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}
```

Answer with any `2xx` within 10 seconds. If you don't, DiceLogin tries again after 30 seconds and again after 5 minutes. A webhook that fails 20 times in a row is turned off; turn it back on when your server is fixed. The last 50 deliveries of each webhook are listed in the portal.

## Errors

| Status | Code | Meaning |
|---|---|---|
| 401 | `API_KEY_REQUIRED`, `INVALID_API_KEY`, `API_KEY_EXPIRED` | no key, wrong key, or a deleted or expired key |
| 403 | `MISSING_SCOPE` | the key lacks that permission |
| 403 | `PLAN_NO_API` | the team's plan doesn't include the API |
| 403 | `PLAN_LIMIT_PROFILES` | the plan's profile limit is reached |
| 404 | `PROFILE_NOT_FOUND` | no such profile in this team |
| 409 | `NO_DEVICE`, `CHOOSE_DEVICE`, `DEVICE_NOT_CONNECTED` | remote launch: no computer, or say which one |
| 423 | `PIN_REQUIRED` | the profile has a PIN |
| 429 | `RATE_LIMITED` | slow down (see `Retry-After`) |
