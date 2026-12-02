import "dotenv/config";

import app from "./app.js";
import { connectDB } from "./config/db.js";
import { assertEncryptionKey } from "./shared/utils/secretBox.js";
import { startScheduler } from "./modules/automation/schedule.service.js";

const PORT = process.env.PORT || 5000;




async function startServer() {
  assertEncryptionKey(); // key না থাকলে secret plaintext-এ না লিখে চালুই হবে না
  await connectDB(); 

  app.listen(PORT, () => {
    console.log(` Server running on port ${PORT}`);
  });
  // schedules → tasks every 30 seconds
  startScheduler();
}

startServer();