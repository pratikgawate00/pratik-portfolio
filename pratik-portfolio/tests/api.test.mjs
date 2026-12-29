// Run with: npm test
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

let contact, session, content, messages;

before(async () => {
  process.env.LOCAL_BLOBS_DIR = await mkdtemp(path.join(tmpdir(), "portfolio-test-"));
  process.env.ADMIN_PASSWORD = "correct horse battery staple";
  process.env.SESSION_SECRET = "x".repeat(64);
  contact = (await import("../netlify/functions/contact.mjs")).default;
  session = (await import("../netlify/functions/session.mjs")).default;
  content = (await import("../netlify/functions/content.mjs")).default;
  messages = (await import("../netlify/functions/messages.mjs")).default;
});

const post = (url, body, headers = {}) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

async function login() {
  const res = await session(post("/api/session", { password: process.env.ADMIN_PASSWORD }), { ip: "1.1.1.1" });
  assert.equal(res.status, 200);
  return res.headers.get("set-cookie").split(";")[0];
}

test("contact form rejects a missing email", async () => {
  const res = await contact(post("/api/contact", { name: "A", email: "nope", message: "Hello there, Pratik" }), { ip: "2.2.2.2" });
  assert.equal(res.status, 422);
});

test("contact form saves a valid message, admin can read it", async () => {
  const res = await contact(post("/api/contact", { name: "Recruiter", email: "r@example.com", message: "Let's talk about an internship." }), { ip: "3.3.3.3" });
  assert.equal(res.status, 200);
  const cookie = await login();
  const list = await messages(new Request("http://localhost/api/messages", { headers: { cookie } }), { params: {} });
  const { messages: all } = await list.json();
  assert.equal(all.length, 1);
  assert.equal(all[0].name, "Recruiter");
});

test("honeypot submissions are dropped silently", async () => {
  const res = await contact(post("/api/contact", { name: "Bot", email: "b@example.com", message: "Buy cheap things now", website: "spam" }), { ip: "4.4.4.4" });
  assert.equal(res.status, 200);
});

test("contact form is rate limited", async () => {
  let last;
  for (let i = 0; i < 6; i++) last = await contact(post("/api/contact", { name: "N", email: "n@example.com", message: "Message number " + i }), { ip: "5.5.5.5" });
  assert.equal(last.status, 429);
});

test("wrong password is refused", async () => {
  const res = await session(post("/api/session", { password: "guess" }), { ip: "6.6.6.6" });
  assert.equal(res.status, 401);
});

test("messages need a login", async () => {
  const res = await messages(new Request("http://localhost/api/messages"), { params: {} });
  assert.equal(res.status, 401);
});

test("saving content needs the admin header and is validated", async () => {
  const cookie = await login();
  const current = await (await content(new Request("http://localhost/api/content"))).json();

  const noHeader = new Request("http://localhost/api/content", { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(current) });
  assert.equal((await content(noHeader)).status, 403);

  const bad = structuredClone(current);
  bad.profile.github = "javascript:alert(1)";
  const badReq = new Request("http://localhost/api/content", { method: "PUT", headers: { cookie, "content-type": "application/json", "x-requested-with": "admin" }, body: JSON.stringify(bad) });
  assert.equal((await content(badReq)).status, 422);

  current.profile.status = "Open to internships for summer";
  const ok = new Request("http://localhost/api/content", { method: "PUT", headers: { cookie, "content-type": "application/json", "x-requested-with": "admin" }, body: JSON.stringify(current) });
  const saved = await (await content(ok)).json();
  assert.equal(saved.profile.status, "Open to internships for summer");
  assert.equal(saved.source, "admin");
});

test("assistant moves to the next Gemini model when the first is busy", async () => {
  const ask = (await import("../netlify/functions/ask.mjs")).default;
  process.env.GEMINI_API_KEY = "test-key";
  const realFetch = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url, init) => {
    asked.push(String(url).match(/models\/([^:]+):/)[1]);
    if (asked.length === 1) return new Response(JSON.stringify({ error: { message: "high demand" } }), { status: 503 });
    const body = JSON.parse(init.body);
    assert.equal(body.generationConfig.thinkingConfig.thinkingLevel, "low");
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Pratik builds IoT hardware." }] } }] }), { status: 200 });
  };
  try {
    const res = await ask(post("/api/ask", { question: "What does Pratik build?" }), { ip: "2.2.2.2" });
    const data = await res.json();
    assert.equal(data.source, "ai");
    assert.equal(data.answer, "Pratik builds IoT hardware.");
    assert.deepEqual(asked, ["gemini-3.5-flash-lite", "gemini-3.6-flash"]);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.GEMINI_API_KEY;
  }
});
