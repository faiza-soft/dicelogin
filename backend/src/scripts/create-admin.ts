// Create the first super admin without the sign-up email — for a new database, or an address with no inbox.
// The password comes from ADMIN_PASSWORD, so it is not kept in the shell history or the process list:
//   ADMIN_PASSWORD='…' node dist/scripts/create-admin.js admin@company.com
// An existing account with that email gets the new password and the SUPER_ADMIN role.
// The admin area still asks for two-step sign-in: turn it on at /account/security after signing in.
import "dotenv/config";
import bcrypt from "bcrypt";
import prisma from "../database/prisma.js";

const main = async () => {
  const email = process.argv[2]?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("Usage: ADMIN_PASSWORD='…' node dist/scripts/create-admin.js <email>");
    process.exit(1);
  }
  if (password.length < 12) {
    console.error("Set ADMIN_PASSWORD to at least 12 characters.");
    process.exit(1);
  }

  const data = {
    password: await bcrypt.hash(password, 10),
    isVerified: true,
    role: "SUPER_ADMIN" as const,
    otp: null,
    otpPurpose: null,
    otpExpiresAt: null,
    otpAttempts: 0,
    otpLockedUntil: null,
  };
  const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  const user = existing
    ? await prisma.user.update({ where: { id: existing.id }, data })
    : await prisma.user.create({ data: { email, ...data } });

  console.log(`${user.email}: ${existing ? "updated" : "created"} as SUPER_ADMIN.`);
  console.log("Next: sign in, then turn on two-step sign-in at /account/security — the admin area requires it.");
};

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
