import "dotenv/config";

import app from "./app.js";
import { assertEnv } from "./config/env.js";
import { connectDB, prisma } from "./config/db.js";
import { assertEncryptionKey } from "./shared/utils/secretBox.js";
import { startScheduler } from "./modules/automation/schedule.service.js";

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
