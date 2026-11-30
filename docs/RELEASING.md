# Releasing the desktop app

## One-time setup: where updates come from

The GitHub repository is private, so updates are served from your own HTTPS address (a folder on your server, S3, Cloudflare R2, etc.) — for example `https://downloads.example.com/dicelogin/`. The app only reads from it; nothing secret is stored in the app.

## Every release

1. Raise `"version"` in `apps/desktop/package.json` (e.g. `0.1.0` → `0.2.0`). The app only updates to a **higher** version.
2. Build with the update address:

   ```powershell
   cd apps/desktop
   $env:DICELOGIN_UPDATE_URL = "https://downloads.example.com/dicelogin/"
   $env:NEXT_PUBLIC_API_URL  = "https://api.example.com/api"
   pnpm dist
   ```

3. Upload these three files from `apps/desktop/release/` to that address (same folder, replace `latest.yml`):
   - `latest.yml`
   - `DiceLogin-Setup-<version>.exe`
   - `DiceLogin-Setup-<version>.exe.blockmap`

   Upload the `.exe` and `.blockmap` **before** `latest.yml`, so no app sees the new version before its file exists.

## What users see

- The app checks 15 seconds after it starts and then every 6 hours (Settings → About → *Check for updates* checks now).
- The new version downloads in the background. A bar says *DiceLogin x.y.z is ready to install* with **Restart now**; otherwise it installs the next time they quit the app.
- Restarting closes open profile browsers first.

## Notes

- A build without `DICELOGIN_UPDATE_URL` has updates turned off (Settings shows "Automatic updates aren't set up for this build").
- The installer is not code-signed yet, so Windows SmartScreen warns on first install. Updates install without that prompt.
- Testing the flow without a server: `DICELOGIN_DEV_UPDATE_CONFIG=<path to a dev-app-update.yml>` makes a development build check that config instead.
