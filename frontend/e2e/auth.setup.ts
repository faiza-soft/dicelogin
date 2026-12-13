import { expect, test as setup } from "@playwright/test";
import { ADMIN } from "./helpers";

// Sign in once through the real login page; the other tests reuse the session.
setup("admin signs in", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(ADMIN.email);
  await page.getByLabel("Password", { exact: true }).fill(ADMIN.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30_000 });
  await page.goto("/admin");
  await expect(page.getByText("Waiting for staff")).toBeVisible({ timeout: 30_000 });
  await page.context().storageState({ path: "e2e/.auth/admin.json" });
});
