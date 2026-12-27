---
title: Import cookies and browser data
description: Move existing sign-ins into a profile.
section: Basics
order: 4
cover: /images/docs-import.jpg
---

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
- **Export** them as JSON (Cookie-Editor), Base64 JSON, `cookies.txt` (Netscape) or Playwright storage state — or **Copy** the same text to paste it somewhere

This works with the profile open or closed. For DiceFox profiles, close the profile before saving changes. Every export and copy is written to your team's audit log.

## Data from another browser folder

You can copy an existing browser profile's data folder into a DiceLogin profile. Close the profile first, then choose the folder to import from. DiceLogin shows what it copied and what it skipped.
