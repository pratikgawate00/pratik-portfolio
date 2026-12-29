// GET    /api/media/:key   serve an uploaded photo or PDF (public)
// GET    /api/media        list uploads (admin only)
// POST   /api/media        upload one file as multipart field "file" (admin only)
// DELETE /api/media/:key   delete an upload (admin only)
import { store } from "../lib/store.mjs";
import { json, handler, methodNotAllowed, HttpError } from "../lib/http.mjs";
import { requireAdmin } from "../lib/auth.mjs";

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" };
const MAX_BYTES = 4 * 1024 * 1024;

// Check the first bytes so a renamed file can't pass as an image.
function looksLike(bytes, type) {
  const starts = (...sig) => sig.every((b, i) => bytes[i] === b);
  const ascii = (from, str) => [...str].every((ch, i) => bytes[from + i] === ch.charCodeAt(0));
  switch (type) {
    case "image/jpeg": return starts(0xff, 0xd8, 0xff);
    case "image/png": return starts(0x89, 0x50, 0x4e, 0x47);
    case "image/gif": return ascii(0, "GIF8");
    case "image/webp": return ascii(0, "RIFF") && ascii(8, "WEBP");
    case "application/pdf": return ascii(0, "%PDF");
    default: return false;
  }
}

const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);

export default handler(async (req, context) => {
  const s = await store("media");
  const key = context?.params?.key;

  if (req.method === "GET" && key) {
    const found = await s.getWithMetadata(key, { type: "arrayBuffer" });
    if (!found) return new Response("Not found", { status: 404 });
    return new Response(found.data, {
      headers: {
        "content-type": found.metadata?.contentType || "application/octet-stream",
        "content-disposition": `inline; filename="${key}"`,
        "cache-control": "public, max-age=31536000, immutable",
        "netlify-cdn-cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  }

  requireAdmin(req);

  if (req.method === "GET") {
    const { blobs } = await s.list();
    const files = await Promise.all(
      blobs.map(async (b) => {
        const meta = (await s.getMetadata(b.key))?.metadata || {};
        return { key: b.key, url: `/api/media/${b.key}`, name: meta.name || b.key, size: meta.size || 0, type: meta.contentType || "", uploadedAt: meta.uploadedAt || "" };
      }),
    );
    files.sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)));
    return json({ files });
  }

  if (req.method === "POST" && !key) {
    let form;
    try {
      form = await req.formData();
    } catch {
      throw new HttpError(400, "Send the file as a form upload.");
    }
    const file = form.get("file");
    if (!file || typeof file === "string") throw new HttpError(400, "Choose a file to upload.");
    if (!TYPES[file.type]) throw new HttpError(415, "Upload a JPG, PNG, WebP, GIF or PDF.");
    if (file.size > MAX_BYTES) throw new HttpError(413, "Files can be up to 4 MB. Resize the photo and try again.");
    const buf = await file.arrayBuffer();
    if (!looksLike(new Uint8Array(buf), file.type)) throw new HttpError(415, "This file’s contents don’t match its type.");

    const base = slug(String(file.name).replace(/\.[^.]+$/, "")) || "file";
    const newKey = `${Date.now().toString(36)}-${base}.${TYPES[file.type]}`;
    await s.set(newKey, buf, {
      metadata: { contentType: file.type, name: String(file.name).slice(0, 120), size: file.size, uploadedAt: new Date().toISOString() },
    });
    return json({ key: newKey, url: `/api/media/${newKey}` }, 201);
  }

  if (req.method === "DELETE" && key) {
    await s.delete(key);
    return json({ ok: true });
  }

  return methodNotAllowed();
});

export const config = { path: ["/api/media", "/api/media/:key"] };
