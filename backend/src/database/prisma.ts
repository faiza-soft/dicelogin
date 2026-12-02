import { PrismaClient } from "@prisma/client";

const makeClient = () =>
  new PrismaClient({
    log: ["error", "warn"],
    // the profile PIN hash never leaves the server by accident — read it only with omit: { pinHash: false }
    omit: { profile: { pinHash: true } },
  });

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof makeClient> | undefined;
};

const prisma = globalForPrisma.prisma ?? makeClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
