import { spawn } from "child_process";
import path from "path";
import fs from "fs";
// ESM এবং CommonJS মিক্সড এনভায়রনমেন্ট সেফ ইম্পোর্ট
import * as ProxyChain from "proxy-chain";
import { getStartPageHtml } from "./startPage.js";

const activeBrowsers = new Map<string, { pid: number; serverUrl?: string }>();

const closeProxy = async (url?: string) => {
  if (!url) return;
  try {
    const PChain = (ProxyChain as any).default || ProxyChain;
    if (typeof PChain.closeAnonymizedProxy === "function") {
      await PChain.closeAnonymizedProxy(url, true);
    }
  } catch (e) {
    console.error("Error closing anonymized proxy:", e);
  }
};

export const launchBrowser = async (profile: any) => {
  if (activeBrowsers.has(profile.id)) {
    throw new Error("Browser already open for this profile");
  }

  const profileDir = path.resolve(
    process.env.BROWSER_PROFILES_DIR || "./browser_profiles",
    profile.id
  );
  if (!fs.existsSync(profileDir)) {
    fs.mkdirSync(profileDir, { recursive: true });
  }

  const chromiumPath =
    process.env.CHROMIUM_PATH ||
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

  const args = [
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-infobars", // ইনফোবার/ডেভেলপমেন্ট নোটিশ লুকানোর জন্য
    "--password-store=basic",
    "--use-mock-keychain",
    `--user-agent=${profile.userAgent}`,
  ];

  let localProxyUrl: string | undefined;

  // প্রক্সি অথেনটিকেশন ও টানেল হ্যান্ডেলিং
  if (profile.proxy?.host) {
    const { type, host, port, username, password } = profile.proxy;
    const protocol = type === "socks5" ? "socks5" : "http";
    
    if (username && password) {
      const upstreamProxyUrl = `${protocol}://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${host}:${port}`;
      try {
        const PChain = (ProxyChain as any).default || ProxyChain;
        localProxyUrl = await PChain.anonymizeProxy(upstreamProxyUrl);
        args.push(`--proxy-server=${localProxyUrl}`);
      } catch (err: any) {
        console.error("Proxy Anonymization Error Detail:", err);
        throw new Error(`Proxy tunnel initialization failed: ${err.message}`);
      }
    } else {
      args.push(`--proxy-server=${protocol}://${host}:${port}`);
    }
  }

  // Automation flag ডিটেকশন বন্ধ করা
  args.push("--disable-blink-features=AutomationControlled");

  // --- DiceLogin start page ---
  // আমরা রানটাইমে এই প্রোফাইলের জন্য একটি টেম্পোরারি HTML ফাইল তৈরি করব এবং প্রথম ট্যাবে সেটি লোড করাবো
  const startPagePath = path.resolve(profileDir, "start_page.html");
  fs.writeFileSync(startPagePath, getStartPageHtml(profile), "utf-8");
  
  // প্রথম ট্যাবে স্টার্ট পেজের ফাইল ইউআরএল পুশ করা হলো
  args.push(`file://${startPagePath}`);

  // Privacy (New profile → Privacy section) — শুধু যা form-এ দেখানো হয়
  const fp = profile.fingerprint;
  const webrtcPolicy: Record<string, string> = {
    protect: "disable_non_proxied_udp",
    public_only: "default_public_interface_only",
  };
  if (fp?.webrtc && webrtcPolicy[fp.webrtc]) {
    args.push(`--force-webrtc-ip-handling-policy=${webrtcPolicy[fp.webrtc]}`);
  }
  const lang = String(fp?.customLanguage ?? "");
  if (fp?.language === "custom" && /^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/.test(lang)) {
    args.push(`--lang=${lang}`, `--accept-lang=${lang},${lang.split("-")[0]}`);
  }

  // Account site-গুলো, তারপর start page — শুধু http(s) URL (argument injection এড়াতে)
  const isWebUrl = (u: string) => {
    try {
      const { protocol } = new URL(u);
      return protocol === "https:" || protocol === "http:";
    } catch {
      return false;
    }
  };
  const tabs = [
    ...(profile.platforms ?? []).map((p: any) => `https://${p.platformKey}`),
    ...[...(profile.tabs ?? [])].sort((a: any, b: any) => a.order - b.order).map((t: any) => t.url),
  ].filter(isWebUrl);
  if (tabs.length > 0) {
    args.push(...tabs);
  }

  return new Promise<void>((resolve, reject) => {
    try {
      const proc = spawn(chromiumPath, args, {
        detached: true,
        stdio: "ignore",
      });

      proc.on("error", async (err) => {
        console.error("Process Spawn Error:", err);
        if (localProxyUrl) {
          const PChain = (ProxyChain as any).default || ProxyChain;
          if (typeof PChain.closeAnonymizedProxy === "function") {
            await PChain.closeAnonymizedProxy(localProxyUrl, true);
          }
        }
        reject(new Error(`Chrome launch failed: ${err.message}`));
      });

      // user নিজে Chrome বন্ধ করলেও map আর local proxy পরিষ্কার হবে
      proc.on("exit", () => {
        const data = activeBrowsers.get(profile.id);
        if (data && data.pid === proc.pid) {
          activeBrowsers.delete(profile.id);
          void closeProxy(data.serverUrl);
        }
      });

      proc.on("spawn", () => {
        activeBrowsers.set(profile.id, { 
          pid: proc.pid!, 
          serverUrl: localProxyUrl 
        });
        proc.unref();
        resolve();
      });
    } catch (spawnCatchErr: any) {
      console.error("Spawn Catch Error:", spawnCatchErr);
      reject(new Error(`Failed to spawn chromium process: ${spawnCatchErr.message}`));
    }
  });
};

export const closeBrowser = async (profileId: string) => {
  const browserData = activeBrowsers.get(profileId);
  if (!browserData) throw new Error("No active browser for this profile");

  try {
    process.kill(browserData.pid);
  } catch (err) {
    // প্রসেস বন্ধ হয়ে থাকলে হ্যান্ডেল করবে
  }

  if (browserData.serverUrl) {
    try {
      const PChain = (ProxyChain as any).default || ProxyChain;
      if (typeof PChain.closeAnonymizedProxy === "function") {
        await PChain.closeAnonymizedProxy(browserData.serverUrl, true);
      }
    } catch (e) {
      console.error("Error closing anonymized proxy:", e);
    }
  }

  activeBrowsers.delete(profileId);
};

export const isBrowserOpen = (profileId: string): boolean => {
  return activeBrowsers.has(profileId);
};