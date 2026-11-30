// Give an existing, verified account a platform role — for the very first super admin.
// After that, super admins add staff from the admin area.
//   pnpm tsx src/scripts/grant-role.ts you@company.com SUPER_ADMIN
// Roles: SUPER_ADMIN, ADMIN, SUPPORT, FINANCE, USER (= remove staff role)
import "dotenv/config";
import { Role } from "@prisma/client";
import prisma from "../database/prisma.js";

const main = async () => {
  const [email, role] = process.argv.slice(2);
  if (!email || !role || !(role in Role)) {
    console.error("Usage: pnpm tsx src/scripts/grant-role.ts <email> <SUPER_ADMIN|ADMIN|SUPPORT|FINANCE|USER>");
    process.exit(1);
  }
  const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  if (!user || !user.isVerified) {
    console.error(`No verified account for ${email}. Sign up first.`);
    process.exit(1);
  }
  await prisma.user.update({ where: { id: user.id }, data: { role: role as Role } });
  console.log(`${user.email}: ${user.role} → ${role}`);
  if (role !== "USER" && !user.twoFactorEnabledAt) {
    console.log("Next: sign in at /account/security and turn on two-step sign-in — the admin area requires it.");
  }
};

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
