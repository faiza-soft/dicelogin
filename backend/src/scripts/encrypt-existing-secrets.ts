// একবার চালানোর script: DB-তে আগে থেকে plaintext থাকা secret encrypt করে।
// বারবার চালালেও নিরাপদ — ইতিমধ্যে encrypted মান বাদ যায়।
//   pnpm tsx src/scripts/encrypt-existing-secrets.ts
import "dotenv/config";
import prisma from "../database/prisma.js";
import { assertEncryptionKey, encryptSecret, isEncrypted } from "../shared/utils/secretBox.js";

const main = async () => {
  assertEncryptionKey();

  const proxies = await prisma.proxy.findMany({ select: { id: true, password: true } });
  let proxyCount = 0;
  for (const p of proxies) {
    if (p.password && !isEncrypted(p.password)) {
      await prisma.proxy.update({ where: { id: p.id }, data: { password: encryptSecret(p.password) } });
      proxyCount++;
    }
  }

  const platforms = await prisma.platform.findMany({ select: { id: true, password: true, twoFAKey: true } });
  let platformCount = 0;
  for (const p of platforms) {
    const data: { password?: string; twoFAKey?: string } = {};
    if (p.password && !isEncrypted(p.password)) data.password = encryptSecret(p.password) ?? "";
    if (p.twoFAKey && !isEncrypted(p.twoFAKey)) data.twoFAKey = encryptSecret(p.twoFAKey) ?? "";
    if (Object.keys(data).length) {
      await prisma.platform.update({ where: { id: p.id }, data });
      platformCount++;
    }
  }

  console.log(`Encrypted ${proxyCount} proxy password(s) and ${platformCount} platform account(s).`);
  await prisma.$disconnect();
};

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
