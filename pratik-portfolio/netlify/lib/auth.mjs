// Single-admin login: one password (ADMIN_PASSWORD) and a signed,
// HttpOnly session cookie. No user table, nothing to leak.
import crypto from "node:crypto";
import { HttpError } from "./http.mjs";

const COOKIE = "pg_session";
const MAX_AGE = 60 * 60 * 24 * 7; // 7 days

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new HttpError(500, "SESSION_SECRET isn’t set. Add a random value of 32+ characters in Netlify’s environment variables.");
  return s;
}

const mac = (body) => crypto.createHmac("sha256", secret()).update(body).digest("base64url");

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(body)}`;
}

function verify(token) {
  const [body, sig] = String(token).split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(mac(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return payload.exp > Date.now() / 1000 ? payload : null;
  } catch {
    return null;
  }
}

export function passwordMatches(input) {
  const real = process.env.ADMIN_PASSWORD;
  if (!real) throw new HttpError(500, "ADMIN_PASSWORD isn’t set. Add it in Netlify’s environment variables.");
  const a = crypto.createHash("sha256").update(String(input ?? "")).digest();
  const b = crypto.createHash("sha256").update(real).digest();
  return crypto.timingSafeEqual(a, b);
}

export function sessionCookie() {
  const token = sign({ sub: "admin", exp: Math.floor(Date.now() / 1000) + MAX_AGE });
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${MAX_AGE}`;
}

export const clearedCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export function isAdmin(req) {
  const pair = (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return Boolean(pair && verify(pair.slice(COOKIE.length + 1)));
}

// Every admin-only call goes through this. Writes also need a header that a
// cross-site form can't send, on top of the SameSite cookie.
export function requireAdmin(req) {
  if (!isAdmin(req)) throw new HttpError(401, "Your session has ended. Log in again.");
  if (!["GET", "HEAD"].includes(req.method) && req.headers.get("x-requested-with") !== "admin") {
    throw new HttpError(403, "This request is missing the admin header.");
  }
}
