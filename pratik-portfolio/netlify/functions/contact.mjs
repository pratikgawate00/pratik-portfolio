// POST /api/contact   saves a message from the contact form and emails it to you
import crypto from "node:crypto";
import { store } from "../lib/store.mjs";
import { json, readJSON, handler, methodNotAllowed, clientIp, HttpError } from "../lib/http.mjs";
import { rateLimit } from "../lib/ratelimit.mjs";

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const clean = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);

// Optional: email each message to you through Resend (free tier is enough).
// Set RESEND_API_KEY and CONTACT_TO_EMAIL in Netlify. Without them,
// messages are still saved and shown in /admin.
async function notify(msg) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO_EMAIL;
  if (!key || !to) return;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM_EMAIL || "Portfolio <onboarding@resend.dev>",
      to: [to],
      reply_to: msg.email,
      subject: `Portfolio message from ${msg.name}`,
      text: `${msg.message}\n\n${msg.name} <${msg.email}>\nSent from the contact form on your portfolio.`,
    }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${await res.text()}`);
}

export default handler(async (req, context) => {
  if (req.method !== "POST") return methodNotAllowed();
  const body = await readJSON(req, 20_000);

  // Bots fill the hidden "website" field; pretend it worked.
  if (body.website) return json({ ok: true });

  const name = clean(body.name, 100);
  const email = clean(body.email, 200);
  const message = clean(body.message, 5000);
  if (!name) throw new HttpError(422, "Add your name.");
  if (!EMAIL.test(email)) throw new HttpError(422, "Add an email address I can reply to.");
  if (message.length < 10) throw new HttpError(422, "Write a message of at least 10 characters.");

  await rateLimit("contact", clientIp(req, context), { limit: 5, windowSec: 3600, message: "Too many messages from this connection." });

  const createdAt = new Date().toISOString();
  const id = `${createdAt.replace(/[:.]/g, "-")}-${crypto.randomBytes(4).toString("hex")}`;
  const msg = { id, name, email, message, createdAt, read: false };
  await (await store("messages")).setJSON(id, msg);

  try {
    await notify(msg);
  } catch (err) {
    console.error("Email notification failed:", err.message);
  }
  return json({ ok: true });
});

export const config = { path: "/api/contact" };
