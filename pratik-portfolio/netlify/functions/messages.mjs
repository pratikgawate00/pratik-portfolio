// GET    /api/messages        all contact-form messages, newest first (admin only)
// PATCH  /api/messages/:id    mark one read or unread
// DELETE /api/messages/:id    delete one
import { store } from "../lib/store.mjs";
import { json, readJSON, handler, methodNotAllowed, HttpError } from "../lib/http.mjs";
import { requireAdmin } from "../lib/auth.mjs";

export default handler(async (req, context) => {
  requireAdmin(req);
  const s = await store("messages");
  const id = context?.params?.id;

  if (!id) {
    if (req.method !== "GET") return methodNotAllowed();
    const { blobs } = await s.list();
    const all = await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })));
    const messages = all.filter(Boolean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return json({ messages });
  }

  const msg = await s.get(id, { type: "json" });
  if (!msg) throw new HttpError(404, "That message was already deleted.");

  if (req.method === "PATCH") {
    const body = await readJSON(req, 1000);
    msg.read = Boolean(body.read);
    await s.setJSON(id, msg);
    return json(msg);
  }
  if (req.method === "DELETE") {
    await s.delete(id);
    return json({ ok: true });
  }
  return methodNotAllowed();
});

export const config = { path: ["/api/messages", "/api/messages/:id"] };
