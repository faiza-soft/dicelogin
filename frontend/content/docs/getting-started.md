---
title: Getting started
description: Install DiceLogin, sign in and open your first profile.
section: Basics
order: 1
cover: /images/docs-getting-started.jpg
---

## Install

Download the installer for your computer from the [download page](/download) — it picks the right one for you.

**Windows**

1. Run `DiceLogin-Setup-….exe`. If Windows SmartScreen shows a warning, choose **More info → Run anyway**.
2. DiceLogin opens when the installation finishes.

**macOS**

1. Pick the file for your Mac: **Apple silicon** (M1 or later) or **Intel**. Not sure? Apple menu → **About This Mac** shows the chip.
2. Open the `.dmg` and drag **DiceLogin** to **Applications**.
3. Open DiceLogin from Applications. The first time, if macOS says it can't check the app, open **System Settings → Privacy & Security** and choose **Open Anyway**.

**Linux**

- **AppImage** (any distribution): make it executable with `chmod +x DiceLogin-*.AppImage`, then run it. It updates itself.
- **Debian / Ubuntu**: `sudo apt install ./DiceLogin-*-amd64.deb`, then open DiceLogin from your apps.

You don't need to install a browser. DiceLogin downloads its own engines — DiceCore (Chromium) and DiceFox (Firefox) — the first time a profile needs one, and keeps them up to date in the background. You can see them in **Settings → Browser engines**.

## Sign in

Sign in with your DiceLogin account. No account yet? Choose **Sign up**, enter your email, and type the 6-digit code we send you.

> Every sign-in shows up as a device in your account. You can sign out devices you don't recognise from **Account → Devices**.

## Create your first profile

1. Choose **New profile**.
2. Give it a name you'll recognise, like the account or client it's for.
3. Pick the browser engine — **DiceCore** (Chromium) or **DiceFox** (Firefox).
4. Add a proxy if you use one. See [Proxies](/docs/proxies).
5. Save, then choose **Open**.

The profile opens as its own browser window. Sign in to the sites you need — the next time you open the profile, you'll still be signed in.

## What next

- Keep profiles in order with [groups and tags](/docs/groups-and-tags).
- Invite your team: [Team and roles](/docs/team).
- Automate with the [Local API](/docs/local-api).
