import { expect, request, type APIRequestContext, type Page } from "@playwright/test";

// Shared bits for the admin E2E: the API address, the admin's sign-in, and making test data through the API.

export const API = (process.env.E2E_API_URL || "http://localhost:5000/api").replace(/\/$/, "");
export const ADMIN = {
  email: process.env.E2E_ADMIN_EMAIL || "admin@dicelogin.local",
  password: process.env.E2E_ADMIN_PASSWORD || "Admin12345!Local",
};

/** Something unique for this run, so tests never trip over data from an earlier run */
export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A signed-in API client (cookies, like the website) */
export const apiAs = async (email: string, password: string): Promise<APIRequestContext> => {
  const ctx = await request.newContext();
  const res = await ctx.post(`${API}/auth/login`, { data: { email, password } });
  expect(res.ok(), `sign in as ${email}: ${res.status()} ${await res.text()}`).toBeTruthy();
  return ctx;
};

/** A new customer account made by the admin, already verified; returns its id and a signed-in client */
export const newCustomer = async (admin: APIRequestContext, name = "cust") => {
  const email = `${name}-${uid()}@e2e.test`;
  const password = "E2e-Passw0rd!";
  const res = await admin.post(`${API}/admin/users`, { data: { email, password } });
  expect(res.ok(), `create ${email}: ${res.status()} ${await res.text()}`).toBeTruthy();
  const body = await res.json();
  const id: string = body.user?.id ?? body.id;
  return { id, email, password, api: await apiAs(email, password) };
};

/** No sideways scrolling: a phone would zoom the page out or cut it off */
export const expectNoSideScroll = async (page: Page) => {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(extra, "the page is wider than the screen").toBeLessThanOrEqual(1);
};

/** Wait until the admin page has loaded its data (no spinner in the main area) */
export const settled = async (page: Page) => {
  await expect(page.locator("main")).toBeVisible();
  await expect(page.locator("main .animate-spin")).toHaveCount(0, { timeout: 15_000 });
};
