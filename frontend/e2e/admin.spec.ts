import { expect, test, type APIRequestContext } from "@playwright/test";
import { ADMIN, API, apiAs, newCustomer, settled, uid } from "./helpers";

// The admin area end to end, the way staff use it: the pages, the dialogs and what the server keeps.

let admin: APIRequestContext;
test.beforeAll(async () => {
  admin = await apiAs(ADMIN.email, ADMIN.password);
});
test.afterAll(async () => {
  await admin.dispose();
});

test("dashboard and sidebar", async ({ page }) => {
  await page.goto("/admin");
  await settled(page);
  await expect(page.getByText("Waiting for staff")).toBeVisible();
  for (const name of ["Users", "Support tickets", "Emails", "Billing", "Sales", "Plans", "Admin log"]) {
    await expect(page.getByRole("link", { name, exact: false }).first()).toBeVisible();
  }
});

test("users: search, open, export CSV", async ({ page }) => {
  const c = await newCustomer(admin, "find");
  await page.goto("/admin/users");
  await settled(page);
  await page.getByLabel("Search").fill(c.email);
  await page.getByLabel("Search").press("Enter");
  await expect(page.getByText(c.email).filter({ visible: true })).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^dicelogin-users-\d{4}-\d{2}-\d{2}\.csv$/);
  const text = await (await download.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString("utf8"));
  const lines = text.replace(/^﻿/, "").trim().split("\r\n");
  expect(lines[0]).toBe("id,email,role,verified,blocked,two_step,profiles,plan,joined");
  expect(lines).toHaveLength(2); // the search is part of the export
  expect(lines[1]).toContain(c.email);

  await page.getByText(c.email).filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: c.email })).toBeVisible();
  await page.getByRole("button", { name: "Send email" }).click();
  await expect(page.getByRole("dialog")).toContainText(`Email ${c.email}`);
  await page.getByRole("button", { name: "Cancel" }).click();
  await c.api.dispose();
});

test("tickets: assign, saved reply, answer", async ({ page }) => {
  const c = await newCustomer(admin, "ticket");
  const subject = `Profile won't start ${uid()}`;
  const made = await c.api.post(`${API}/support/tickets`, { data: { subject, category: "technical", body: "It shows an error when I open it." } });
  expect(made.ok()).toBeTruthy();

  await page.goto("/admin/tickets?status=&assigned=none");
  await settled(page);
  await expect(page.getByText(subject).filter({ visible: true })).toBeVisible();
  await page.getByText(subject).filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: subject })).toBeVisible();

  await page.getByLabel("Assigned to").selectOption({ label: `${ADMIN.email} (you)` });
  await expect(page.getByLabel("Assigned to")).toHaveValue(/.+/);

  const title = `Fixed ${uid()}`;
  await page.getByRole("button", { name: "Saved replies" }).click();
  await page.getByRole("menuitem", { name: "New saved reply" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Name").fill(title);
  await dlg.getByLabel("Reply").fill("Hi {{name}}, ticket {{number}} is fixed now.");
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(dlg).toBeHidden();
  // saving the reply must not send anything to the customer
  await expect(page.getByText("is fixed now")).toHaveCount(0);

  await page.getByRole("button", { name: "Saved replies" }).click();
  await page.getByRole("menuitem", { name: title }).click();
  await expect(page.getByPlaceholder("Reply to the customer")).toHaveValue(/^Hi Ticket, ticket #\d+ is fixed now\.$/);
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.locator("main").getByText(/ticket #\d+ is fixed now/)).toBeVisible();

  const mine = await (await c.api.get(`${API}/support/tickets`)).json();
  expect(mine.items[0]).toMatchObject({ subject, status: "pending" });
  await c.api.dispose();
});

test("abuse report: block from the report", async ({ page, request }) => {
  const c = await newCustomer(admin, "spammer");
  const sent = await request.post(`${API}/public/abuse`, {
    data: { reporterEmail: "victim@e2e.test", targetEmail: c.email, category: "spam", details: `Spam from many profiles every day ${uid()}` },
  });
  expect(sent.ok()).toBeTruthy();

  await page.goto("/admin/abuse?status=new");
  await settled(page);
  const report = page.locator("li").filter({ hasText: c.email });
  await report.getByRole("button", { name: "Block account" }).click();
  const dlg = page.getByRole("dialog");
  await expect(dlg.getByRole("textbox")).toHaveValue(/^Abuse report #\w{6} \(Spam\)$/);
  await dlg.getByRole("button", { name: "Block" }).click();
  await expect(page.getByText(`${c.email} is blocked and the report is resolved.`)).toBeVisible();

  const user = await (await admin.get(`${API}/admin/users/${c.id}`)).json();
  expect(user.user.suspendedAt).toBeTruthy();
  const resolved = await (await admin.get(`${API}/admin/system/abuse?status=resolved&perPage=100`)).json();
  expect(resolved.items.some((r: { targetEmail: string }) => r.targetEmail === c.email)).toBeTruthy();
  await admin.post(`${API}/admin/users/${c.id}/unblock`);
  await c.api.dispose();
});

test("emails: write, count, preview, save and delete a draft", async ({ page }) => {
  const subject = `News ${uid()}`;
  await page.goto("/admin/emails");
  await settled(page);
  await page.getByRole("button", { name: "New email" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Subject").fill(subject);
  await dlg.getByLabel("Email", { exact: true }).fill("Hi {{name}},\n\nWe added saved replies. See https://dicelogin.com/changelog");
  await expect(dlg.getByText(/\d+ (people|person) would get it/)).toBeVisible();
  await dlg.getByRole("button", { name: "Preview" }).click();
  await expect(dlg.frameLocator("iframe").getByText("Hi Jane,")).toBeVisible();
  await expect(dlg.frameLocator("iframe").getByRole("link", { name: "Unsubscribe" })).toBeVisible();
  await dlg.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await dlg.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").filter({ hasText: "Delete this draft?" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Draft deleted.")).toBeVisible();
  await expect(page.getByText(subject).filter({ visible: true })).toHaveCount(0);
});

test("plans: the editor opens on every tab", async ({ page }) => {
  await page.goto("/admin/plans");
  await settled(page);
  await page.getByRole("button", { name: "Actions for Business", exact: true }).filter({ visible: true }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const dlg = page.getByRole("dialog");
  for (const tab of ["Size and limits", "Features", "Display", "Price"]) {
    await dlg.getByRole("tab", { name: tab }).click();
    await expect(dlg.getByRole("tab", { name: tab })).toHaveAttribute("aria-selected", "true");
  }
  await dlg.getByRole("button", { name: "Cancel" }).click();
  await expect(dlg).toBeHidden();
});

test("sales: a Custom plan request from the website reaches Sales", async ({ page }) => {
  const company = `Agency ${uid()}`;
  await page.goto("/contact?plan=custom&profiles=6000&members=40#custom");
  await page.getByLabel("Your email").fill(`buyer-${uid()}@e2e.test`);
  await page.getByLabel("Company (optional)").fill(company);
  await expect(page.getByLabel("Profiles you need")).toHaveValue("6000");
  await page.getByRole("button", { name: "Ask for a price" }).click();
  await expect(page.getByText("We usually answer within one business day with a price")).toBeVisible();

  await page.goto("/admin/sales");
  await settled(page);
  await expect(page.getByText(company).filter({ visible: true })).toBeVisible();
  await page.locator("tr, li").filter({ hasText: company, visible: true }).getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("dialog")).toContainText("6,000");
});

test("referrals: the page, and credit added by hand reaches the customer", async ({ page }) => {
  await page.goto("/admin/referrals");
  await settled(page);
  await expect(page.getByText("Joined with a link", { exact: true })).toBeVisible();
  await expect(page.getByText("Referrals are on")).toBeVisible();

  const c = await newCustomer(admin, "credit");
  await page.goto(`/admin/users/${c.id}`);
  await settled(page);
  await page.getByRole("button", { name: "Change credit" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Amount in dollars").fill("4.50");
  await dlg.getByLabel("Why (they see this)").fill(`Sorry for the outage ${uid()}`);
  await dlg.getByRole("button", { name: "Add $4.50" }).click();
  await expect(page.getByText("Credit changed.")).toBeVisible();
  await expect(page.getByText("$4.50 ready to use")).toBeVisible();

  const mine = await (await c.api.get(`${API}/billing/referrals`)).json();
  expect(mine.balance.available).toBe(450);
  expect(mine.history[0].kind).toBe("manual");
  await c.api.dispose();
});

test("payment gateways: the Cryptomus card and the gateway payments list", async ({ page }) => {
  await page.goto("/admin/billing?tab=gateways");
  await settled(page);
  const card = page.locator("section").filter({ hasText: "Cryptomus" });
  await expect(card.getByLabel("Merchant ID")).toBeVisible();
  await expect(card.getByLabel("Payment API key")).toBeVisible();
  await expect(card.locator("input[readonly]")).toHaveValue(/\/public\/payments\/cryptomus\/webhook$/);
  // nothing saved yet: it can't be turned on or tested
  await expect(card.getByRole("button", { name: "Turn on" })).toBeDisabled();
  await expect(card.getByRole("button", { name: "Test connection" })).toBeDisabled();
  // the key is never sent back
  const list = await (await admin.get(`${API}/admin/billing/gateways`)).json();
  expect(list.gateways[0]).toMatchObject({ id: "cryptomus", enabled: false });

  await page.getByRole("tab", { name: "Gateway payments" }).click();
  await settled(page);
  await expect(page.getByText("No gateway payments").filter({ visible: true })).toBeVisible();
});

test("extra limits: unlimited everything for one account, then removed", async ({ page }) => {
  const c = await newCustomer(admin, "grant");
  await page.goto(`/admin/users/${c.id}`);
  await settled(page);
  await page.getByRole("button", { name: "Give extra limits" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByRole("button", { name: "Unlimited everything" }).click();
  await dlg.getByLabel("Why (staff only)").fill(`Partner ${uid()}`);
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Extra limits saved.")).toBeVisible();
  await expect(page.getByText("No end date")).toBeVisible();

  const billing = await (await c.api.get(`${API}/billing`)).json();
  expect(billing.plan.profileLimit).toBe(1_000_000);
  expect(billing.grant.until).toBeNull();

  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Extra limits removed.")).toBeVisible();
  expect((await (await c.api.get(`${API}/billing`)).json()).grant).toBeNull();
  await c.api.dispose();
});

test("admin log names what happened", async ({ page }) => {
  await page.goto("/admin/log");
  await settled(page);
  await expect(page.getByText("Blocked").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Exported users:").filter({ visible: true }).first()).toBeVisible();
});
