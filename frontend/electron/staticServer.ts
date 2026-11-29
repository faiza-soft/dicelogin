// Production UI server — Next static export (out/) serve করে http://localhost:17800-এ।
// কেন file:// নয়: backend (localhost:5000)-এর cookie same-site হিসেবে পাঠাতে origin "localhost" হতে হয়,
// ঠিক dev (localhost:8000)-এর মতো। শুধু loopback-এ চলে (network-এ খোলা নয়)।
import http from "http";
import fs from "fs";
import path from "path";

export const PROD_PORT = 17800;
export const PROD_ORIGIN = `http://localhost:${PROD_PORT}`;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

const handler = (root: string) => (req: http.IncomingMessage, res: http.ServerResponse) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405).end();
    return;
  }
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? "/", PROD_ORIGIN).pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  // path traversal আটকানো — root-এর বাইরে কিছু নয়
  let file = path.normalize(path.join(root, pathname));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) file = path.join(root, "404.html");

  const status = file.endsWith(`${path.sep}404.html`) && !pathname.startsWith("/404") ? 404 : 200;
  res.writeHead(status, {
    "Content-Type": MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": pathname.startsWith("/_next/static/") ? "public, max-age=31536000, immutable" : "no-cache",
  });
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  fs.createReadStream(file).pipe(res);
};

/** IPv4 ও IPv6 loopback দুটোতেই শোনে ("localhost" যেকোনোটায় resolve হতে পারে) */
export const startStaticServer = (root: string) =>
  Promise.all(
    ["127.0.0.1", "::1"].map(
      (host) =>
        new Promise<void>((resolve, reject) => {
          const server = http.createServer(handler(path.resolve(root)));
          server.once("error", (err: NodeJS.ErrnoException) => {
            // IPv6 না থাকলে চলবে; port দখল হলে আসল error
            if (host === "::1" && err.code === "EADDRNOTAVAIL") resolve();
            else reject(err);
          });
          server.listen(PROD_PORT, host, () => resolve());
        }),
    ),
  );
