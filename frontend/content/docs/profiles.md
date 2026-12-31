---
title: Browser profiles
description: What a profile keeps separate, and the settings you can change.
section: Basics
order: 2
cover: /images/docs-profiles.jpg
---

A profile is a separate browser. It has its own cookies, local storage, cache, history, saved sites and extensions. Nothing is shared between two profiles.

## Browser engine

| Engine | Based on | Good for |
|---|---|---|
| DiceCore | Chromium | Most sites; automation with the Local API |
| DiceFox | Firefox | When you want a Firefox browser |

The engine is chosen when you create the profile. DiceCore is a Chromium engine and DiceFox a Firefox engine. DiceLogin downloads both itself and keeps them up to date; each profile still gets its own completely separate data. Leave the version on **Auto** to always use the newest, or pick a fixed version.

### Browser versions (DiceCore engines)

A profile on **Auto** uses the newest DiceCore engine on the computer it opens on; if there is none yet, DiceLogin downloads the stable one first. Engines are kept up to date in the background. To use the Chrome installed on the computer instead, turn on *Use the Chrome and Firefox installed on this computer* in **Settings → Browser engines**. To run an exact version, download it in **Settings → Browser engines** (official Chrome for Testing builds from Google) and pick it in the profile's *Version*. The user-agent always shows the version that really runs, so they never disagree.

> A profile opened once with a newer Chrome can't go back to an older one — Chrome refuses older versions of its data.

### DiceFox's stealth engine

A Windows, macOS or Linux DiceFox profile on **Auto** opens in DiceFox's stealth engine. It's a Firefox that sets the fingerprint inside the browser itself, not with scripts a site could find:

- the time zone, place and language that match the proxy
- the screen, the CPU cores, the graphics card (with the WebGL details that belong to it), the fonts, the voices, the camera and microphone list
- the address WebRTC shows: the proxy's

Pages, frames and workers all see the same values. The device is drawn from real computers, so its parts belong together, and the profile keeps it every time it opens. It changes only if you change the profile's system, CPU or screen.

The engine is [Camoucat](https://github.com/daijro/camoucat), an open-source Firefox (MPL-2.0). It's about 1.3 GB, because it brings the fonts of all three systems. It downloads the first time a profile needs it; until it's ready, profiles open in the standard DiceFox. Profiles with a fixed version, and Android and iOS profiles, use the standard DiceFox. To always use the standard one, turn off *Stealth DiceFox engine* in **Settings → Browser engines**.

## Device

*Device* sets what sites can read about the hardware: screen size and pixel ratio, CPU cores, Do Not Track, and whether sites may ask for the camera and microphone. *Real* keeps this computer's values. The user-agent, `navigator.platform` and Client Hints always agree with the operating system you choose. On the standard DiceFox the screen can't change; *Standard fonts only* hides fonts you installed yourself. The stealth engine sets both.

### Android and iOS profiles

Sites show these profiles their mobile version. In DiceCore the page is shown as a phone in the middle of the window, under a bar with its size, and pages get a phone's screen, pixel ratio and touch. Mouse clicks work as taps, and the mouse wheel still scrolls. *Real* means the usual size for that kind of phone; pick *Choose* for another size. The window opens large enough for the whole phone; on a small screen its bottom is cut off. These profiles have no developer tools (F12).

Profiles opened for automation (Local API, cloud API) open in a narrow, tall window instead; the page is drawn larger or smaller to fill it.

To open one as an ordinary window instead, turn *Mobile view* off under *Device*. Sites still get the phone's user-agent (and touch, in DiceCore), but this computer's screen (or the size you choose), so many show their desktop version.

DiceFox shows the phone the same way, with Firefox's own bar above it, on the DiceFox that DiceLogin downloads (a Firefox you chose yourself gets a narrow window instead). Its pixel ratio is a whole number (Android's 2.625 becomes 3), and new tabs open blank, because Firefox's New Tab page is made for a computer.

It's still a desktop browser that presents itself as a phone, so careful sites can notice. In DiceFox, sites may still see this computer's screen size.

Check any profile with the [fingerprint check](/check) — open it inside the profile.

## Settings

- **User agent** — what the browser reports about itself. DiceLogin fills in a sensible one for the engine and version.
- **Time zone** — *Match the proxy* (the default) looks up where the proxy is every time the profile opens and uses that time zone. Or use this computer's, or choose one. The standard DiceFox (Firefox) always uses the computer's time zone; its stealth engine follows this setting.
- **Location** — what sites get when they ask for your location: *Match the proxy*, *Block*, or this computer's. Sites still have to ask you first.
- **Language** — the main language of the proxy's country, the computer's language, or one you choose like `en-US` or `de-DE`.
- **WebRTC** — choose whether WebRTC can reveal your real IP address. *Protect* is the default and recommended with a proxy.
- **Proxy** — see [Proxies](/docs/proxies).
- **Start pages and accounts** — sites that open when the profile starts.
- **Group, tags and note** — for finding the profile later.

## Protection (experimental)

New DiceCore profiles start with **Protection** on; you can turn it off. DiceFox profiles, templates and profiles you already have stay as they are, and profiles made through the API have it only when you ask for it. When it is on:

- **DiceCore** changes values that sites use to recognise a computer:
  - drawings (canvas)
  - processed sound (audio)
  - measured element sizes
  - optionally: WebGL pictures read back by the site (off at first, because some sites notice this change), the graphics card name (a common one for the profile's system, with WebGPU hidden so the two can't disagree), memory size, battery, connection type, speech voices, and how many cameras and microphones a site sees before asking.
- **DiceFox** turns on Firefox's own fingerprinting protection instead.

Each profile gets its own values. They stay the same on every visit, because values that change every time are a warning sign in themselves. A duplicated profile gets new values of its own.

These changes are made with page scripts, before any site code runs, in every tab, frame and worker. Most sites won't notice, but careful sites can. Leave profiles that already work well as they are.

## Customize

The **Customize** part of a profile sets up the browser the way a person would by hand. These are the browser's own settings, so sites see nothing unusual.

- **Bookmarks.** Shown on the bookmarks bar, optionally in folders. DiceLogin updates them every time the profile opens. Bookmarks you add in the browser yourself are kept. In DiceFox, bookmarks you add inside a DiceLogin folder are replaced the next time the profile opens.
- **When it opens.** *Start pages* opens the DiceLogin start page and the profile's pages. *Continue where I left off* reopens the tabs from last time.
- **Home page.** DiceFox uses it for the Home button. In DiceCore it opens as the first start page, because Chrome locks its Home button setting.
- **Colour.** Colours the DiceCore browser and the start page, so you can tell profile windows apart.
- **Downloads.** A download folder for the profile, and whether to ask where to save each file. The folder is created when the profile opens. If its drive doesn't exist on a computer, that computer uses the usual Downloads folder.
- **Third-party cookies, notifications, pop-ups, saving passwords, translation.**

## Opening and closing

Choose **Open** to start a profile, and **Stop** (or close its window) to end it. While a profile is open, it is locked to you: teammates see that it's in use and can't open it at the same time.

Next to **Running**, the Profiles list shows how much of the computer the profile's browser uses: CPU (share of the whole computer) and memory, for the browser and all its tabs together. If the computer has less than 1.5 GB of memory free when you open another profile, DiceLogin warns you.

A profile with a lock icon has a PIN — see [Profile PIN](/docs/team#profile-pin).

## Quick profile

**Quick profile** (top of the profile list) opens a temporary browser with one click. When you close it, its cookies, history and saved sites are deleted for good: it doesn't go to the Trash and is never saved to the cloud. Files you downloaded stay in your Downloads folder.

The arrow next to the button sets the browser, a saved proxy and a start page. DiceLogin remembers them on this computer. Without a proxy, sites see your real IP address. A quick profile counts as one of your plan's profiles while it's open.

## Status and favourites

- **Status** says where a profile is: *New*, *Active*, *Warm-up* or *Banned*. Click it in the list to change it, or select many profiles and choose **Group, status & tags**. Filter the list by status at the top.
- The list of statuses is yours: **Edit statuses…** in the same menu adds, renames, recolours or deletes them (owner and admins). Everyone in the team sees the same list.
- **Favourites** — click the star next to a name. Starred profiles come first in the list, and the *Favourites* tab shows only them. Your stars are your own; teammates have theirs.

## Many profiles at once

- **Duplicate** (⋯ → Duplicate) copies a profile's settings into up to 50 new profiles. Imported cookies are copied only if you tick the box.
- **Templates** — ⋯ → *Save as template*, or *Save these settings as a template* on the profile form. New profiles can *Start from* a template. Templates never keep cookies or passwords.
- **Create many** (top of the profile list) makes up to 500 profiles from a template, with numbered names like `Shop {n}`, and hands out one proxy to each — from your Proxies list or a pasted list.
- **Edit settings** (select profiles first) changes proxy, time zone, location, language, WebRTC, extra protection, start pages, notes or *When closed* for all of them. Turning extra protection on or off changes a profile's fingerprint the next time it opens. Everything you leave on *Keep as it is* stays.

## Windows and the synchronizer

With profiles open, **Windows** (top of the profile list) has:

- **Arrange** — *Side by side* gives every open window its own part of the screen the DiceLogin window is on; *Stacked* lays them over each other, each a little further down.
- **Synchronizer** — choose a **main** window and the ones that **follow** it, then **Start**. Clicks, scrolling, typing, keys, and addresses you go to (typed in the address bar, back and forward) in the main window are done in the others, in the tab each of them shows. Arrange the windows side by side first: a click lands on the same place relative to each page, so pages should look alike. Stop it in the same place; it also stops when the main window closes.

Sites can't see the synchronizer: what the followers get is ordinary input, and the main window's pages can't see what listens to them. Both work with DiceCore and DiceFox profiles, and they can be mixed: a DiceCore main window can lead DiceFox windows and the other way round. DiceFox needs the Firefox engine DiceLogin downloads; a Firefox you chose yourself in **Settings → Browser engines** can't be arranged or synchronized.

## When the profile closes

*Privacy → When closed* can clear the cache, the cookies (signs you out of sites), or everything each time the profile closes. Imported cookies are added again the next time it opens.

## Disk space

Each profile keeps about 100 MB of page files (pictures, scripts) at most; the browser drops the oldest by itself. To free more, click **Clear cache** at the top of the app (it shows how much there is, on every page), or select profiles on the Profiles page and choose **Clear cache**. Only the cache goes: cookies, sign-ins, history and sites' own data stay. Open profiles are left alone. Sites load a little slower the next time, because they download their files again. DiceLogin warns you when the drive has less than 5 GB free.

## Deleting

Deleted profiles go to the **Trash**, where you can restore them. Deleting from the Trash removes the profile for good. Its browser data on the computer you delete it from goes too; a profile that is only in the Trash keeps it.
