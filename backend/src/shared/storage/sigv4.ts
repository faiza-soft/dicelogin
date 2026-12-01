import crypto from "crypto";

// AWS Signature V4 query-string presigning (S3, Cloudflare R2, MinIO, Backblaze B2 …) — no SDK needed.
// https://docs.aws.amazon.com/AmazonS3/latest/API/sigv4-query-string-auth.html

export type S3Config = {
  endpoint: string; // https://<account>.r2.cloudflarestorage.com  or  https://s3.<region>.amazonaws.com
  region: string; // "auto" for R2
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** true = https://endpoint/bucket/key (R2, MinIO); false = https://bucket.endpoint/key */
  pathStyle: boolean;
};

const sha256Hex = (v: string) => crypto.createHash("sha256").update(v).digest("hex");
const hmac = (key: Buffer | string, v: string) => crypto.createHmac("sha256", key).update(v).digest();

/** RFC 3986 encoding as AWS expects ("/" kept in the path) */
const encode = (v: string, keepSlash = false) =>
  encodeURIComponent(v)
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(keepSlash ? /%2F/g : /$^/, "/");

export const presignS3 = (
  cfg: S3Config,
  method: "GET" | "PUT" | "DELETE",
  key: string,
  expiresSeconds: number,
  now = new Date(),
) => {
  const base = new URL(cfg.endpoint);
  const host = cfg.pathStyle ? base.host : `${cfg.bucket}.${base.host}`;
  const path = cfg.pathStyle ? `/${encode(cfg.bucket)}/${encode(key, true)}` : `/${encode(key, true)}`;

  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); // 20130524T000000Z
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${cfg.region}/s3/aws4_request`;

  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${cfg.accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expiresSeconds),
    "X-Amz-SignedHeaders": "host",
  };
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${encode(k)}=${encode(query[k])}`)
    .join("&");

  const canonicalRequest = [method, path, canonicalQuery, `host:${host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonicalRequest)].join("\n");

  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, day);
  const kRegion = hmac(kDate, cfg.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return `${base.protocol}//${host}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`;
};
