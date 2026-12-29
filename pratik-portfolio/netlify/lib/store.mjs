// Storage for messages, edited content and uploads.
// On Netlify this is Netlify Blobs (no database to set up).
// For local development (npm run dev) it is a folder on disk.
import { promises as fs } from "node:fs";
import path from "node:path";

function fileStore(name) {
  const dir = path.join(process.env.LOCAL_BLOBS_DIR, name);
  const file = (key) => path.join(dir, encodeURIComponent(key));
  const metaFile = (key) => `${file(key)}.meta.json`;
  const toBuffer = async (value) => {
    if (typeof value === "string") return Buffer.from(value);
    if (value instanceof ArrayBuffer) return Buffer.from(value);
    if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    return Buffer.from(await value.arrayBuffer());
  };

  const api = {
    async get(key, { type } = {}) {
      let buf;
      try {
        buf = await fs.readFile(file(key));
      } catch (err) {
        if (err.code === "ENOENT") return null;
        throw err;
      }
      if (type === "json") return JSON.parse(buf.toString("utf8"));
      if (type === "arrayBuffer") return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      return buf.toString("utf8");
    },
    async getWithMetadata(key, opts) {
      const data = await api.get(key, opts);
      if (data === null) return null;
      let metadata = {};
      try {
        metadata = JSON.parse(await fs.readFile(metaFile(key), "utf8"));
      } catch {}
      return { data, metadata };
    },
    async getMetadata(key) {
      try {
        await fs.access(file(key));
      } catch {
        return null;
      }
      try {
        return { metadata: JSON.parse(await fs.readFile(metaFile(key), "utf8")) };
      } catch {
        return { metadata: {} };
      }
    },
    async set(key, value, { metadata } = {}) {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(file(key), await toBuffer(value));
      if (metadata) await fs.writeFile(metaFile(key), JSON.stringify(metadata));
    },
    async setJSON(key, value, opts) {
      return api.set(key, JSON.stringify(value), opts);
    },
    async delete(key) {
      await fs.rm(file(key), { force: true });
      await fs.rm(metaFile(key), { force: true });
    },
    async list({ prefix = "" } = {}) {
      let names = [];
      try {
        names = await fs.readdir(dir);
      } catch {}
      const blobs = names
        .filter((n) => !n.endsWith(".meta.json"))
        .map((n) => ({ key: decodeURIComponent(n) }))
        .filter((b) => b.key.startsWith(prefix));
      return { blobs };
    },
  };
  return api;
}

export async function store(name) {
  if (process.env.LOCAL_BLOBS_DIR) return fileStore(name);
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name, consistency: "strong" });
}
