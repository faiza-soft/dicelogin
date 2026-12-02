# Releasing the desktop app

## One-time setup: where updates come from

The GitHub repository is private, so updates are served from your own HTTPS address (a folder on your server, S3, Cloudflare R2, etc.) — for example `https://downloads.example.com/dicelogin/`. The app only reads from it; nothing secret is stored in the app.

## Every release

1. Raise `"version"` in `desktop/package.json` (e.g. `0.1.0` → `0.2.0`). The app only updates to a **higher** version.
2. Build with the update address:

   ```powershell
   cd desktop
   $env:DICELOGIN_UPDATE_URL = "https://downloads.example.com/dicelogin/"
   $env:NEXT_PUBLIC_API_URL  = "https://api.example.com/api"
   pnpm dist
   ```

3. Upload these three files from `desktop/release/` to that address (same folder, replace `latest.yml`):
   - `latest.yml`
   - `DiceLogin-Setup-<version>.exe`
   - `DiceLogin-Setup-<version>.exe.blockmap`

   Upload the `.exe` and `.blockmap` **before** `latest.yml`, so no app sees the new version before its file exists.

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
- Chrome or Chromium installed as a **snap** or **flatpak** is sandboxed and can't be driven by DiceLogin. Install Google Chrome's `.deb`/`.rpm`, or download a DiceCore engine in Settings → Browser engines.

## What users see

- The app checks 15 seconds after it starts and then every 6 hours (Settings → About → *Check for updates* checks now).
- The new version downloads in the background. A bar says *DiceLogin x.y.z is ready to install* with **Restart now**; otherwise it installs the next time they quit the app.
- Restarting closes open profile browsers first.

## Notes

- A build without `DICELOGIN_UPDATE_URL` has updates turned off (Settings shows "Automatic updates aren't set up for this build").
- The Windows installer is not code-signed yet, so Windows SmartScreen warns on first install. Updates install without that prompt.
- Testing the flow without a server: `DICELOGIN_DEV_UPDATE_CONFIG=<path to a dev-app-update.yml>` makes a development build check that config instead.
