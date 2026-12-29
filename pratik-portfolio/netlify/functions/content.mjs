// GET    /api/content   the site's content (public)
// PUT    /api/content   save edits from /admin (admin only)
// DELETE /api/content   drop the edits and go back to content/content.json (admin only)
import { normalizeContent } from "../../src/schema.js";
import { store } from "../lib/store.mjs";
import { json, readJSON, handler, methodNotAllowed } from "../lib/http.mjs";
import { requireAdmin } from "../lib/auth.mjs";
import { KEY, fileVersion, currentContent } from "../lib/content.mjs";

export default handler(async (req) => {
  if (req.method === "GET") return json(await currentContent(), 200, { "cache-control": "no-cache" });

  if (req.method === "PUT") {
    requireAdmin(req);
    const { content, errors } = normalizeContent(await readJSON(req));
    if (errors.length) return json({ error: "Some fields need fixing before this can be saved.", details: errors }, 422);
    content.updatedAt = new Date().toISOString();
    await (await store("site")).setJSON(KEY, content);
    return json({ ...content, source: "admin" });
  }

  if (req.method === "DELETE") {
    requireAdmin(req);
    await (await store("site")).delete(KEY);
    return json({ ...fileVersion(), source: "file" });
  }

  return methodNotAllowed();
});

export const config = { path: "/api/content" };
