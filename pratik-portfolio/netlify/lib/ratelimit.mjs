import crypto from "node:crypto";
import { store } from "./store.mjs";
import { HttpError } from "./http.mjs";

// Counts attempts per visitor in a time window. IPs are stored hashed.
export async function rateLimit(bucket, ip, { limit, windowSec, message }) {
  const s = await store("ratelimits");
  const key = `${bucket}/${crypto.createHash("sha256").update(String(ip)).digest("hex").slice(0, 32)}`;
  const now = Date.now();
  let rec = await s.get(key, { type: "json" });
  if (!rec || rec.reset < now) rec = { count: 0, reset: now + windowSec * 1000 };
  rec.count += 1;
  await s.setJSON(key, rec);
  if (rec.count > limit) {
    const mins = Math.max(1, Math.ceil((rec.reset - now) / 60000));
    throw new HttpError(429, `${message} Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }
}
