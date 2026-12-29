// GET  /api/visits   { count }
// POST /api/visits   counts one visit and returns { count }
// The page posts at most once a day per browser; IPs are rate limited too.
import { store } from "../lib/store.mjs";
import { json, handler, methodNotAllowed, clientIp } from "../lib/http.mjs";
import { rateLimit } from "../lib/ratelimit.mjs";

export default handler(async (req, context) => {
  const s = await store("site");
  const read = async () => Number((await s.get("visits", { type: "json" }))?.count || 0);
  if (req.method === "GET") return json({ count: await read() });
  if (req.method === "POST") {
    try {
      await rateLimit("visit", clientIp(req, context), { limit: 3, windowSec: 86400, message: "Already counted." });
    } catch {
      return json({ count: await read() });
    }
    const count = (await read()) + 1;
    await s.setJSON("visits", { count });
    return json({ count });
  }
  return methodNotAllowed();
});

export const config = { path: "/api/visits" };
