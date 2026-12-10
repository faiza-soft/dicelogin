import { beforeAll, describe, expect, it } from "vitest";
import { as, baseProfile, createUser, givePlan, hasTestDb, login, resetDb, type Session } from "./helpers.js";

describe.skipIf(!hasTestDb)("profile numbers (#1, #2 …)", () => {
  let s: Session;
  let other: Session;

  beforeAll(async () => {
    await resetDb();
    await createUser("dina@test.dev");
    await givePlan("dina@test.dev");
    await createUser("ezra@test.dev");
    s = await login("dina@test.dev");
    other = await login("ezra@test.dev");
  });

  it("gives each new profile the next number, even when several are made at once", async () => {
    const made = await Promise.all([1, 2, 3, 4].map((i) => as(s).post("/api/profiles", { ...baseProfile, name: `p${i}` })));
    for (const r of made) expect(r.status).toBe(201);
    const numbers = made.map((r) => r.body.profile.number as number).sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2, 3, 4]);
    const list = (await as(s).get("/api/profiles")).body.profiles as { number: number }[];
    expect(list.map((p) => p.number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
  });

  it("never hands out a deleted profile's number again", async () => {
    const list = (await as(s).get("/api/profiles")).body.profiles as { id: string; number: number }[];
    const last = list.find((p) => p.number === 4)!;
    expect((await as(s).delete(`/api/profiles/${last.id}`)).status).toBe(200);
    const next = await as(s).post("/api/profiles", { ...baseProfile, name: "p5" });
    expect(next.body.profile.number).toBe(5);
  });

  it("an edit can't change the number", async () => {
    const list = (await as(s).get("/api/profiles")).body.profiles as { id: string; number: number }[];
    const p = list.find((x) => x.number === 1)!;
    await as(s).patch(`/api/profiles/${p.id}`, { ...baseProfile, name: "renamed", number: 99 });
    expect((await as(s).get(`/api/profiles/${p.id}`)).body.profile.number).toBe(1);
  });

  it("each account counts from 1", async () => {
    const r = await as(other).post("/api/profiles", { ...baseProfile, name: "first" });
    expect(r.body.profile.number).toBe(1);
  });
});
