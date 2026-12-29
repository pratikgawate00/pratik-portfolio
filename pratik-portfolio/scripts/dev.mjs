// Local development server: builds the site, serves dist/, and runs the
// Netlify functions on /api/* with a folder on disk (.data/) as storage.
// Usage: npm run dev   (then open http://localhost:8888)
import http from "node:http";
import crypto from "node:crypto";
import path from "node:path";
import { watch } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "./build.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const PORT = Number(process.env.PORT) || 8888;

// Load .env if there is one.
try {
  for (const line of (await readFile(path.join(root, ".env"), "utf8")).split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && m[2] && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
} catch {}

process.env.LOCAL_BLOBS_DIR ||= path.join(root, ".data");
process.env.SESSION_SECRET ||= crypto.randomBytes(32).toString("hex");
if (!process.env.ADMIN_PASSWORD) {
  process.env.ADMIN_PASSWORD = "dev-password";
  console.log("No ADMIN_PASSWORD in .env, so the local admin password is: dev-password");
}

await build();

const routes = [];
for (const file of await readdir(path.join(root, "netlify/functions"))) {
  if (!file.endsWith(".mjs")) continue;
  const mod = await import(pathToFileURL(path.join(root, "netlify/functions", file)).href);
  for (const p of [].concat(mod.config?.path || [])) {
    const keys = [];
    const re = new RegExp(`^${p.replace(/:([a-zA-Z]+)/g, (_, k) => (keys.push(k), "([^/]+)"))}$`);
    routes.push({ re, keys, handler: mod.default });
  }
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};

async function serveApi(req, res, url) {
  for (const r of routes) {
    const m = url.pathname.match(r.re);
    if (!m) continue;
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v != null && !["host", "connection"].includes(k)) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
    const request = new Request(url, {
      method: req.method,
      headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks),
    });
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    const response = await r.handler(request, { params, ip: req.socket.remoteAddress });
    const out = {};
    response.headers.forEach((v, k) => (out[k] = v));
    const cookies = response.headers.getSetCookie?.() || [];
    if (cookies.length) out["set-cookie"] = cookies;
    res.writeHead(response.status, out);
    res.end(Buffer.from(await response.arrayBuffer()));
    return;
  }
  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "No API route here." }));
}

async function serveFile(res, url) {
  let file = path.join(dist, decodeURIComponent(url.pathname));
  if (!file.startsWith(dist)) {
    res.writeHead(403);
    return res.end();
  }
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
    const data = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("Not found");
  }
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    try {
      if (url.pathname.startsWith("/api/")) await serveApi(req, res, url);
      else await serveFile(res, url);
    } catch (err) {
      console.error(err);
      res.writeHead(500);
      res.end("Server error");
    }
  })
  .listen(PORT, () => console.log(`Portfolio running at http://localhost:${PORT}  (admin: http://localhost:${PORT}/admin/)`));

// Rebuild when the page, styles or content change.
let timer;
for (const dir of ["src", "content", "static"]) {
  watch(path.join(root, dir), { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => build().then(() => console.log("Rebuilt.")).catch((e) => console.error(e.message)), 120);
  });
}
