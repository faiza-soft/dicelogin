import prisma from "../database/prisma.js";

export { prisma };

export async function connectDB() {
  try {
    await prisma.$connect();
    console.log("PostgreSQL connected");
  } catch (error) {
    console.error("DB connection failed", error);
    process.exit(1);
  }
}
