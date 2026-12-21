---
title: Cloud sync and backups
description: Open a profile on any of your team's computers and still be signed in.
section: Teams
order: 6.5
cover: /images/docs-cloud-sync.jpg
---

When a profile closes, DiceLogin saves its sign-ins and site data to the cloud. When anyone in your team opens it on another computer, that copy comes down first — so the profile opens signed in, wherever it opens.

## What travels

| Included | Not included |
|---|---|
| Cookies (sign-ins) | Cache (rebuilt by the browser) |
| Local storage, session storage, IndexedDB | Passwords saved inside the browser — use the profile's **Accounts** instead |
| Extension storage | Downloads |
| Bookmarks and history | |

## Private by design

Everything is **encrypted on your computer** with your team's own key before it is uploaded. Our servers only ever hold scrambled data.

## How it works

1. You open a profile. If the cloud has a newer copy, DiceLogin downloads it, checks it, and puts it in place.
2. You work as usual.
3. You close the profile. DiceLogin saves it back, then frees the profile for your teammates.

If a save couldn't finish (for example, no internet), DiceLogin tries again the next time the profile opens here.

## Backups

Open **⋯ → Cloud backups** to see recent saves (time, computer, person, size).

- **Back up now** makes a backup that is kept until you delete it.
- **Restore** makes an older copy the current one — the profile opens with it next time, on any computer.
- Automatic saves are kept per your plan; older ones are removed.

## Turning it off

*Privacy → Cloud sync → Only on this computer* keeps a profile's data on one computer. Profiles set to clear cookies when closed aren't synced.

## Storage

Every plan includes cloud storage for the whole team, the Free plan included (500 MB); it's shown in **Cloud backups**, and [Pricing](/pricing) lists how much each plan gets. During the launch offer every account gets the largest plan's storage.

## Moving profiles between accounts

**Export** (select profiles, or ⋯ → *Export to file*) saves settings, proxies and account passwords — and optionally imported cookies — into a password-protected `.dicelogin` file. **Import** at the top of the profile list adds them to the team you're working in.

## History

**⋯ → History** lists every change to a profile's settings. *Restore* puts earlier settings back; cookies and browsing data stay as they are.
