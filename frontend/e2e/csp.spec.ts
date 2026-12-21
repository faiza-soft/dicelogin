import { expect, test } from "@playwright/test";

// The Content-Security-Policy (next.config.ts) must not block anything our own pages use.
const PAGES = [
  "/", "/pricing", "/download", "/blog", "/docs", "/contact", "/login", "/signup", "/check", "/changelog",
  "/account", "/account/billing", "/account/security", "/account/referrals",
  "/admin", "/admin/users", "/admin/billing", "/admin/banners", "/admin/content", "/admin/emails", "/admin/settings",
];

test("nothing on our pages is blocked by the content security policy", async ({ page }) => {
  test.setTimeout(180_000);
  const blocked: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP blocked ${e.violatedDirective}: ${e.blockedURI}`));
  });
  page.on("console", (m) => {
    if (/CSP blocked|Content Security Policy/i.test(m.text())) blocked.push(`${page.url()}: ${m.text()}`);
  });
  const res = await page.goto("/");
  expect(res?.headers()["content-security-policy"]).toContain("script-src 'self'");
  for (const p of PAGES) {
    await page.goto(p, { waitUntil: "load" });
    await page.waitForTimeout(700);
  }
  expect(blocked).toEqual([]);
});

test("a script from another site is blocked", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(
    () =>
      new Promise<string>((done) => {
        const s = document.createElement("script");
        s.src = "https://example.com/x.js";
        document.addEventListener("securitypolicyviolation", (e) => done(e.violatedDirective), { once: true });
        s.onload = () => done("loaded");
        document.head.append(s);
      }),
  );
  expect(result).toMatch(/^script-src/);
});
