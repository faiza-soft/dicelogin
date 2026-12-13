import { v2 as cloudinary } from "cloudinary";

// Uploaded pictures (payment QR codes, payment screenshots, website pictures) go to Cloudinary when it's set
// up (CLOUDINARY_URL, or CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET). Without it —
// and always in tests — they stay in the database, as before.
//  - public pictures: a normal Cloudinary URL anyone can open (QR codes, website pictures)
//  - private pictures (payment screenshots): "authenticated" on Cloudinary — only this server fetches them,
//    with a short-lived signed link, and hands them on to the customer or staff who may see them

let configured: boolean | null = null;

/** Cloudinary is set up (and this isn't a test run) */
export const cloudImages = () => {
  if (process.env.NODE_ENV === "test") return false;
  if (configured === null) {
    const { CLOUDINARY_URL, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
    if (CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET) {
      cloudinary.config({ cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET, secure: true });
      configured = true;
    } else if (CLOUDINARY_URL) {
      // the SDK reads CLOUDINARY_URL by itself
      cloudinary.config({ secure: true });
      configured = true;
    } else {
      configured = false;
    }
  }
  return configured;
};

const FOLDER = () => (process.env.CLOUDINARY_FOLDER || "dicelogin").replace(/\/+$/, "");
const deliveryType = (visibility: "public" | "private") => (visibility === "private" ? "authenticated" : "upload");
const ext = (type: string) => (type === "image/jpeg" ? "jpg" : type.replace("image/", ""));

export type CloudImage = { publicId: string; url: string };

/** Upload a checked image (bytes + its type) into a sub-folder */
export const uploadImage = async (bytes: Buffer, type: string, folder: string, visibility: "public" | "private"): Promise<CloudImage> => {
  const res = await cloudinary.uploader.upload(`data:${type};base64,${bytes.toString("base64")}`, {
    folder: `${FOLDER()}/${folder}`,
    resource_type: "image",
    type: deliveryType(visibility),
    unique_filename: true,
    overwrite: false,
  });
  return { publicId: res.public_id, url: res.secure_url };
};

/** Remove an image; a failure is only logged (the record it belonged to is gone or changed anyway) */
export const deleteImage = async (publicId: string | null | undefined, visibility: "public" | "private") => {
  if (!publicId || !cloudImages()) return;
  try {
    await cloudinary.uploader.destroy(publicId, { resource_type: "image", type: deliveryType(visibility), invalidate: true });
  } catch (err) {
    console.error("Cloudinary delete failed:", (err as Error).message);
  }
};

/** A private image's bytes, fetched by this server with a link that works for 5 minutes */
export const fetchPrivateImage = async (publicId: string, type: string): Promise<Buffer> => {
  const link = cloudinary.utils.private_download_url(publicId, ext(type), {
    resource_type: "image",
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + 300,
  });
  const res = await fetch(link);
  if (!res.ok) throw new Error(`Cloudinary download failed (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
};
