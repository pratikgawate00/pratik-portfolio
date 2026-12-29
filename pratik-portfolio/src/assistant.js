// "Ask about Pratik": a chat assistant that answers from the portfolio itself.
// It asks /api/ask first (an AI model, when a key is set on Netlify) and falls
// back to the built-in answers below, so it always works, even offline.

const root = document.documentElement;
const on = () => root.classList.contains("wow-ai");
let site = null;
let kb = [];

/* ---------- Built-in answers ---------- */

const STOP = new Set("a an the is are was were be been do does did has have had he his him she her they it its of to in on at for with and or by from about what which whom how when where why can could would should will tell me you your please any some much many there this that these those know show give list i im i'm pratik pratiks gawate".split(" "));
const stem = (w) => (w.length > 4 && w.endsWith("es") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w);
const plain = (s) => String(s ?? "").replace(/\*\*/g, "");
function words(s) {
  return new Set(plain(s).toLowerCase().replace(/[’']/g, "").split(/[^a-z0-9+#]+/).filter((w) => w && !STOP.has(w)).map(stem).filter((w) => w && !STOP.has(w)));
}
const range = (a, b) => (a && b ? `${a} to ${b}` : a || b || "");
const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function buildKB(c) {
  const p = c.profile;
  const facts = [];
  const add = (cat, text, keys, href, label) => facts.push({ cat, text, keys: words(`${keys} ${text}`), href, label });

  add("about", `${p.name}: ${p.role}. ${plain(p.glance)}`, "who about introduce background himself profile overview summary", "#summary", "Summary");
  if (p.status) add("status", `Yes. He's ${p.status.charAt(0).toLowerCase()}${p.status.slice(1)}. You can reach him at ${p.email}.`, "available availability open internship intern hire hiring job opportunity freelance collaborate work remote", "#contact", "Contact");
  if (p.education) add("education", `He's studying at ${p.education.replace(/ — /, ": ")}${p.cgpa ? `, with a CGPA of ${p.cgpa}` : ""}.`, "education study studying college university degree btech b.tech graduate graduation year student cgpa gpa grade mit adt", "#experience", "Education");
  add("contact", `Email ${p.email}${p.phone ? ` or call ${p.phone}` : ""}. His LinkedIn and GitHub are linked in the Contact section, and you can also send a message from the form there.`, "contact email mail reach phone call number linkedin github message connect", "#contact", "Contact");
  if (p.location) add("location", `He's based in ${p.location}, and open to remote work.`, "location based live city where pune india relocate", "#top", "Profile");

  for (const x of c.projects) {
    const keys = `${x.title} ${x.category} ${x.highlight} ${x.tech.join(" ")} ${x.points.join(" ")} ${x.summary} project built build`;
    add("project", `${x.title}: ${plain(x.summary)}${x.highlight ? ` (${x.highlight}.)` : ""} Built with ${list(x.tech)}.`, keys, `#${slug(x.title)}`, x.title);
  }
  for (const e of c.experience) {
    const isEdu = /b\.?\s?tech|degree|bachelor/i.test(e.role);
    if (isEdu) continue;
    add("experience", `${e.role} at ${e.org}${range(e.start, e.end) ? ` (${range(e.start, e.end)})` : ""}. ${plain(e.summary)}${e.tech.length ? ` Skills: ${list(e.tech)}.` : ""}`, `${e.role} ${e.org} ${e.tech.join(" ")} ${e.points.join(" ")} experience intern internship work job role company`, "#experience", "Experience");
  }
  for (const r of c.recognition) {
    const award = r.kind === "award";
    add(award ? "award" : "cert", `${r.title}, ${r.issuer}${r.date ? ` (${r.date})` : ""}.`, `${r.title} ${r.issuer} ${award ? "award won win prize achievement recognition competition hackathon" : "certification certificate certified course coursera credential"}`, award ? "#achievements" : "#certifications", award ? "Achievements" : "Certifications");
  }
  for (const x of c.publications) add("paper", `"${x.title}", ${x.venue}${x.date ? `, ${x.date}` : ""}.`, `${x.title} ${x.venue} paper publication published research journal conference symposium`, "#publications", "Publications");
  for (const t of c.toolkit) add("skill", `${t.group}: ${list(t.items)}.`, `${t.group} ${t.items.join(" ")} skill skills tool tools know language languages technology stack experience proficient`, "#skills", "Skills");
  return facts;
}

const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

const LISTS = {
  project: (fs) => `He has ${fs.length} projects: ${list(fs.map((f) => f.label))}. Ask about any of them for details.`,
  award: (fs) => `His awards: ${list(fs.map((f) => f.text.replace(/\.$/, "")))}.`,
  cert: (fs) => `His certifications: ${list(fs.map((f) => f.text.replace(/\.$/, "")))}.`,
  paper: (fs) => `He has ${fs.length} papers: ${list(fs.map((f) => f.text.replace(/\.$/, "")))}.`,
  experience: (fs) => `His experience: ${list(fs.map((f) => f.text.split(". ")[0]))}.`,
  skill: (fs) => `In short: ${fs.map((f) => f.text).join(" ")}`,
};
const CAT_WORDS = {
  project: ["project", "built", "build", "made", "work"],
  award: ["award", "won", "win", "achievement", "prize", "recognition"],
  cert: ["certification", "certificate", "course", "certified"],
  paper: ["paper", "publication", "published", "research"],
  experience: ["experience", "internship", "intern", "job", "worked", "work"],
  skill: ["skill", "tool", "language", "technology", "stack", "know"],
};

export function localAnswer(question) {
  const q = words(question);
  const raw = String(question).toLowerCase();
  if (!q.size) return { text: "Ask me anything about Pratik’s projects, skills, experience or how to contact him.", links: [] };
  if (/\b(hi|hello|hey|namaste)\b/.test(raw) && q.size <= 2) return { text: `Hi! I can tell you about ${site.profile.name.split(" ")[0]}’s projects, skills, awards, experience and how to reach him. What would you like to know?`, links: [] };

  if (/\b(c?gpa|grade|marks|percentage)\b/.test(raw) && !site.profile.cgpa) {
    return { text: `His CGPA isn’t listed on the portfolio. You can ask him directly at ${site.profile.email}.`, links: [{ href: "#contact", label: "Contact" }] };
  }

  // "Does he know X?" / "Which X tools…": look inside the skill lists first.
  const GENERIC = new Set(["know", "skill", "tool", "use", "used", "using", "language", "technology", "stack", "experience", "familiar", "work", "worked", "good", "proficient", "does", "he", "which", "kind", "type"]);
  const asksSkill = /\b(know|knows|skills?|tools?|use|uses|languages?|familiar|proficient|stack|experience with|worked with)\b/.test(raw);
  if (asksSkill) {
    const specific = [...q].filter((w) => !GENERIC.has(w));
    if (specific.length) {
      const groups = kb.filter((f) => f.cat === "skill" && specific.some((w) => f.keys.has(w)));
      if (groups.length && groups.length < kb.filter((f) => f.cat === "skill").length) {
        return { text: `Yes. ${groups.map((g) => g.text).join(" ")}`, links: [{ href: "#skills", label: "Skills" }] };
      }
      const hit = kb.some((f) => f.cat !== "skill" && specific.some((w) => f.keys.has(w)));
      if (!hit && specific.length === 1) {
        const langs = kb.find((f) => f.cat === "skill" && /^Languages/i.test(f.text));
        return { text: `I don’t see ${question.match(new RegExp(specific[0], "i"))?.[0] || specific[0]} in his portfolio.${langs ? ` ${langs.text}` : ""}`, links: [{ href: "#skills", label: "Skills" }] };
      }
    }
  }

  const scored = kb.map((f) => {
    let s = 0;
    for (const w of q) if (f.keys.has(w)) s += /\d/.test(w) || w.length > 6 ? 2 : 1;
    return { f, s };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);

  // "What projects / awards / skills…" with nothing more specific: list them.
  for (const [cat, cw] of Object.entries(CAT_WORDS)) {
    if (!cw.some((w) => raw.includes(w))) continue;
    const inCat = kb.filter((f) => f.cat === cat);
    const top = scored[0];
    const specific = top && top.f.cat === cat && top.s >= 3 && (scored[1]?.s ?? 0) < top.s;
    if (inCat.length > 1 && !specific && (!top || top.s <= 2 || top.f.cat === cat || cat === "skill")) {
      return { text: LISTS[cat](inCat), links: [{ href: inCat[0].href.startsWith("#") && cat === "project" ? "#projects" : inCat[0].href, label: cat === "project" ? "Projects" : inCat[0].label }] };
    }
  }

  if (!scored.length) return { text: `I don’t have that in his portfolio. You can ask him directly at ${site.profile.email}.`, links: [{ href: "#contact", label: "Contact" }] };
  const best = scored[0];
  const picks = [best.f];
  const second = scored[1];
  const pair = new Set(["project", "paper"]);
  if (second && second.s >= best.s - 1 && second.s >= 2 && pair.has(best.f.cat) && pair.has(second.f.cat)) picks.push(second.f);
  const links = [];
  for (const f of picks) if (!links.some((l) => l.href === f.href)) links.push({ href: f.href, label: f.label.length > 32 ? "See project" : f.label });
  return { text: picks.map((f) => f.text).join(" "), links };
}

/* ---------- Chat panel ---------- */

let panel, log, input, form;
const SUGGEST = ["Is he open to internships?", "What has he built with ESP32?", "What awards has he won?", "Which PCB tools does he use?", "How can I contact him?"];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function addMsg(who, text, links = [], animate = false) {
  const m = el("div", `msg ${who}`);
  const p = el("p");
  m.appendChild(p);
  log.appendChild(m);
  const finish = () => {
    if (links.length) {
      const row = el("div", "msg-links");
      for (const l of links) {
        const a = el("a", "chip", l.label);
        a.href = l.href;
        a.addEventListener("click", () => setTimeout(close, 50));
        row.appendChild(a);
      }
      m.appendChild(row);
    }
    log.scrollTop = log.scrollHeight;
  };
  if (!animate || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    p.textContent = text;
    finish();
    return Promise.resolve();
  }
  return new Promise((done) => {
    let i = 0;
    const step = () => {
      i = Math.min(text.length, i + 3);
      p.textContent = text.slice(0, i);
      log.scrollTop = log.scrollHeight;
      if (i < text.length) setTimeout(step, 14);
      else {
        finish();
        done();
      }
    };
    step();
  });
}

async function answer(question) {
  let text = null;
  let links = [];
  let source = "offline";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 13000);
    const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question }), signal: ctrl.signal });
    clearTimeout(t);
    if (res.ok) {
      const data = await res.json();
      if (data.answer) {
        text = data.answer;
        source = "ai";
      }
    }
  } catch {}
  if (!text) ({ text, links } = localAnswer(question));
  else links = localAnswer(question).links;
  return { text, links, source };
}

export async function ask(question, { speak = false } = {}) {
  if (!panel) return null;
  open();
  addMsg("me", question);
  const typing = el("div", "msg bot typing");
  typing.innerHTML = "<span></span><span></span><span></span>";
  log.appendChild(typing);
  log.scrollTop = log.scrollHeight;
  const res = await answer(question);
  typing.remove();
  await addMsg("bot", res.text, res.links, true);
  if (speak && "speechSynthesis" in window) {
    const u = new SpeechSynthesisUtterance(res.text);
    u.lang = "en-IN";
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }
  return res;
}

function open() {
  if (!on()) return;
  panel.hidden = false;
  requestAnimationFrame(() => panel.classList.add("open"));
  document.getElementById("ai-fab")?.setAttribute("aria-expanded", "true");
  setTimeout(() => input.focus(), 120);
}
function close() {
  panel.classList.remove("open");
  document.getElementById("ai-fab")?.setAttribute("aria-expanded", "false");
  setTimeout(() => (panel.hidden = true), 200);
}

export function setSiteData(data) {
  site = data;
  kb = buildKB(data);
}

export function initAssistant(data) {
  setSiteData(data);
  if (panel) return;
  const fab = el("button", "ai-fab");
  fab.id = "ai-fab";
  fab.type = "button";
  fab.setAttribute("aria-expanded", "false");
  fab.setAttribute("aria-controls", "ai-panel");
  fab.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg><span>Ask about ${data.profile.name.split(" ")[0]}</span>`;

  panel = el("section", "ai-panel");
  panel.id = "ai-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Ask about Pratik");
  panel.innerHTML = `
    <header class="ai-head">
      <div><p class="ai-title">Ask about ${data.profile.name.split(" ")[0]}</p><p class="ai-sub">Answers come from this portfolio</p></div>
      <button type="button" class="ai-close" aria-label="Close assistant">×</button>
    </header>
    <div class="ai-log" role="log" aria-live="polite"></div>
    <div class="ai-suggest"></div>
    <form class="ai-form">
      <label class="sr-only" for="ai-input">Your question</label>
      <input id="ai-input" type="text" maxlength="300" autocomplete="off" placeholder="Ask anything about ${data.profile.name.split(" ")[0]}">
      <button type="submit" aria-label="Send question"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
    </form>`;
  log = panel.querySelector(".ai-log");
  input = panel.querySelector("input");
  form = panel.querySelector("form");
  const sug = panel.querySelector(".ai-suggest");
  for (const s of SUGGEST) {
    const b = el("button", "chip", s);
    b.type = "button";
    b.addEventListener("click", () => ask(s));
    sug.appendChild(b);
  }
  addMsg("bot", `Hi! I’m ${data.profile.name.split(" ")[0]}’s portfolio assistant. Ask me about his projects, skills, awards or how to reach him.`);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    input.value = "";
    ask(q);
  });
  panel.querySelector(".ai-close").addEventListener("click", close);
  panel.addEventListener("keydown", (e) => e.key === "Escape" && close());
  fab.addEventListener("click", () => (panel.hidden ? open() : close()));
  document.body.append(fab, panel);
}

export const openAssistant = open;
