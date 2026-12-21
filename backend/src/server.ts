import "dotenv/config";

import app from "./app.js";
import { assertEnv } from "./config/env.js";
import { connectDB, prisma } from "./config/db.js";
import { assertEncryptionKey } from "./shared/utils/secretBox.js";
import { startScheduler } from "./modules/automation/schedule.service.js";
import { startTransferSweeper } from "./modules/transfer/transfer.service.js";
import { startQuickSweeper } from "./modules/profile/quick.service.js";
import { resumeCampaigns } from "./modules/admin/emails.service.js";

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  assertEnv();
  assertEncryptionKey(); // key না থাকলে secret plaintext-এ না লিখে চালুই হবে না
  await connectDB();

  const server = app.listen(PORT, () => {
    console.log(` Server running on port ${PORT}`);
  });
  // schedules → tasks every 30 seconds
  startScheduler();
  // profile transfers: finish moves a restart cut short, expire old offers
  startTransferSweeper();
  // quick (temporary) profiles whose computer never came back
  startQuickSweeper();
  // customer emails a restart cut short carry on
  resumeCampaigns()
    .then((n) => n && console.log(`Carrying on with ${n} email(s) being sent`))
    .catch((err) => console.error("Couldn't carry on sending emails:", err));

  // Docker / Coolify stop the container with SIGTERM: finish open requests, then close the database
  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
      prisma.$disconnect().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch((err) => {
  console.error("Server failed to start", err);
  process.exit(1);
});
