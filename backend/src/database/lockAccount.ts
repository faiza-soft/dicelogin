import type { Prisma } from "@prisma/client";

/**
 * One at a time per account, until the transaction ends: for "count, then create" (plan limits, the open
 * invoice, credit), so requests sent at the same moment can't all see the count from before the others.
 * NO KEY UPDATE: rows that only point at the account can still be added meanwhile.
 * Lock order everywhere: the account, then its invoices, then a coupon.
 */
export const lockAccount = (tx: Prisma.TransactionClient, userId: string) =>
  tx.$executeRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR NO KEY UPDATE`;
