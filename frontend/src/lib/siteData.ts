/** Cache tag on every website fetch of admin-managed data (content, settings, plans, releases) */
export const SITE_DATA_TAG = "site-data";

/** After an admin change: ask the website to drop its cached copy, so the change shows at once (best effort) */
export const refreshWebsite = () => fetch("/refresh-site", { method: "POST" }).catch(() => undefined);
