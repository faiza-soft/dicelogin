// Run once after setting up Cloudinary: moves pictures still kept in the database over to it.
// Safe to run again: a moved picture has nothing left in the database. (Admin → System has the same button.)
//   npx tsx src/scripts/images-to-cloud.ts
import "dotenv/config";
import prisma from "../database/prisma.js";
import { cloudImages } from "../shared/storage/cloudinary.js";
import { moveImages, storedImageCounts } from "../shared/storage/moveToCloud.js";

const main = async () => {
  if (!cloudImages()) throw new Error("Cloudinary isn't set up (CLOUDINARY_URL, or CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET).");
  console.log("In the database now:", await storedImageCounts());
  const r = await moveImages(undefined, undefined, (p) => process.stdout.write(`\rMoved ${p.moved}, failed ${p.failed}   `));
  console.log(`\nDone: moved ${r.moved}, failed ${r.failed}${r.lastError ? ` (last error: ${r.lastError})` : ""}`);
  console.log("Left in the database:", await storedImageCounts());
};

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
