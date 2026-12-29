// GET    /api/session   are you logged in?
// POST   /api/session   log in with { password }
// DELETE /api/session   log out
import { json, readJSON, handler, methodNotAllowed, clientIp, HttpError } from "../lib/http.mjs";
import { isAdmin, passwordMatches, sessionCookie, clearedCookie } from "../lib/auth.mjs";
import { rateLimit } from "../lib/ratelimit.mjs";

export default handler(async (req, context) => {
  if (req.method === "GET") return json({ admin: isAdmin(req) });

  if (req.method === "POST") {
    await rateLimit("login", clientIp(req, context), { limit: 8, windowSec: 900, message: "Too many login attempts." });
    const { password } = await readJSON(req, 2000);
    if (!passwordMatches(password)) throw new HttpError(401, "That password isn’t right.");
    return json({ admin: true }, 200, { "set-cookie": sessionCookie() });
  }

  if (req.method === "DELETE") return json({ admin: false }, 200, { "set-cookie": clearedCookie });

  return methodNotAllowed();
});

export const config = { path: "/api/session" };
