import { test } from "@playwright/test";
import { expectNoSideScroll, settled } from "./helpers";

// On a phone, every admin page fits the screen (lists turn into cards).
const PAGES = ["/admin", "/admin/users", "/admin/tickets", "/admin/abuse", "/admin/emails", "/admin/emails?tab=log", "/admin/billing", "/admin/billing?tab=gateways", "/admin/banners", "/admin/sales", "/admin/referrals", "/admin/plans", "/admin/system", "/admin/log"];

for (const path of PAGES) {
  test(`fits a phone: ${path}`, async ({ page }) => {
    await page.goto(path);
    await settled(page);
    await expectNoSideScroll(page);
  });
}
