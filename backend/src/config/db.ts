import prisma from "../database/prisma.js";

export { prisma };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Connect at start. The database may still be starting (after a server restart, or deployed together with
 * the API), so it tries for about two minutes — 1, 2, 4, 8, then every 15 seconds — before giving up.
 */
export async function connectDB(tries = Number(process.env.DB_CONNECT_TRIES) || 10) {
  for (let attempt = 1; ; attempt++) {
    try {
      await prisma.$connect();
      console.log("PostgreSQL connected");
      return;
    } catch (error) {
      if (attempt >= tries) {
        console.error("DB connection failed", error);
        process.exit(1);
      }
      const delay = Math.min(2 ** (attempt - 1), 15) * 1000;
      console.warn(`Database not reachable yet (try ${attempt} of ${tries}): ${(error as Error).message.split("\n")[0]} — trying again in ${delay / 1000} s`);
      await wait(delay);
    }
  }
}
