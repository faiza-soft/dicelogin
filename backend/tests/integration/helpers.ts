import bcrypt from "bcrypt";
import request from "supertest";
import app from "../../src/app.js";
import prisma from "../../src/database/prisma.js";

// Integration test-এর সাহায্যকারী — শুধু TEST_DATABASE_URL-এর database-এ (tests/setup.ts নিশ্চিত করে)

export const hasTestDb = !!process.env.TEST_DATABASE_URL;

/** সব data মুছে শুরু — User মুছলে cascade-এ বাকি সব */
export const resetDb = async () => {
  await prisma.$executeRawUnsafe('TRUNCATE TABLE "User" CASCADE');
};

export const createUser = async (email: string, password = "Passw0rd!") => {
  await prisma.user.create({ data: { email, password: await bcrypt.hash(password, 4), isVerified: true } });
  return { email, password };
};

export type Session = { accessToken: string; refreshToken: string; email: string };

/** Desktop app-এর মতো login (token body-তে) */
export const login = async (email: string, password = "Passw0rd!", deviceName = "TEST-PC"): Promise<Session> => {
  const res = await request(app)
    .post("/api/auth/login")
    .set("X-DiceLogin-Client", "desktop")
    .send({ email, password, deviceName });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return { accessToken: res.body.accessToken, refreshToken: res.body.refreshToken, email };
};

/** Authenticated request — ws দিলে সেই team-এ */
export const as = (s: Session | string, ws?: string) => {
  const token = typeof s === "string" ? s : s.accessToken;
  const withHeaders = (r: request.Test) => {
    r.set("X-DiceLogin-Client", "desktop").set("Authorization", `Bearer ${token}`);
    if (ws) r.set("X-DiceLogin-Workspace", ws);
    return r;
  };
  const agent = request(app);
  return {
    get: (url: string) => withHeaders(agent.get(url)),
    post: (url: string, body?: object) => withHeaders(agent.post(url)).send(body ?? {}),
    patch: (url: string, body?: object) => withHeaders(agent.patch(url)).send(body ?? {}),
    delete: (url: string) => withHeaders(agent.delete(url)),
  };
};

export const baseProfile = {
  os: { type: "windows", version: "11" },
  browser: { type: "chromium", version: 146, versionMode: "auto" },
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
};

export { app, prisma, request };
