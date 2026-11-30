---
title: Browser profiles
description: What a profile keeps separate, and the settings you can change.
section: Basics
order: 2
---

A profile is a separate browser. It has its own cookies, local storage, cache, history, saved sites and extensions. Nothing is shared between two profiles.

## Browser engine

| Engine | Based on | Good for |
|---|---|---|
| DiceCore | Chromium | Most sites; automation with the Local API |
| DiceFox | Firefox | When you want a Firefox browser |

The engine is chosen when you create the profile. DiceCore uses the Google Chrome installed on your computer and DiceFox uses Mozilla Firefox — each profile still gets its own completely separate data.

## Settings

- **User agent** — what the browser reports about itself. DiceLogin fills in a sensible one for the engine and version.
- **Time zone** — *Match the proxy* (the default) looks up where the proxy is every time the profile opens and uses that time zone. Or use this computer's, or choose one. DiceFox (Firefox) always uses the computer's time zone.
- **Location** — what sites get when they ask for your location: *Match the proxy*, *Block*, or this computer's. Sites still have to ask you first.
- **Language** — the main language of the proxy's country, the computer's language, or one you choose like `en-US` or `de-DE`.
- **WebRTC** — choose whether WebRTC can reveal your real IP address. *Protect* is the default and recommended with a proxy.
- **Proxy** — see [Proxies](/docs/proxies).
- **Start pages and accounts** — sites that open when the profile starts.
- **Group, tags and note** — for finding the profile later.

## Opening and closing

Choose **Open** to start a profile, and **Stop** (or close its window) to end it. While a profile is open, it is locked to you: teammates see that it's in use and can't open it at the same time.

## Deleting

Deleted profiles go to the **Trash**, where you can restore them. Deleting from the Trash removes the profile for good.
