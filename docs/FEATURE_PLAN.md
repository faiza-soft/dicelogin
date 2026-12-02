# DiceLogin — plan for the missing features

**Date:** 2026-11-30 · **Scope:** every gap found when comparing DiceLogin with the consolidated anti-detect feature list (GoLogin, Multilogin, AdsPower, Incogniton, Dolphin Anty, Octo).
**Status legend:** ❌ missing · 🟡 partial · ✅ done.
**Effort:** developer-days for one person who knows this codebase, including tests and docs. Ranges, not promises.

---

## 0. Where we stand and the decisions that shape this plan

### What already works

- **Profiles and team:** separate profiles; groups, tags and notes; trash; locks; team roles with group access; audit log.
- **Proxies:** per-profile proxy (HTTP/HTTPS/SOCKS5 with passwords); saved-proxy list with check and bulk import.
- **Data:** cookie import; import of another browser's data folder; extensions.
- **Automation:** Local API (list/start/stop) for Puppeteer, Playwright and Selenium on DiceCore.
- **Fingerprint:** user-agent, WebRTC policy, and time zone / location / language matched to the proxy.
- **Accounts:** 2FA, devices, billing, admin.

### Three facts that decide how each gap is built

1. **We run the user's installed Chrome and Firefox, not our own browser build.**
   - Anything Chrome exposes through the DevTools protocol (CDP) can be changed reliably and invisibly. That covers time zone, locale, geolocation, user-agent + Client Hints, screen metrics, CPU cores, touch and media emulation.
   - Anything else needs JavaScript injected into pages (`Page.addScriptToEvaluateOnNewDocument`). Examples: canvas/WebGL/audio noise, device memory, battery, fonts. Injection works, but a careful site can detect it: changed property descriptors, `toString`, timing, and workers it doesn't reach.
   - **Decision:** ship CDP-based features as normal features. Ship injection-based ones as an opt-in **"Extra protection (experimental)"** with an honest note. Plan a **custom Chromium build** (§12) as the long-term answer.
2. **Chrome encrypts cookies and saved passwords with a key tied to the Windows user (DPAPI / App-Bound Encryption).**
   - Copying the `Cookies` file to another computer does **not** work.
   - **Decision:** cloud sync moves cookies as data. Read them with CDP `Storage.getCookies` when the profile closes, store them encrypted, and write them back with `Storage.setCookies` on open — we already do this for imports.
   - Local Storage and IndexedDB are not encrypted by Chrome, so their folders can be synced as files.
3. **The browser version is whatever Chrome the user installed.**
   - A UA that claims Chrome 146 while the engine is 131 is easy to detect.
   - **Decision:** DiceCore can use **Chrome for Testing** builds that we download per major version (official, versioned, freely redistributable). The profile's UA, Client Hints and real engine then always match.

### Phases at a glance

| Phase | Theme | Main items | Effort |
|---|---|---|---|
| **P1** ✅ | Everyday profile work | Clone, templates, bulk create, full bulk edit, cookie export/editor, auto-clear | 10–13 d |
| **P2** ✅ | Cloud sync and backup | Encrypted session sync, snapshots, restore, versioning, transfer | 15–20 d |
| **P3** ✅ | Fingerprint consistency (CDP) | Engine manager, UA-CH, platform, screen/DPR, CPU, touch, DNT, fonts list, checker page | 14–18 d |
| **P4** ✅ | Proxy and network | SOCKS4, Change IP, latency/city/ISP, IP-change alerts, failover, DNS/IPv6, bandwidth | 8–10 d |
| **P5** ✅ | Automation platform | Cloud API keys + REST v1, Local API CRUD, headless, DiceFox BiDi, logs, webhooks, remote launch | 16–20 d |
| **P6** ✅ | Automation workloads | Task queue, bulk runs, scheduling (open/close + tasks), simple RPA builder | 15–25 d |
| **P7** ✅ | Security and monitoring | Profile PIN, login history, security alerts, CPU/RAM per profile, launch error reports, usage stats | 8–10 d |
| **P8** ✅ | Browser customization | Bookmarks, homepage, theme, downloads, per-profile Chrome settings | 5–7 d |
| **P9** ✅ | Extra protection (experimental) | Canvas / WebGL / audio / ClientRects noise, WebGL vendor, device memory, battery, media devices, network info | 10–14 d |
| **P10** ✅ | Platforms | macOS and Linux desktop builds | 10–15 d |
| **P11** | Long-term | Custom DiceCore (patched Chromium), cloud phones | months — separate project |

**Recommended order:** P1 → P2 → P3 → P4 → P7 → P5 → P8 → P6 → P9 → P10. P11 is a separate project.

P1 and P2 give the biggest daily value. P3 fixes the largest detection risk. P5 and P6 unlock agencies and automation customers.

---

## P1 — Everyday profile work (10–13 d) — ✅ done 2026-12-01

### 1.1 Profile cloning ❌ → ✅ (1.5 d)

- **What:** "Duplicate" on a profile, or on many profiles. Copies settings (engine, OS, UA, proxy assignment, group, tags, fingerprint modes, accounts, start pages, extensions), names it "Name (copy)", and gives it fresh noise seeds.
  - Cookies and browser data are **not** copied by default. A checkbox "Also copy cookies" copies the synced cookie snapshot (P2), or the imported cookie if there is no snapshot.
- **Backend:**
  - `POST /api/profiles/:id/clone { count?: 1-50, withCookies?: boolean, namePattern? }`
  - Runs `assertProfileRoom(owner, count)`; Manager group rules apply; audit `profile.clone`.
- **Desktop:** row menu → Duplicate; bulk bar → Duplicate.
- **Tests:** settings copied; secrets re-encrypted (not shared ciphertext); plan limit; manager restricted to own groups.

### 1.2 Profile templates ❌ → ✅ (2 d)

- **What:** Save any profile's settings as a template ("US shop", "UK social"). New profile → "Start from template".
- **Schema:** `ProfileTemplate { id, ownerId, name, settings Json, createdBy, createdAt }`. `settings` holds the same shape as `CreateProfileDto` minus secrets; a proxy reference stays a reference.
- **API:** `GET/POST/PATCH/DELETE /api/templates` (Owner/Admin/Manager).
- **Desktop:** "Save as template" in the profile menu; template picker on New profile; a Templates page under Profiles.

### 1.3 Bulk profile creation ❌ → ✅ (3 d)

- **What:** Create N profiles in one go:
  - from a template or the current form
  - name pattern `Shop {n}` / `{country}-{n}`
  - one proxy per profile from: the saved-proxy list (round-robin or unused first), a pasted list (same formats as proxy import), or none
  - optional cookie files matched by order
- **Backend:**
  - `POST /api/profiles/bulk { template | settings, count ≤ 500, namePattern, proxies: { mode: "saved-unused"|"saved-all"|"list"|"none", list? } }`
  - One transaction per 50; returns created ids + per-row errors; plan limit checked for the whole batch.
- **Desktop:** "Create many" dialog with a preview table (name, proxy, country after a quick check) before creating.
- **Tests:** limits, partial errors, proxy distribution, audit one line with count.

### 1.4 Full bulk editing 🟡 → ✅ (2 d)

- **Today:** group, tags, proxy only.
- **Add:**
  - set or clear proxy
  - engine/OS/UA regeneration
  - time zone / location / language / WebRTC modes
  - start pages (append / replace)
  - extensions on/off
  - notes (append)
- **Backend:** extend `POST /api/profiles/bulk-update` with a typed `patch` (zod), applied per profile so validation and audit stay per row.
- **Desktop:** "Edit selected" dialog with "Leave unchanged / Set to" per field.

### 1.5 Cookie export ❌ → ✅ (1.5 d)

- **What:** Export a profile's cookies as JSON (Cookie-Editor format), Netscape `cookies.txt`, or Playwright `storageState`.
- **Source:**
  - profile open → live from CDP `Storage.getCookies` (Chrome) or `cookies.sqlite` read-only copy (Firefox)
  - profile closed → the latest synced snapshot (P2)
  - before P2 exists, closed Chrome profiles can only export if they were opened on this computer (we read them on the next open)
- **Security:** export needs the Owner/Admin/Manager role and is written to the audit log (`profile.cookies.export`). The file is saved where the user chooses; nothing is uploaded.

### 1.6 Cookie viewer / editor ❌ → ✅ (2 d)

- Table of cookies per domain (search, delete, edit value/expiry, add).
- Works on the synced snapshot. Changes apply on the next open; we already re-apply when the cookie hash changes.
- With the profile open, edits apply live through CDP (`Network.setCookie` / `Network.deleteCookies`).

### 1.7 Automatic clearing on close ❌ → ✅ (1 d)

- Per-profile option: "When closed, clear: cookies / cache / history / everything".
- Desktop deletes the chosen folders after the browser exits, using the same fail-safe as data import (never while running).
- Cache-only clearing is also offered as a one-off action ("Clear cache") to free disk space.

---

## P2 — Cloud sync, backup and versioning (15–20 d) — ✅ done 2026-12-01 (except 2.5 direct transfer; use export / import files)

This is the biggest functional gap for teams. Today a teammate who opens a profile on another PC is not signed in.

### 2.1 Design

```
Close profile (desktop)                              Open profile (desktop)
 ├─ CDP Storage.getCookies → cookies.json             ├─ GET /api/profiles/:id/sync → latest snapshot meta
 ├─ zip: Local Storage, IndexedDB, Session Storage,   ├─ newer than local marker? download + decrypt
 │       Extension State/Settings, Preferences (safe  ├─ restore folders (before launch)
 │       keys), Bookmarks, History (optional)         ├─ Storage.setCookies (after launch, before tabs)
 ├─ encrypt (AES-256-GCM, workspace data key)          └─ write marker = snapshot id
 ├─ PUT to object storage (pre-signed URL)
 └─ POST /api/profiles/:id/snapshots {size, hash, id}
```

- **What is synced:**
  - cookies — as JSON, never the DPAPI-encrypted file
  - Local Storage
  - IndexedDB
  - Session Storage
  - extension local storage
  - bookmarks
  - selected Preferences keys (zoom, site permissions, language) — not the whole file, which contains machine-bound values
  - optional history
- **Not synced:** cache, GPU cache, Code Cache, Service Worker CacheStorage (large and rebuildable), and saved passwords (DPAPI-bound; our encrypted Accounts store already covers this).
- **DiceFox:** `cookies.sqlite`, `webappsstore.sqlite`, `storage/default/*`, `places.sqlite` (optional) are plain files and can be synced as files.
- **Encryption:**
  - Each workspace has a random 256-bit data key, stored on the server encrypted with `DATA_ENCRYPTION_KEY`.
  - The desktop app fetches it (authenticated, role-checked) and keeps it in memory only.
  - Snapshots are encrypted on the client, so object storage only ever holds ciphertext.
  - Later option: "zero-knowledge" mode where the key is derived from a team passphrase and the server can't decrypt.
- **Storage:** S3-compatible (Cloudflare R2 recommended — no egress fees; MinIO for self-hosting). Backend issues short-lived pre-signed PUT/GET URLs; files never pass through the API server.
- **Conflicts:**
  - Locks already ensure one open copy at a time.
  - If a computer crashed without uploading, the next opener gets a choice: "Use the cloud copy from 14:02 (Anna's PC) / Keep this computer's newer data".

### 2.2 Schema and API

- `ProfileSnapshot { id, profileId, ownerId, createdById, deviceName, engine, sizeBytes, sha256, storageKey, kind: "auto"|"manual", createdAt }`
- `WorkspaceKey { ownerId @id, encryptedKey, createdAt, rotatedAt }`
- **Profile endpoints:**
  - `GET /api/profiles/:id/sync` → latest snapshot + download URL
  - `POST /api/profiles/:id/snapshots` → upload URL, then commit
  - `GET /api/profiles/:id/snapshots` → list
  - `POST /api/profiles/:id/snapshots/:sid/restore`
- **Workspace endpoint:** `GET /api/workspace/key` (encrypted transport only, desktop client only, audit-logged).
- **Plan limits:** sync storage per plan (Free 0 / Solo 2 GB / Team 20 GB / Business 100 GB) and snapshots kept (Free 0, others last 10 + daily for 7 days). Enforced in `POST snapshots`.

### 2.3 Features this unlocks

| Feature | How |
|---|---|
| Cloud synchronization ❌ | auto snapshot on close; download on open |
| Profile backup ❌ | "Back up now" = manual snapshot (kept until deleted) |
| Profile restore 🟡 | pick any snapshot → restore before next open |
| Profile versioning (data) ❌ | snapshot list with time, device and person |
| Multi-device 🟡 | any team PC gets the same signed-in session |
| Cookie backup ❌ | part of every snapshot |
| Cloud profile storage ❌ | the snapshots themselves |

### 2.4 Settings versioning ❌ (1.5 d)

- `ProfileRevision { id, profileId, settings Json (no secrets), changedBy, createdAt }` written on every update (keep 50).
- "History" tab: list of changes with a diff and "Restore these settings".

### 2.5 Profile transfer ❌ (2 d)

- Move profiles to another DiceLogin account. The receiving owner must accept; the move is checked against their plan limits.
- Settings, snapshots and tags move. Groups map by name or become "No group". Secrets are re-encrypted under the new workspace key.
- `ProfileTransfer { id, fromOwner, toEmail, profileIds[], status, createdAt }`; emails on offer and accept.

### 2.6 Profile export/import as a file 🟡 → ✅ (2 d)

- **Export:** `.dicelogin` file = JSON settings + optional cookie snapshot, encrypted with a passphrase the user types (scrypt + AES-GCM).
- **Import:**
  - `.dicelogin` files
  - AdsPower / GoLogin / Multilogin CSV and JSON exports: map name, proxy, UA, cookies, notes; fingerprint values we support; everything else listed as "not imported"
  - a plain CSV template we publish in the docs

### 2.7 Tests and risks

- **Tests:**
  - E2E: open → set a cookie + localStorage value → close → wipe local folder → open → both are back
  - encryption round-trip
  - plan quota
  - restore while open is refused
- **Risks:**
  - Chrome storage format changes between versions. Mitigation: sync per engine major; restore into the same major or let Chrome migrate forward. Never downgrade — refuse with a message.
  - Large IndexedDB. Mitigation: size cap per profile (500 MB default) with a warning.

---

## P3 — Fingerprint consistency with CDP (14–18 d) — ✅ done 2026-12-01

All values below are set through the DevTools pipe on every target, the same way time zone works today: auto-attach and wait-for-debugger, including later tabs, pop-ups and iframes. That keeps them native and not detectable as injected JavaScript.

### 3.1 DiceCore engine manager 🟡 → ✅ (4 d)

- **What:**
  - Settings → Browser engines lists DiceCore versions (e.g. 146, 145, 144).
  - DiceLogin downloads official **Chrome for Testing** builds (zip, hashes from Google's JSON endpoints) into `%APPDATA%/DiceLogin/engines/<version>`.
  - A profile set to "146" runs exactly 146; "Auto" means the newest installed engine.
  - The installed system Chrome stays available as "System Chrome".
- **Why:** UA, Client Hints and real behaviour then always agree. The browser version becomes a real feature, not just text.
- **Details:**
  - signature check
  - disk use shown, unused engines removable
  - background download with progress
  - Firefox equivalent (DiceFox versions) from Mozilla's archive later
- **Risk:** Chrome for Testing shows a small "Chrome for Testing" note and has no auto-update; we update by downloading. Licence allows redistribution.

### 3.2 User-Agent Client Hints ❌ → ✅ (2 d)

- `Emulation.setUserAgentOverride { userAgent, acceptLanguage, platform, userAgentMetadata }` on every target. Workers get `Network.setUserAgentOverride`.
- `userAgentMetadata`:
  - brands, fullVersionList (built from the real engine version)
  - platform (Windows / macOS / Linux / Android)
  - platformVersion (Windows 11 → "15.0.0", 10 → "10.0.0", macOS "14.5.0")
  - architecture "x86", bitness "64", model "", mobile false, wow64 false
- Generated from the profile's OS + engine in one place (`fingerprint/ua.ts`), shared by the form preview and the launcher, so the UA string and the hints can't disagree.

### 3.3 Platform ✅ with 3.2 (0.5 d)

- `navigator.platform` comes from the same override ("Win32", "MacIntel", "Linux x86_64").
- `navigator.oscpu` exists on Firefox only (prefs).

### 3.4 Screen resolution, color depth, device pixel ratio ❌ (3 d)

- `Emulation.setDeviceMetricsOverride` with:
  - `width: 0, height: 0` (keep the real window)
  - `screenWidth`, `screenHeight`
  - `deviceScaleFactor`
  - `screenOrientation`
- Window size is kept ≤ the fake screen with `Browser.setWindowBounds` on open.
- Modes: "Real" / "Based on user-agent" (a common size for that OS) / "Custom WxH".
- Firefox: no equivalent pref — shown as "DiceCore only".
- **Must verify** per engine version that `screen.availWidth/availHeight` and `window.outerWidth` stay plausible; the E2E covers it.

### 3.5 CPU cores ❌ (0.5 d)

- `Emulation.setHardwareConcurrencyOverride { hardwareConcurrency }` (experimental CDP; check the result and fall back with a warning).
- Values: real / 2 / 4 / 6 / 8 / 12 / 16.

### 3.6 Touch support ❌ (0.5 d)

- `Emulation.setTouchEmulationEnabled { enabled, maxTouchPoints }`.
- Off for desktop OS, on for Android/iOS UAs.

### 3.7 Do Not Track ❌ (0.5 d)

- **Chrome:** write `"enable_do_not_track": true|false` into the profile's `Default/Preferences` before launch (a real browser setting).
- **Firefox:** `privacy.donottrackheader.enabled`.

### 3.8 Media devices (real / masked) 🟡 (1 d)

- **Chrome flags:**
  - "Masked" (default): device labels stay hidden until permission; nothing to do.
  - "None": `--use-fake-device-for-media-stream` is wrong for real users, so instead deny camera/mic with `Browser.setPermission` → denied.
  - The "custom counts" mode belongs in P9 (needs injection).

### 3.9 Fonts 🟡 (2 d)

- **Real option:** "Windows standard fonts only".
  - Chrome reads system fonts; it can't be told to hide them without a patched build.
  - Firefox can: `layout.css.font-visibility.*` prefs limit fonts to base/standard fonts. Offer "Standard fonts only" on DiceFox.
- On DiceCore, list as P9 (injection) or P11.

### 3.10 Fingerprint checker page ❌ (2 d)

- `https://dicelogin.com/check`, plus an offline copy shipped in the app as the optional start page. It shows what a site sees:
  - IP / country / ISP (via our API)
  - time zone vs IP country (match ✓/✗)
  - languages
  - UA + Client Hints (match ✓/✗)
  - screen / DPR / cores / memory / touch
  - WebRTC local and public IPs (leak ✓/✗)
  - WebGL vendor/renderer
  - canvas hash
  - fonts count
  - DNS resolver (see 4.6)
- Each row explains what it means. **No "100 % undetectable" score**: we say what is consistent.
- "Check this profile" button in the profile menu opens it in the profile.

### 3.11 Consistency rules 🟡 → ✅ (1 d)

- One validator shared by the form and the launcher:
  - UA OS = platform = hints
  - engine version = UA version
  - screen ≥ window
  - touch only on mobile UAs
  - time zone and language follow the proxy unless overridden
- The form shows yellow notes such as "Mac user-agent on a Windows-only engine" instead of silently allowing contradictions.

### Tests (P3)

- Real-Chrome E2E reads every value from a page, a new tab, a cross-origin iframe and a dedicated worker.
- Unit tests for UA/hints generation per OS and version.

---

## P4 — Proxy and network (8–10 d) — ✅ done 2026-12-01

Done: SOCKS4/4a (tunnel, checker, import, forms), Change IP button (called from the desktop main process, then re-check), rich check (latency, ISP, residential/mobile/datacenter, time zone), IP-change alert every 2 min with "Close profile", failover to up to 5 backup proxies (never no proxy), per-profile local proxy for every proxied profile with `--host-resolver-rules` against local DNS and Firefox `network.trr.mode=5`, data used per open profile. Not done: "Change IP on each open", monthly data totals, auto-close on country change, DNS test in the checker, provider presets (4.9).

| # | Feature | Plan | Effort |
|---|---|---|---|
| 4.1 | **SOCKS4** ❌ | Add `socks4` to types. Chrome takes `--proxy-server=socks4://`; Firefox uses `network.proxy.socks_version=4`; our tunnel and checker learn the SOCKS4/4a handshake. No password (protocol limit) — the form explains. | 1 d |
| 4.2 | **Change IP / rotation link** ❌ | `SavedProxy.changeIpUrl` (+ on per-profile proxies). Button "Change IP" calls the URL from the desktop main process (not the browser), then re-checks and shows old → new IP. Optional "Change IP each time the profile opens". | 1.5 d |
| 4.3 | **Rich check** 🟡 | Check shows latency (TCP + TLS time through the proxy), exit IP, country, city, ISP/ASN, and type hints (datacenter / residential / mobile from ASN data where available). Reuses `geo.ts` + `proxyTunnel.ts`. Bulk check with concurrency 10. | 1.5 d |
| 4.4 | **IP-change detection** ❌ | While a profile runs, re-check its exit IP every 5 min (configurable). If the IP changes: notification. If the country changes: the profile's time zone no longer matches, so warn and offer "Close the profile". Optional per-profile rule "Close automatically if the country changes". Logged to the profile's activity. | 1.5 d |
| 4.5 | **Failover** ❌ | Profile proxy can list backups (saved proxies). At launch, if the main fails its check, use the first working backup and show which. Never fall back to no proxy. | 1 d |
| 4.6 | **DNS leak protection** 🟡 | Chrome resolves through the proxy for SOCKS5 (`socks5://` — Chrome does remote DNS) and HTTP CONNECT. Add `--host-resolver-rules` safety ("MAP * ~NOTFOUND, EXCLUDE <proxy-host>") so nothing resolves locally if a misconfiguration happens. The checker (3.10) gets a DNS test using a resolver-echo domain we host. Firefox: keep `network.proxy.socks_remote_dns=true` and add `network.trr.mode=5` (no DNS-over-HTTPS around the proxy). | 1.5 d |
| 4.7 | **IPv6** ❌ | WebRTC already limited. Add an option to send all traffic via the proxy only (default). Chrome has no "disable IPv6" flag, but with a proxy all page traffic goes through it; document that, and test with the checker that no IPv6 address appears. | 0.5 d |
| 4.8 | **Bandwidth per profile** ❌ | Always route through a local proxy-chain server (not only when a password exists), count bytes per profile, and show "Data used this session / this month" (useful for metered residential proxies). Small CPU cost; on by default. | 1.5 d |
| 4.9 | **Proxy provider presets** 🟡 | Templates for common providers' URL formats (sticky session, country parameters) — text help only, no partnerships needed. | 0.5 d |

---

## P5 — Automation platform (16–20 d) — ✅ done 2026-12-02

Done:
- **API keys** (sha256, scoped, expiry, per-key per-minute limit from `Plan.apiRpm`) and `/api/v1`, which reuses the app's routes behind scope checks. Covers profiles, templates, groups, proxies, usage and webhooks. The hand-written OpenAPI 3.1 is served at `/api/v1/openapi.json`, plus the website page `/docs/api`. Portal: Account → API and webhooks. Audit `apikey.create/revoke`, and an email when a key is created.
- **Local API**: create, edit and delete profiles, groups and proxies (through the signed-in app), `headless`, `protocol`.
- **Headless** for Chrome (`--headless=new`) and Firefox (`-headless`), automation only.
- **DiceFox automation** over WebDriver BiDi. Checked end to end: `session.new` and `getTree`.
- **LaunchEvent**: opened, closed, failed and ip_changed from every source. Shown in Profile → Activity and in the admin's top launch errors.
- **Remote launch**: an SSE stream from the app when "Allow remote control" is on; `POST /api/v1/profiles/:id/launch|stop`; `GET /api/v1/devices`.
- **Webhooks**: HMAC-signed, SSRF-guarded (checked again at send time), 3 tries, switched off after 20 failures in a row, 50 deliveries kept.

Not done:
- a Postman collection (import the OpenAPI instead)
- the remote hub across several server processes (it's in memory)
- a webhook queue (P6)

### 5.1 Cloud REST API with API keys ❌ (5 d)

- **Schema:** `ApiKey { id, ownerId, name, prefix, hash (sha256), scopes[], lastUsedAt, createdBy, expiresAt? }`. Shown once on creation; scopes `profiles:read`, `profiles:write`, `proxies:*`, `groups:*`, `launch`.
- **Base path:** `/api/v1/*` with `Authorization: Bearer dl_live_…`. Same services and plan limits as the app, workspace = the key's owner.
- **Rate limits:** per key (e.g. 60/min Solo, 300/min Team).
- **Endpoints:**
  - profiles CRUD, clone, bulk create
  - groups, tags, saved proxies CRUD, proxy check
  - snapshots list
  - `launch` / `stop` (see 5.6)
  - account usage
- **Docs:**
  - OpenAPI 3 spec generated from the zod schemas
  - `/docs/api` page on the website
  - Postman collection
- **Portal:** Account → API keys (Owner/Admin); audit `apikey.create/revoke`.

### 5.2 Local API: create / edit / delete ❌ (2 d)

- Extend `127.0.0.1:17900` with `POST/PATCH/DELETE /api/v1/profiles`, groups and proxies.
- The desktop app forwards these to the backend with the signed-in session, so the Local API keeps working without a cloud key.

### 5.3 Headless ❌ (1 d)

- Local and cloud launch option `headless: true` → `--headless=new`, no start page, automation endpoint only.
- Locks and bandwidth still apply; visible in the app as "running (headless)".

### 5.4 DiceFox automation ❌ (2 d)

- Firefox's WebDriver BiDi: launch with `--remote-debugging-port=0` and read the BiDi WebSocket. Return `bidi_endpoint` to the Local API.
- Puppeteer (`protocol: "webDriverBiDi"`) and Selenium 4 BiDi can drive it. Playwright can't (it needs its own patched Firefox) — documented.

### 5.5 Automation logs and error reports ❌ (2 d)

- `LaunchEvent { profileId, deviceId, source: app|local-api|cloud-api|schedule, result, error, durationMs, createdAt }` sent by the desktop app after every launch/stop.
- **Portal:** Profile → Activity.
- **Admin:** top launch errors (proxy failures, missing engine) to spot product issues.

### 5.6 Remote launch ❌ (3 d)

- Desktop apps keep a server-sent-events channel open (`GET /api/devices/stream`) when "Allow remote control" is on in Settings.
- Cloud API `POST /api/v1/profiles/:id/launch { deviceId? }` sends the command to that computer (or the last one used). The automation endpoint stays bound to 127.0.0.1 on that computer.
- So remote launch is for opening and closing profiles; automation must run on that machine (or via a tunnel the customer sets up). Documented clearly.

### 5.7 Webhooks ❌ (2 d)

- `Webhook { ownerId, url, secret, events[], active }`.
- **Events:**
  - profile.created / deleted
  - profile.opened / closed
  - launch.failed
  - proxy.ip_changed
  - snapshot.created
  - invoice.paid
- Delivery with HMAC-SHA256 signature header, 3 retries with backoff, delivery log (last 50) in the portal.
- Started in-process; a queue (5.8 / P6) later.

---

## P6 — Automation workloads (15–25 d) — ✅ done 2026-12-02

Done:
- **Server**: Flow, Run, Task and Schedule. Tasks are claimed by computers (atomically, respecting group access); `/api/tasks` is desktop only. Schedules use time-zone-aware times or intervals, are ticked every 30 s, and tasks nobody took within 30 min are marked missed. The `run.finished` webhook fires when a run ends, and v1 has `/runs`, `/flows` and `/schedules` (permission `launch`).
- **Desktop worker**: Settings / Automation, a per-computer limit on profiles at once, no new tasks under 1.5 GB of free memory, cancel checks during runs, PIN profiles explained.
- **Flow runner** (CDP pipe, a new tab, real mouse and key events with human-like timing) and the **recorder** (clicks, typing, pages; passwords become `{{password}}`).
- **Scripts**: a local folder only; Node in Electron with `--permission` (only the scripts folder is readable or writable, no child processes); a time limit; `DICELOGIN_RESULT`.
- **UI**: the Automation page (Runs, Flows with editor and recorder, Schedules, Scripts) and Profiles → Run….
- **E2E**: a real Chrome runs a flow (type, click, read, if, repeat, screenshot), the recorder output, and a script inside its sandbox and time limit.

Not done: flows in DiceFox (Firefox) profiles; per-profile variables from a CSV file (the API takes `params.vars`).

### 6.1 Task queue and worker (4 d)

- **Desktop side** (the browsers run there): a local queue that runs tasks against profiles with a concurrency limit (e.g. 3 at a time, CPU/RAM aware from P7).
- Tasks come from schedules, bulk runs or the cloud API.
- **Table:** `Task { id, ownerId, profileId, kind: "open"|"close"|"script"|"flow", payload, runAt, status, attempts, deviceId, result, log }`.

### 6.2 Bulk runs (2 d)

- "Run on selected profiles" — open N profiles one after another (or a few at a time), run a script or flow, close, and report per profile.

### 6.3 Scheduling ✅ (3 d)

- Per profile or group: "Open every day at 09:00 and close at 09:20", "Run flow X every 6 hours".
- Stored on the server and executed by the chosen computer when DiceLogin is running there. Missed runs are shown, not silently skipped.

### 6.4 Scripts (2 d)

- Upload a Node script (Puppeteer/Playwright) that receives `{ wsEndpoint, profile }`.
- Runs in a separate Node process with a time limit and no access to DiceLogin's own files. Logs are captured.

### 6.5 No-code flow builder (RPA) ✅ (6–12 d)

- A visual list of steps: open URL, wait for element, click, type (with variables per profile), scroll, wait random, screenshot, extract text, if/else on element present, loop over rows.
- Executed with CDP on DiceCore.
- A recorder records clicks and typing in a profile into steps.
- **Acceptable-use guard:** flows run only on sites the user chooses; no CAPTCHA solving; no bundled "account farming" templates.

---

## P7 — Security and monitoring (8–10 d) — ✅ done 2026-12-02

Done:
- **Profile PIN**: bcrypt hash; the server answers 423 until a per-person 8-hour unlock token is sent. Covers open, export, clone, cookies and the sync download. Five wrong PINs lock that person out for 15 minutes; Owner and Admin can reset; the Local API takes a `pin`.
- **Login history and security emails**: new device, password changed or reset, 2FA off, five or more failed sign-ins in 15 minutes. Users can turn the emails off.
- **CPU / RAM per open profile**: Windows process tree; warns when free memory is under 1.5 GB.
- **Usage**: `ProfileSession` built from locks; Account → Usage with chart, tables and CSV.
- **Opt-in error reports**: failed launches, plus renderer, child and main-process crashes; Admin → App errors.
- **Backups runbook**: docs/BACKUPS.md.

Not done:
- "Resources" panel
- native minidumps (Electron `crashReporter`)
- the API-key email (comes with P5)
- logging activity per profile

| # | Feature | Plan | Effort |
|---|---|---|---|
| 7.1 | **Profile PIN / password** ❌ | Optional PIN per profile (hashed). The desktop app and the Local API ask for it before opening or exporting cookies. Owners/Admins can reset it. A team-level guard, not encryption — stated in the UI. | 1.5 d |
| 7.2 | **Login history** 🟡 | `LoginEvent { userId, at, ip, device, client, result: ok|wrong_password|2fa_failed|blocked, twoFactor }`. Shown in Account → Security (last 100). Admin sees it on the user page. | 1 d |
| 7.3 | **Security alerts** ❌ | Email on: new device sign-in, password changed, 2FA turned off, API key created, many failed sign-ins. (Needs working email.) | 1 d |
| 7.4 | **CPU / RAM per profile** ❌ | Desktop polls each running browser's process tree (Windows: `GetProcessMemoryInfo` via PowerShell/wmic or the `pidusage`-style approach on the PID tree) every 5 s. Shows on the profile row and in a "Resources" panel; warns when the PC is low on memory before opening more. | 2 d |
| 7.5 | **Usage statistics** 🟡 | From lock heartbeats + LaunchEvent: time open per profile, opens per day, most-used profiles, per member. Portal → Overview charts; CSV export. | 2 d |
| 7.6 | **Error reports** ❌ | Part of 5.5 + crash reports of the desktop app (Electron `crashReporter` to our endpoint, opt-in). | 1 d |
| 7.7 | **Backups (service side)** — | Ops task: nightly Postgres backups (7 daily, 4 weekly), restore drill documented; object-storage versioning on. | 1 d |

---

## P8 — Browser customization (5–7 d) — ✅ done 2026-12-02

Done:
- `Profile.browserPrefs` (validated JSON), carried by templates, export and duplicate. Edited in New profile → Customize.
- **Chrome**: Preferences keys and the Bookmarks file. DiceLogin's own nodes are tracked in `dicelogin-bookmarks.json` and replaced on every open; the checksum is dropped. Startup uses `--restore-last-session`. The home page opens as the first tab, because `homepage` is a MAC-protected pref.
- **Firefox**: user.js prefs. Bookmarks go into places.sqlite while Firefox is closed, with our own url_hash (checked against Firefox's) and moz_origins. A brand-new profile uses a bookmarks.html import instead, and those bookmarks are replaced on the next open.
- **Start page**: a colour bar.
- **E2E**: Chrome keeps the bookmarks, download folder and cookie setting after it closes; Firefox imports, then updates, its bookmarks.

Not done: theme colour for Firefox (no simple pref).

All of these write files into the profile folder before launch. They are genuine browser settings, so nothing is detectable.

| # | Feature | How |
|---|---|---|
| 8.1 | **Bookmarks** ✅ | Per profile and per template: a list (name, URL, folder). Written to `Default/Bookmarks` (Chrome JSON) / `places.sqlite` (Firefox, via node:sqlite when closed). Synced with P2. |
| 8.2 | **Homepage and startup** ✅ | We have start pages. Add "Continue where I left off" vs "Open start pages" (`session.restore_on_startup`) and a homepage button URL. |
| 8.3 | **Theme / colour per profile** ✅ | Chrome theme colour (`browser.theme.user_color`) + a coloured profile name badge on the start page, so people see which profile window they are in. |
| 8.4 | **Downloads** ✅ | Per profile download folder (`download.default_directory`), "Ask where to save" toggle. |
| 8.5 | **Chrome settings** ✅ | Small list of safe toggles: block third-party cookies, save passwords on/off, translate on/off, notifications default, pop-ups. Written to Preferences. |
| 8.6 | **Multiple engine versions** | Covered by 3.1. |

---

## P9 — Extra protection (experimental) (10–14 d) — ✅ done 2026-12-02

Done:
- `Profile.protection`: off unless set. The seed is made by the server and kept on save; duplicates, templates and files get a new one.
- One script runs in every page, frame (`runImmediately`) and paused worker. Wrapped functions are Proxies, and `Function.prototype.toString` is wrapped too, so they print exactly as the originals.
- **Canvas and WebGL**: seeded low-bit noise, identical for `getImageData` / `toDataURL` / `toBlob` / `convertToBlob` / `readPixels`.
- **Audio**: once per buffer, plus analyser data. **Element sizes**: rects and rect lists.
- **Masked WebGL vendor / renderer** (ANGLE strings per OS); WebGPU hidden when masked.
- **deviceMemory** (pages and workers), plugged-in battery, `NetworkInformation`, speech voices filtered by OS, media device counts before permission.
- **DiceFox**: Firefox's `privacy.fingerprintingProtection`.
- **E2E**: stable per profile, different between profiles, unchanged when off, native `toString`, worker coverage, WebGPU hidden, masked renderer, no globals.

Not done: font measurement limiting, and per-profile seeds for Firefox (it uses its own).

Opt-in per profile, off by default, with the note *"Changes values with page scripts. Most sites won't notice, but careful sites can. For the strongest protection use the upcoming DiceCore build."*

All scripts are injected with `Page.addScriptToEvaluateOnNewDocument` (all frames, `runImmediately`) and, for dedicated/shared workers, `Runtime.evaluate` at attach time. They follow these rules:

- **Seeded per profile:** the stored `canvasNoiseId` etc. become stable seeds, so values don't change between visits (random-each-time noise is itself a red flag).
- **Native-looking functions:** wrapped functions keep `name`, `length` and `toString()` output; no new enumerable properties; getters defined on prototypes like the originals.
- **Small, consistent changes:** e.g. canvas changes a few pixel LSBs deterministically per seed + content hash; the same drawing gives the same result.

| Feature | Technique |
|---|---|
| Canvas noise ✅ | Wrap `toDataURL`, `toBlob`, `getImageData`; deterministic LSB noise from seed. |
| WebGL image noise ✅ | Wrap `readPixels`; same approach. |
| WebGL vendor / renderer ✅ | Wrap `getParameter` for `UNMASKED_VENDOR/RENDERER_WEBGL` with a plausible GPU for the OS. Alternative real option: Chrome `--use-angle=` choice (d3d11 / d3d9 / gl / swiftshader) changes the genuine renderer string. |
| WebGPU ✅ | Match adapter info to the WebGL choice, or hide WebGPU (`navigator.gpu` undefined) when WebGL is masked. |
| AudioContext noise ✅ | Wrap `getChannelData` / `AnalyserNode.getFloatFrequencyData`; tiny seeded noise. |
| ClientRects noise ✅ | Wrap `getBoundingClientRect` / `getClientRects` with sub-pixel seeded offsets. |
| Device memory ✅ | `navigator.deviceMemory` getter (and Client Hint `Sec-CH-Device-Memory` through 3.2 metadata where Chrome exposes it). |
| Battery ✅ | `navigator.getBattery` returns a plausible charging desktop battery, or reject like desktops without a battery. |
| Media device counts ✅ | `enumerateDevices` returns N mics / speakers / cameras with empty labels until permission. |
| Network information ✅ | `navigator.connection` effectiveType / downlink / rtt matching the proxy type. |
| Speech voices ✅ | `speechSynthesis.getVoices()` list matching the OS. |
| Fonts (DiceCore) ❌ | Limit font detection through measurement (`offsetWidth` probes) for a standard OS font list. Hardest to do well; lowest priority. |

**Testing:**

- Unit tests for each wrapper (stable output per seed, native `toString`).
- E2E with the checker page.
- Manual comparison against public fingerprint test sites before each release.

---

## P10 — macOS and Linux (10–15 d) — ✅ code done 2026-12-02 (first run on real Macs / Linux in CI)

Done:
- `electron/platform.ts` holds what differs per system:
  - browser locations, and the choose dialog (.app on macOS)
  - Chrome for Testing platform and program path (win64 / mac-arm64 / mac-x64 / linux64)
  - browser versions (version folder / Info.plist / `--version`; application.ini in Resources on macOS)
  - closing: `taskkill` on Windows, SIGTERM then SIGKILL elsewhere
  - CPU/RAM through `ps`
  - secure storage: Linux `basic_text` counts as not available
- New profiles start with this computer's system, and a warning appears when a profile's desktop system differs from the computer's.
- electron-builder: macOS dmg + zip (arm64, x64; hardened runtime, entitlements; signing and notarization from env), Linux AppImage + deb. `scripts/dist.mjs` builds for the current system.
- Updates: `latest-mac.yml` / `latest-linux.yml`; an unsigned Mac app shows a clear message instead of failing silently.
- CI: macOS and Linux jobs run the real-browser E2E (Linux under xvfb) and build the installers.
- Docs: RELEASING.md covers macOS and Linux.

Not checked yet: everything on real macOS and Linux. The first CI run after a push is the first test. Signing needs the Apple Developer account.

- **Electron already runs on both. Work:**
  - browser paths (Chrome/Firefox/Chrome for Testing per OS)
  - process stop (no `taskkill`; use signals)
  - secure storage (Electron `safeStorage` uses Keychain / libsecret)
  - installer (`.dmg` signed + notarized, `.AppImage` / `.deb`)
  - auto-update per OS
  - CI matrix (macos-latest, ubuntu-latest) for E2E
- **Profile compatibility:** a profile with a Windows UA opened on a Mac is a fingerprint mismatch. Default new profiles to the computer's OS; warn on mismatch.
- **Cost:** Apple Developer account for signing and notarization.

---

## P11 — Long-term projects (separate decisions)

### 11.1 Custom DiceCore build (patched Chromium)

- **What:** our own Chromium with fingerprint values set inside the engine:
  - canvas, WebGL, audio, fonts, screen, memory
  - WebRTC, client hints
  - no automation traces
- No page scripts at all — the professional vendors' approach.
- **Cost:** a dedicated C++ engineer; build infrastructure (Chromium builds need ~16 cores / 64 GB RAM / several hours); rebasing patches every 4 weeks with Chrome releases; Windows/Mac signing. Realistically 3–6 months to first release, then ongoing.
- **Recommendation:** start only after P1–P5 are live and paying customers ask for it.

### 11.2 Cloud phones / mobile environments

- Real Android devices or emulators in a data centre, streamed to the app.
- A different product (device farm, streaming, per-minute billing). Not recommended for now.

---

## Cross-cutting work

| Area | What |
|---|---|
| **Plans and billing** | New limits per plan: sync storage, snapshots kept, API calls/min, scheduled tasks, concurrent automation. Add to `Plan` and the pricing page; enforce server-side. |
| **Infrastructure** | Object storage (R2/S3) for P2; a background job runner for webhooks, cleanups and schedules (start with a simple Postgres-backed job table + `SKIP LOCKED`, no Redis needed); SSE endpoint for device presence. |
| **Security** | Every new endpoint: role checks, workspace scoping, audit entries, rate limits; secrets never in logs; snapshot keys never stored on disk. |
| **Acceptable use** | Keep features framed for managing accounts people are allowed to manage. No CAPTCHA solving, no stolen-cookie marketplaces, no bundled farming flows. The abuse process (already built) covers misuse. |
| **Docs and website** | Each feature ships with a docs page, a changelog entry and an honest feature description (state what is experimental). |
| **Testing** | Backend integration tests for every endpoint; desktop unit tests; real-browser E2E for anything the launcher applies; the checker page as a manual release check. |

---

## Feature-by-feature index

Every item from the comparison list, where it lands:

| Area | Feature | Now | Plan |
|---|---|---|---|
| Profiles | Cloning | ❌ | P1.1 |
| | Templates | ❌ | P1.2 |
| | Bulk creation | ❌ | P1.3 |
| | Bulk editing | 🟡 | P1.4 |
| | Bulk deletion | ✅ | — |
| | Import / export (file) | 🟡 | P2.6 |
| | Transfer | ❌ | P2.5 |
| | Backup / restore | 🟡 | P2.3 |
| | Scheduling | ✅ | P6.3 |
| | Versioning | ❌ | P2.3 (data), P2.4 (settings) |
| | Status management | ✅ | (running / open on another computer) |
| Fingerprint | Canvas | ✅ | P9 (page script; P11 native) |
| | WebGL image, metadata, vendor/renderer | ✅ | P9 (+ ANGLE choice) / P11 |
| | AudioContext | ✅ | P9 |
| | WebGPU | ✅ | P9 |
| | User-agent | ✅ | consistency in P3 |
| | Browser version | ✅ | P3.1 |
| | OS spoofing | 🟡 | P3.2–3.3 |
| | Screen, DPR, color depth | ✅ | P3.4 |
| | CPU cores | ✅ | P3.5 |
| | Device memory | ✅ | P9 |
| | Touch | ✅ | P3.6 |
| | Time zone, geolocation, language, locale | ✅ | (Firefox time zone: P11) |
| | Fonts | ❌ | P3.9 / P9 |
| | Client Hints | ✅ | P3.2 |
| | Media devices | ✅ | P3.8 / P9 |
| | Battery, Network Information | ✅ | P9 |
| | Do Not Track | ✅ | P3.7 |
| | Consistency management | 🟡 | P3.11 |
| Proxy | HTTP/HTTPS/SOCKS5, auth, assignment, pool, bulk import, testing, mapping, geo detection, WebRTC | ✅ | — |
| | SOCKS4 | ✅ | P4.1 |
| | Rotation / change IP | ✅ | P4.2 |
| | Health check detail | ✅ | P4.3 |
| | IP change detection | ✅ | P4.4 |
| | Failover | ✅ | P4.5 |
| | DNS leak | ✅ | P4.6 |
| | IPv6 | ✅ | P4.7 |
| | Connection / bandwidth monitoring | ✅ | P4.8 |
| Storage | Cookie import, storage isolation, persistent sessions | ✅ | — |
| | Cookie export | ❌ | P1.5 |
| | Cookie editing | ❌ | P1.6 |
| | Cookie backup | ❌ | P2 |
| | Automatic clearing | ❌ | P1.7 |
| Automation | Local API, CDP, Puppeteer, Playwright, Selenium | ✅ | — |
| | REST (cloud) API | ✅ | P5.1 |
| | API profile creation/management | ✅ | P5.1–5.2 |
| | WebDriver (DiceFox) | ✅ | P5.4 |
| | Bulk automation, task queue | ✅ | P6.1–6.2 |
| | Scheduled automation | ✅ | P6.3 |
| | Workflow / RPA | ✅ | P6.5 |
| | Webhooks | ✅ | P5.7 |
| | Automation logs, error handling | ✅ | P5.5 |
| | Remote launch | ✅ | P5.6 |
| | Headless | ✅ | P5.3 |
| Team | Roles, permissions, sharing, workspaces, audit, proxy sharing, concurrent access | ✅ | — |
| | Profile ownership | 🟡 | P1 (createdBy shown + "assigned to" field) |
| | Cloud sync | ❌ | P2 |
| Security | Encryption, 2FA, devices, data isolation | ✅ | — |
| | Profile password | ✅ | P7.1 |
| | Login history | ✅ | P7.2 |
| | Security logs / alerts | ✅ | P7.3 |
| | Backup & recovery | ❌ | P2 + P7.7 |
| Customization | Chromium-based, custom UA, start page, extensions | ✅ | — |
| | Custom engine | ❌ | P3.1 (versions), P11 (patched) |
| | Homepage | ✅ | P8.2 |
| | Bookmarks | ✅ | P8.1 |
| | Theme | ✅ | P8.3 |
| | Download settings | ✅ | P8.4 |
| | Browser settings | ✅ | P8.5 |
| | Multiple versions | ❌ | P3.1 |
| Monitoring | Session status, proxy status | ✅ | — |
| | IP change detection | ❌ | P4.4 |
| | Fingerprint inspection | ❌ | P3.10 |
| | Usage statistics | ✅ | P7.5 |
| | CPU / RAM | ✅ | P7.4 |
| | Bandwidth | ❌ | P4.8 |
| | Error reports | 🟡 | P5.5 / P7.6 |
| Advanced | Local storage | ✅ | — |
| | Cloud storage / sync | ❌ | P2 |
| | Migration | ❌ | P2.6 |
| | Multi-OS | ❌ | P10 |
| | Headless | ✅ | P5.3 |
| | Remote management | ✅ | P5.6 |
| | Cloud phone | ❌ | P11.2 |

---

## Suggested first sprint (2 weeks)

1. P1.1 Clone, P1.2 Templates, P1.3 Bulk create, P1.5 Cookie export — quick, visible wins.
2. P3.1 + P3.2 Engine manager + Client Hints — fixes the biggest consistency gap.
3. P4.2 + P4.3 Change IP and rich proxy check.
4. Spike (2 days) for P2: snapshot of cookies + Local Storage + IndexedDB, restore on another Windows user account, to confirm the format before building the full sync.
