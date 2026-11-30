import { describe, expect, it } from "vitest";
import { parseStoreInput } from "./storeUrl";

const UBO_LITE = "ddkjiahejlhfcafbddmgiahcphecmpfh";

describe("parseStoreInput", () => {
  it.each([
    [`https://chromewebstore.google.com/detail/ublock-origin-lite/${UBO_LITE}`, "chromium", UBO_LITE],
    [`https://chromewebstore.google.com/detail/${UBO_LITE}?hl=en`, "chromium", UBO_LITE],
    [`https://chrome.google.com/webstore/detail/ublock-origin-lite/${UBO_LITE}`, "chromium", UBO_LITE],
    [UBO_LITE, "chromium", UBO_LITE],
    ["https://addons.mozilla.org/en-US/firefox/addon/ublock-origin/", "firefox", "ublock-origin"],
    ["https://addons.mozilla.org/firefox/addon/darkreader", "firefox", "darkreader"],
    ["ublock-origin", "firefox", "ublock-origin"],
  ])("%s", (input, engine, storeId) => {
    // a store link decides the browser by itself
    expect(parseStoreInput(input, "chromium")?.storeId ?? parseStoreInput(input, "firefox")?.storeId).toBe(storeId);
    expect((parseStoreInput(input, engine as "chromium" | "firefox"))?.engine).toBe(engine);
  });

  it.each([
    "",
    "https://evil.example/detail/" + UBO_LITE, // only the official stores
    "https://chromewebstore.google.com/detail/no-id-here",
    "not an id",
    "abcd",
  ])("rejects %j for Chrome", (input) => {
    expect(parseStoreInput(input, "chromium")).toBeNull();
  });

  it("rejects a Chrome id typed as a Firefox slug only when it isn't a valid slug", () => {
    expect(parseStoreInput("../etc", "firefox")).toBeNull();
  });
});
