---
title: Fingerprint parameters and engine updates
description: Every value a site can read, what DiceLogin sets in each engine, and how fast the engines are updated.
section: Basics
order: 2.5
---

A site recognises a browser by many small values together: the user-agent, the screen, the time zone, the graphics card, how it draws pictures. A profile looks like a real, separate computer when these values **agree with each other and with the proxy**. A value that's made up and doesn't fit the rest is worse than the real one, so DiceLogin changes a value only when it can keep everything consistent.

## What each engine sets

**DiceCore** is Chromium. **DiceFox** is Firefox; on Windows, macOS and Linux, profiles on *Auto* use its [stealth engine](/docs/profiles#dicefoxs-stealth-engine), which sets values inside the browser itself. *Standard DiceFox* is the one used for fixed versions and phone profiles.

| Value | DiceCore | DiceFox stealth | Standard DiceFox |
|---|---|---|---|
| User-agent and `navigator.platform` | The profile's system, real engine version | Same | Same |
| Client Hints (`Sec-CH-UA`, `userAgentData`) | Match the user-agent, full version list | — (Firefox has none) | — |
| Time zone | Proxy's (or chosen) | Proxy's (or chosen) | This computer's |
| Language and `Accept-Language` | Proxy's country (or chosen) | Same | Same |
| Location (geolocation) | Proxy's, blocked, or this computer's | Same | Same |
| WebRTC address | Only through the proxy (*Protect my IP*) | The proxy's | Only through the proxy |
| Screen and pixel ratio | Profile's (or real) | From a real device | This computer's |
| CPU cores | Profile's | Profile's | Can only be lowered |
| Memory size | With Protection | From a real device | Firefox hides it |
| Graphics card (WebGL vendor and renderer) | With Protection: a common one for the system | From a real device, with its WebGL details | Real |
| Canvas, WebGL pictures, audio | With Protection: small steady changes | Firefox's own handling | With Protection: Firefox's resistance |
| Fonts | Real | The fonts of the profile's system | *Standard fonts only* hides fonts you installed |
| Speech voices | With Protection: the system's usual ones | From a real device | Real |
| Cameras and microphones (before a site asks) | With Protection: the number you choose | From a real device | Real |
| TLS / HTTP2 handshake | Real Chrome's | Real Firefox's | Real Firefox's |
| `navigator.webdriver` | `false` | `false` | `false` |

Pages, frames and workers see the same values. Values that are made per profile stay the same on every visit; a duplicated profile gets new ones. One exception: the canvas value of DiceFox's stealth engine changes each time the profile is opened.

The TLS handshake is never faked: DiceCore *is* Chrome and DiceFox *is* Firefox, so their network fingerprint is the real one for the version in the user-agent.

## Engine updates

An old browser version is one of the easiest things for a site to notice, so DiceLogin keeps its engines current on its own:

- **DiceCore** checks for a new stable Chrome soon after DiceLogin starts and then every 12 hours. It uses Google's official Chrome for Testing builds, which come out together with each Chrome stable release, so a new version usually reaches your computer the same day. Security updates to older versions you still use are downloaded too.
- **DiceFox** is updated the same way once it has been used on the computer, and its stealth engine follows each new [Camoucat](https://github.com/daijro/camoucat) release.
- Profiles on **Auto** open in the newest engine the next time they start. Profiles with a fixed version stay on it.
- Engines that haven't been used for 30 days are removed, except the newest one.

DiceLogin asks before it downloads a new main version; fixes to the version you have download by themselves. In **Settings → Browser engines** you can choose fully automatic updates or none in the background.

## Test results

Every change to DiceLogin, and every Monday against the newest Chrome and Firefox, runs real DiceCore and DiceFox browsers on Windows, macOS and Linux and checks what a page, a Worker and a new iframe report: the user-agent and Client Hints, the platform, languages, screen, CPU and memory, the time zone behind a proxy, and that `navigator.webdriver` is off. The results of each run, with the date and every check, are public in the job summaries of [DiceLogin's CI](https://github.com/faiza-soft/dicelogin/actions/workflows/ci.yml), and the test itself is in [`desktop/e2e/launcher.e2e.ts`](https://github.com/faiza-soft/dicelogin/blob/main/desktop/e2e/launcher.e2e.ts). The [monthly fingerprint report](/fingerprint-report) sums them up and adds public test sites.

## Check it yourself

Open the [fingerprint check](/check) inside a profile to see what sites read. Public tests like BrowserLeaks, CreepJS and Pixelscan work too; compare them with the same proxy, because the time zone, language and WebRTC address depend on it.
