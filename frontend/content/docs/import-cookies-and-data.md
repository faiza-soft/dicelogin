---
title: Import profiles, cookies and browser data
description: Move profiles from AdsPower, Dolphin Anty, GoLogin and other tools, and existing sign-ins into a profile.
section: Basics
order: 4
cover: /images/docs-import.jpg
---

## Profiles from another tool

Moving from AdsPower, Dolphin Anty, GoLogin, Multilogin or another antidetect browser? Export your profile list there as Excel (`.xlsx`), CSV or TXT, then in DiceLogin go to **Profiles → Import → From AdsPower, Dolphin Anty, GoLogin or another tool**.

The first row must name the columns. DiceLogin recognises the usual names each tool uses (`name`, `remark`, `group`, `proxy`, `proxy_host`, `proxy_port`, `domain_name`, `username`, `fakey`, `cookie`, `user_agent` and many more). It reads:

| Column | What it becomes |
|---|---|
| Name, Notes, Group, Tags | The profile's name, notes, group (made if it doesn't exist) and tags |
| OS / System, Browser | Windows, macOS, Linux, Android or iOS; DiceCore, or DiceFox for Firefox-based profiles |
| Proxy (`socks5://user:pass@host:port`, `host:port:user:pass`), or Proxy type / host / port / user / password | The profile's proxy |
| Account site, Login, Password, 2FA key | A saved account, and the site as a start page |
| Start pages, Cookies, User-agent | The same in the profile. Any cookie format below works |

Before importing you see every row, and rows with a problem (like a proxy without a port) are left out with the reason. Everything the file doesn't say — fingerprint, screen, fonts — gets DiceLogin's own settings. Up to 1,000 profiles per file. **Template** saves a CSV with every column, ready to fill in.

Old Excel files (`.xls`) can't be read: save them as `.xlsx` or CSV first.

### Straight from GoLogin or AdsPower

No file needed for these two: in the same Import window, under **Or straight from the app**, pick the tool and press **Load**. The profiles land in the same preview as a file would.

- **GoLogin**: paste an API token (GoLogin → Settings → API). Names, notes, tags, folder, system, user-agent and proxy are read. GoLogin's own proxies can't be taken along.
- **AdsPower**: AdsPower must be open on this computer. Add the API key only if AdsPower's Local API asks for one. Names, notes, group, proxy and the saved account (site, login, password, 2FA key) are read.

Tick **Cookies too** to bring each profile's cookies as well. AdsPower gives them out one profile a second, so a long list takes a while. Nothing is changed in the other tool, and the token isn't kept. For Dolphin Anty, Multilogin and the rest, export a file as above.

## Cookies

Paste or upload cookies when you create or edit a profile. DiceLogin reads the common export formats:

| Format | Comes from |
|---|---|
| JSON list | Cookie-Editor, EditThisCookie, Puppeteer |
| JSON with `cookies` | Playwright storage state |
| Base64 JSON | Either JSON above, written as base64 |
| `cookies.txt` | Netscape format, many tools |

The cookies are added to the profile the next time it opens. Up to 3,000 cookies per profile.

> Cookies are sign-in keys. Only import cookies for accounts that are yours or that you're allowed to use.

## See, edit and export cookies

In the profile list, open **⋯ → Cookies**. You see the profile's cookies on this computer, grouped by site. You can:

- change a value or expiry date, delete one cookie or a whole site, or add a cookie
- **Export** them as JSON (Cookie-Editor), Base64 JSON, `cookies.txt` (Netscape) or Playwright storage state — or **Copy** the same text to paste it somewhere. Search a site first (like `facebook.com`) to export or copy only its cookies: a much shorter list

This works with the profile open or closed. For DiceFox profiles, close the profile before saving changes. Every export and copy is written to your team's audit log.

### Many profiles at once

Select profiles in the list and press **Cookies** in the bar above it.

- **Export** saves one JSON file with each profile's cookies. Type a site (like `facebook.com`) to take only that site's cookies.
- **Import** takes that file back, and each profile gets its own cookies again. Or paste any cookie list (or open a JSON file), and it's added to every selected profile. Cookies they already have stay; one with the same site, path and name is replaced.

A profile with a PIN asks for it. DiceFox profiles must be closed for an import. If a profile can't be read or written, the window says which one and why, and the rest go ahead.

## Data from another browser folder

You can copy an existing browser profile's data folder into a DiceLogin profile. Close the profile first, then choose the folder to import from. DiceLogin shows what it copied and what it skipped.
