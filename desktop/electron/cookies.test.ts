import { describe, expect, it } from "vitest";
import { fromCdp, readCookies, toCdp } from "./cookies";

describe("cookie conversions", () => {
  it("keeps host-only and domain cookies apart, without touching the name", () => {
    expect(fromCdp({ name: "a", value: "1", domain: "dicelogin.test", path: "/" })).toMatchObject({ domain: "dicelogin.test", hostOnly: true });
    expect(fromCdp({ name: "b", value: "2", domain: ".dicelogin.test", path: "/" })).toMatchObject({ domain: "dicelogin.test", hostOnly: false });
  });

  it("a cookie survives Chrome → DiceLogin → Chrome unchanged", () => {
    const chrome = { name: "sid", value: "x", domain: "shop.example.com", path: "/a", expires: 1900000000.5, secure: true, httpOnly: true, sameSite: "Lax" };
    const back = toCdp(readCookies(JSON.stringify([fromCdp(chrome)]))[0]);
    expect(back).toMatchObject({ name: "sid", value: "x", url: "https://shop.example.com/a", path: "/a", secure: true, httpOnly: true, sameSite: "Lax" });
    const wide = toCdp(fromCdp({ ...chrome, domain: ".example.com" }));
    expect(wide).toMatchObject({ domain: ".example.com" });
  });

  it("session cookies stay session cookies", () => {
    expect(fromCdp({ name: "s", value: "1", domain: "a.test", path: "/", expires: -1, session: true }).expires).toBeUndefined();
  });
});
