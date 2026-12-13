import { describe, expect, it } from "vitest";
import { addonsPrice, describeSize, extrasProblem, proratedUpgrade } from "./addons.js";

const pro = { name: "Pro", addonProfileStep: 20, addonProfilePrice: 100, addonMemberPrice: 200 };
const free = { name: "Free", addonProfileStep: 20, addonProfilePrice: 0, addonMemberPrice: 0 };

describe("add-on prices", () => {
  it("packs of profiles and members, per month and per year (30% off twelve months)", () => {
    expect(addonsPrice(pro, "month", { profiles: 40, members: 3 })).toBe(2 * 100 + 3 * 200);
    expect(addonsPrice(pro, "year", { profiles: 40, members: 3 })).toBe(Math.round((2 * 100 + 3 * 200) * 8.4));
    expect(addonsPrice(pro, "month", { profiles: 0, members: 0 })).toBe(0);
  });

  it("only whole packs, within the limits, and only where the plan sells them", () => {
    expect(extrasProblem(pro, { profiles: 40, members: 2 })).toBeNull();
    expect(extrasProblem(pro, { profiles: 30, members: 0 })).toMatch(/packs of 20/);
    expect(extrasProblem(pro, { profiles: -20, members: 0 })).toMatch(/Choose/);
    expect(extrasProblem(pro, { profiles: 0, members: 1.5 })).toMatch(/Choose/);
    expect(extrasProblem(pro, { profiles: 200_000, members: 0 })).toMatch(/At most/);
    expect(extrasProblem(free, { profiles: 20, members: 0 })).toMatch(/can't be added/);
    expect(extrasProblem(free, { profiles: 0, members: 1 })).toMatch(/can't be added/);
    expect(extrasProblem(free, { profiles: 0, members: 0 })).toBeNull();
    // a plan with a maximum (Business): past it, a Custom plan
    const business = { name: "Business", addonProfileStep: 50, addonProfilePrice: 100, addonMemberPrice: 200, profileLimit: 150, memberLimit: 3, maxProfiles: 3000, maxMembers: 30 };
    expect(extrasProblem(business, { profiles: 2850, members: 27 })).toBeNull();
    expect(extrasProblem(business, { profiles: 2950, members: 0 })).toMatch(/up to 3,000 profiles.*Custom/);
    expect(extrasProblem(business, { profiles: 0, members: 28 })).toMatch(/up to 30 team members/);
  });
});

describe("adding in the middle of a period", () => {
  const end = new Date("2027-01-31T00:00:00Z");

  it("pays the difference for the days left", () => {
    const half = new Date("2027-01-16T00:00:00Z");
    // +20 profiles (+$1) and +1 member (+$2) = $3 a month; 15 of 30 days left → $1.50
    expect(proratedUpgrade(pro, "month", { profiles: 0, members: 0 }, { profiles: 20, members: 1 }, end, half)).toBe(150);
    // a year plan: $25.20 a year for the same add-ons (30% off); 73 days left → $5.04
    expect(proratedUpgrade(pro, "year", { profiles: 0, members: 0 }, { profiles: 20, members: 1 }, new Date("2027-03-15T00:00:00Z"), new Date("2027-01-01T00:00:00Z"))).toBe(504);
  });

  it("a period renewed early (two months left) pays for both months", () => {
    expect(proratedUpgrade(pro, "month", { profiles: 0, members: 0 }, { profiles: 20, members: 0 }, new Date("2027-03-02T00:00:00Z"), new Date("2027-01-01T00:00:00Z"))).toBe(200);
  });

  it("rounds up to the cent and charges nothing when nothing grows or the period is over", () => {
    const t = new Date("2027-01-21T00:00:00Z"); // 10 days left
    expect(proratedUpgrade(pro, "month", { profiles: 0, members: 0 }, { profiles: 20, members: 0 }, end, t)).toBe(34);
    expect(proratedUpgrade(pro, "month", { profiles: 40, members: 0 }, { profiles: 20, members: 0 }, end, t)).toBe(0);
    expect(proratedUpgrade(pro, "month", { profiles: 0, members: 0 }, { profiles: 20, members: 0 }, end, new Date("2027-02-02"))).toBe(0);
  });
});

describe("invoice wording", () => {
  it("names the plan and what was added", () => {
    expect(describeSize("Pro", { profiles: 0, members: 0 })).toBe("DiceLogin Pro");
    expect(describeSize("Pro", { profiles: 1000, members: 1 })).toBe("DiceLogin Pro + 1,000 profiles + 1 member");
    expect(describeSize("Team", { profiles: 20, members: 2 })).toBe("DiceLogin Team + 20 profiles + 2 members");
  });
});
