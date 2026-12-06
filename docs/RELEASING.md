# Releasing the desktop app

## Where installers and updates live

The API keeps them in its storage volume and serves them at `https://api.dicelogin.com/api/downloads/<file>`. That address is also the update address built into the app — nothing else to set up, and nothing secret is stored in the app.

## Every release — automatic (GitHub Actions)

```bash
git tag v0.2.0          # higher than the last version: the app only updates to a higher one
git push origin v0.2.0
```

The **Release** workflow ([.github/workflows/release.yml](../.github/workflows/release.yml)) then:

1. checks the release token, then sets that version in `desktop/package.json` for the build (no commit needed);
2. builds on three machines at once: Windows (`.exe`), macOS (`.dmg` and `.zip` for Apple silicon and Intel) and Linux (`.AppImage` and `.deb`);
3. uploads each system's files to the API, its `latest*.yml` last;
4. lists the release with a download link for each system that was built, and the tag's message as its notes (`git tag -a v0.2.0 -m "What's new"`).

The website's download page offers the right file for each visitor's computer at once, and installed apps update within 6 hours. If one system fails, the others are still listed; run the workflow again for the same version to add it. The files are also kept for 30 days in the run's artifacts. You can also start it in **Actions → Release → Run workflow** with a version and notes.

The Mac app is unsigned until the Apple secrets below are set: people open it the first time with **System Settings → Privacy & Security → Open Anyway**, and the app tells them to download new versions from the website instead of updating itself.

### One-time setup

1. Make a token: `openssl rand -base64 48` (32+ characters).
2. **Coolify** → the DiceLogin resource → Environment variables: `RELEASE_TOKEN` = the token (untick **Buildtime**) → **Redeploy**.
3. **GitHub** → the repository → Settings → Secrets and variables → Actions → New repository secret: `DICELOGIN_RELEASE_TOKEN` = the same token.

The workflow checks the token before building and says what's wrong (wrong token, or `RELEASE_TOKEN` not set on the API). Without `RELEASE_TOKEN` the API's `/api/ci` routes are off. Uploads by the workflow show in Admin → Log as *GitHub Actions*. To build for another address, set the repository variables `DICELOGIN_API_URL` and `DICELOGIN_SITE_URL`.

## Every release — by hand

1. Raise `"version"` in `desktop/package.json` (e.g. `0.1.0` → `0.2.0`). The app only updates to a **higher** version.
2. Build with the production addresses:

   ```powershell
   cd desktop
   $env:NEXT_PUBLIC_API_URL  = "https://api.dicelogin.com/api"
   $env:NEXT_PUBLIC_SITE_URL = "https://dicelogin.com"
   $env:DICELOGIN_UPDATE_URL = "https://api.dicelogin.com/api/downloads/"
   pnpm dist
   ```

3. **Admin → Releases → Upload files**: pick these three from `desktop/release/` at once:
   - `DiceLogin-Setup-<version>.exe`
   - `DiceLogin-Setup-<version>.exe.blockmap`
   - `latest.yml`

   They're sent with `latest.yml` last, so no app sees the new version before its installer is there. The version and the installer's link are filled in below.
4. **Add release**. The website's download page offers it within a minute, and installed apps update within 6 hours.

To host the files elsewhere (S3, R2, another server), build with that address as `DICELOGIN_UPDATE_URL`, upload the same files there, and paste the installer's link in **Add release**.

## macOS and Linux

`pnpm dist` builds for the system it runs on, so each one is built on its own system. CI does this on every push: the **macOS** and **Linux** jobs upload the files as artifacts.

| System | Files in `desktop/release/` | Upload for updates |
|---|---|---|
| Windows | `DiceLogin-Setup-<v>.exe` | `latest.yml`, the `.exe`, the `.exe.blockmap` |
| macOS | `DiceLogin-<v>-arm64.dmg`, `DiceLogin-<v>-x64.dmg`, `DiceLogin-<v>-mac-<arch>.zip` | `latest-mac.yml`, both `.zip` files and their `.blockmap` (the app updates from the zip) |
| Linux | `DiceLogin-<v>-x86_64.AppImage`, `DiceLogin-<v>-amd64.deb` | `latest-linux.yml`, the `.AppImage` |

Give people the `.dmg` (macOS) and the `.AppImage` or `.deb` (Linux) to install. As on Windows, upload `latest-*.yml` last.

### macOS signing and notarization

Without them macOS says the app "can't be opened" (people must right-click → Open the first time), and **auto-update doesn't work**, because macOS installs updates only into a signed app.

1. Join the Apple Developer Program ($99 a year).
2. Create a **Developer ID Application** certificate and export it as a `.p12` file with a password.
3. Create an app-specific password for your Apple ID (appleid.apple.com → Sign-In and Security).
4. Add these as GitHub secrets (or environment variables when you build by hand):
   - `MAC_CSC_LINK`: the `.p12` file, base64-encoded
   - `MAC_CSC_KEY_PASSWORD`
   - `APPLE_ID`
   - `APPLE_APP_SPECIFIC_PASSWORD`
   - `APPLE_TEAM_ID`

`scripts/dist.mjs` signs when `CSC_LINK` is set, and notarizes when the Apple variables are set too.

### Linux

- The `.AppImage` updates itself.
- The `.deb` installs DiceLogin like other packages. It can update too, but asks for the administrator password.
- Saved sign-ins use the desktop's keyring (GNOME Keyring or KWallet). Without one, DiceLogin doesn't remember the sign-in rather than store it unprotected.
- No browser needs to be installed: DiceLogin downloads DiceCore (Chrome for Testing) and DiceFox (Firefox from Mozilla) into its own folder and updates them. A Chrome or Chromium installed as a **snap** or **flatpak** can't be used even with "Use installed browsers" turned on.

## What users see

- The app checks 15 seconds after it starts and then every 6 hours (Settings → About → *Check for updates* checks now).
- The new version downloads in the background. A bar says *DiceLogin x.y.z is ready to install* with **Restart now**; otherwise it installs the next time they quit the app.
- Restarting closes open profile browsers first.

## Notes

- A build without `DICELOGIN_UPDATE_URL` has updates turned off (Settings shows "Automatic updates aren't set up for this build").
- The Windows installer is not code-signed yet, so Windows SmartScreen warns on first install. Updates install without that prompt.
- Testing the flow without a server: `DICELOGIN_DEV_UPDATE_CONFIG=<path to a dev-app-update.yml>` makes a development build check that config instead.
