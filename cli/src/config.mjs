import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Saved settings: ~/.dicelogin/cli.json (readable only by you). Environment variables and flags win.

export const DEFAULT_API = "https://api.dicelogin.com/api/v1";
export const DEFAULT_LOCAL = "http://127.0.0.1:17900/api/v1";

export const configPath = (env) => path.join(env.DICELOGIN_CONFIG_DIR || path.join(os.homedir(), ".dicelogin"), "cli.json");

export const readConfig = (env) => {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(env), "utf8"));
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
};

export const writeConfig = (env, config) => {
  const file = configPath(env);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  return file;
};

/** What to call with: flags → environment → saved file → defaults */
export const settings = (env, flags) => {
  const saved = readConfig(env);
  const pick = (flag, envName, key, fallback) => (typeof flags[flag] === "string" ? flags[flag] : env[envName] || saved[key] || fallback);
  const key = pick("key", "DICELOGIN_KEY", "key", "");
  return {
    key,
    apiUrl: pick("api-url", "DICELOGIN_API_URL", "apiUrl", DEFAULT_API).replace(/\/+$/, ""),
    localUrl: pick("local-url", "DICELOGIN_LOCAL_URL", "localUrl", DEFAULT_LOCAL).replace(/\/+$/, ""),
    // the Local API has its own key in Settings → Local API; the cloud key is tried when there's none
    localKey: pick("local-key", "DICELOGIN_LOCAL_KEY", "localKey", "") || key,
  };
};
