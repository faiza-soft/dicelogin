import "dotenv/config";

/** Settings the API cannot run without. Missing one stops the start with a clear message. */
const REQUIRED = ["DATABASE_URL", "JWT_SECRET", "REFRESH_SECRET", "DATA_ENCRYPTION_KEY"] as const;

export function assertEnv() {
  const missing = REQUIRED.filter((k) => !process.env[k]?.trim());
  if (missing.length) {
    console.error(`Missing settings: ${missing.join(", ")} — set them in .env (or the container's environment).`);
    process.exit(1);
  }
  const production = process.env.NODE_ENV === "production";
  for (const k of ["JWT_SECRET", "REFRESH_SECRET"] as const) {
    if (process.env[k]!.length < 32) {
      const msg = `${k} is too short — use at least 32 random characters (e.g. openssl rand -base64 48).`;
      if (production) {
        console.error(msg);
        process.exit(1);
      }
      console.warn(`Warning: ${msg}`);
    }
  }
  if (process.env.JWT_SECRET === process.env.REFRESH_SECRET) {
    console.error("JWT_SECRET and REFRESH_SECRET must be different.");
    process.exit(1);
  }
}
