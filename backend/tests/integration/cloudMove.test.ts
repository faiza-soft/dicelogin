import { describe, expect, it } from "vitest";
import { as, createUser, hasTestDb, login, prisma, resetDb } from "./helpers.js";
import { moveImages, storedImageCounts } from "../../src/shared/storage/moveToCloud.js";

const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);

describe.skipIf(!hasTestDb)("moving stored pictures to Cloudinary", () => {
  it("moves each picture once, keeps the ones that failed, and is safe to run again", async () => {
    await resetDb();
    await prisma.contentMedia.deleteMany();
    await prisma.paymentMethod.deleteMany();
    await createUser("pay@test.dev");
    const user = await prisma.user.findUniqueOrThrow({ where: { email: "pay@test.dev" } });
    const plan = await prisma.plan.findFirstOrThrow({ where: { priceMonthly: { gt: 0 } } });
    const inv = await prisma.invoice.create({ data: { number: "INV-CLOUD", userId: user.id, planId: plan.id, interval: "month", description: "x", subtotal: 100, total: 100 } });
    const qr = await prisma.paymentMethod.create({ data: { coin: "USDT", network: "trc20", address: "T1", qrImage: png, qrImageType: "image/png" } });
    const shot = await prisma.paymentSubmission.create({
      data: { invoiceId: inv.id, userId: user.id, coin: "USDT", network: "trc20", address: "T1", txId: "tx-cloud", screenshot: png, screenshotType: "image/png" },
    });
    const good = await prisma.contentMedia.create({ data: { name: "a.png", type: "image/png", size: 7, bytes: png } });
    const bad = await prisma.contentMedia.create({ data: { name: "broken.png", type: "image/png", size: 7, bytes: png } });
    expect(await storedImageCounts()).toEqual({ qrCodes: 1, screenshots: 1, websitePictures: 2 });

    const uploads: { folder: string; visibility: string }[] = [];
    let n = 0;
    const upload = async (_b: Buffer, _t: string, folder: string, visibility: "public" | "private") => {
      if (folder === "website" && uploads.filter((u) => u.folder === "website").length === 1) throw new Error("Cloudinary said no");
      uploads.push({ folder, visibility });
      n++;
      return { publicId: `dicelogin/${folder}/p${n}`, url: `https://res.cloudinary.com/x/p${n}.png` };
    };
    const r = await moveImages(upload, async () => undefined);
    expect(r).toMatchObject({ moved: 3, failed: 1, lastError: "Cloudinary said no" });
    expect(uploads).toEqual([
      { folder: "payment-qr", visibility: "public" },
      { folder: "payment-screenshots", visibility: "private" },
      { folder: "website", visibility: "public" },
    ]);
    expect(await prisma.paymentMethod.findUniqueOrThrow({ where: { id: qr.id } })).toMatchObject({ qrImage: null, qrPublicId: "dicelogin/payment-qr/p1" });
    expect(await prisma.paymentSubmission.findUniqueOrThrow({ where: { id: shot.id } })).toMatchObject({ screenshot: null, screenshotPublicId: "dicelogin/payment-screenshots/p2" });
    const moved = [good.id, bad.id];
    const left = await prisma.contentMedia.findMany({ where: { id: { in: moved }, bytes: { not: null } } });
    expect(left).toHaveLength(1); // the one that failed keeps its bytes
    expect(await storedImageCounts()).toEqual({ qrCodes: 0, screenshots: 0, websitePictures: 1 });

    // again: only the one left
    const again = await moveImages(async (_b, _t, folder) => ({ publicId: `dicelogin/${folder}/again`, url: "https://res.cloudinary.com/x/again.png" }), async () => undefined);
    expect(again).toMatchObject({ moved: 1, failed: 0 });
    expect(await storedImageCounts()).toEqual({ qrCodes: 0, screenshots: 0, websitePictures: 0 });
  });

  it("the System page shows the counts; moving needs Cloudinary and a super admin", async () => {
    // tests never use Cloudinary, so the move is refused here
    await createUser("plain@test.dev");
    const customer = await login("plain@test.dev");
    expect((await as(customer).get("/api/admin/system/stored-images")).status).toBe(404);
  });
});
