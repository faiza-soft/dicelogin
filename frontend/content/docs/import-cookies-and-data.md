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

## Data from another browser folder

You can copy an existing browser profile's data folder into a DiceLogin profile. Close the profile first, then choose the folder to import from. DiceLogin shows what it copied and what it skipped.
