---
title: Import cookies and browser data
description: Move existing sign-ins into a profile.
section: Basics
order: 4
---

## Cookies

Paste or upload cookies when you create or edit a profile. DiceLogin reads the common export formats:

| Format | Comes from |
|---|---|
| JSON list | Cookie-Editor, EditThisCookie, Puppeteer |
| JSON with `cookies` | Playwright storage state |
| `cookies.txt` | Netscape format, many tools |

The cookies are added to the profile the next time it opens. Up to 3,000 cookies per profile.

> Cookies are sign-in keys. Only import cookies for accounts that are yours or that you're allowed to use.

## Data from another browser folder

You can copy an existing browser profile's data folder into a DiceLogin profile. Close the profile first, then choose the folder to import from. DiceLogin shows what it copied and what it skipped.
