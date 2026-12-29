import { renderSlots, SECTIONS } from "./render.js";
import { initCircuitCover, decodeName, initCommandMenu, initTilt, openCaseByKey, addCommand } from "./wow.js";
import { initAssistant, setSiteData, ask, openAssistant } from "./assistant.js";
import { initVoice, startVoice } from "./voice.js";
import { initLedMatrix, openSnake } from "./led.js";
import { live } from "./sims.js";

const root = document.documentElement;
root.classList.add("ready");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Dark / light switch, remembered in this browser. */
{
  const btn = document.getElementById("theme-toggle");
  const meta = document.querySelector('meta[name="theme-color"]');
  const paint = () => {
    const dark = root.dataset.theme !== "light";
    btn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    if (meta) meta.content = dark ? "#191919" : "#ffffff";
  };
  btn.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    try {
      localStorage.setItem("theme", root.dataset.theme);
    } catch {}
    paint();
  });
  paint();
}

/* Reading progress bar under the header. */
{
  const bar = document.getElementById("progress");
  let frame = 0;
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
  };
  addEventListener("scroll", () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  }, { passive: true });
  addEventListener("resize", update);
  update();
}

/* Blocks fade up as they scroll into view. */
const revealer =
  "IntersectionObserver" in window
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.classList.add("in");
            revealer.unobserve(e.target);
          }
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
      )
    : null;

function initReveal(scope = document, instant = false) {
  for (const el of scope.querySelectorAll(".rv:not(.in)")) {
    if (instant || !revealer) {
      el.classList.add("in");
      continue;
    }
    const sibs = [...el.parentElement.children].filter((x) => x.classList.contains("rv"));
    const i = sibs.indexOf(el);
    if (i > 0) el.style.transitionDelay = `${Math.min(i, 5) * 60}ms`;
    revealer.observe(el);
  }
}

/* Stats count up the first time they're seen. */
function initCount(scope = document) {
  if (calm || !("IntersectionObserver" in window)) return;
  const run = (el) => {
    const target = Number(el.dataset.count);
    const decimals = (el.dataset.count.split(".")[1] || "").length;
    const { pre = "", post = "" } = el.dataset;
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / 1300);
      el.textContent = `${pre}${(target * (1 - (1 - k) ** 3)).toFixed(decimals)}${post}`;
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        run(e.target);
        io.unobserve(e.target);
      }
    },
    { threshold: 0.6 },
  );
  for (const el of scope.querySelectorAll(".stat-v[data-count]")) io.observe(el);
}

/* Projects: filter chips and gallery / table switch. */
{
  const sec = document.getElementById("projects");
  sec.addEventListener("click", (e) => {
    const f = e.target.closest("[data-filter]");
    if (f) {
      for (const b of sec.querySelectorAll("[data-filter]")) b.setAttribute("aria-pressed", String(b === f));
      const cat = f.dataset.filter;
      for (const el of sec.querySelectorAll(".pcard, .ptable tbody tr")) {
        el.hidden = Boolean(cat) && el.dataset.cat !== cat;
        el.classList.add("in");
      }
      return;
    }
    const v = e.target.closest("[data-view]");
    if (v) {
      for (const b of sec.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", String(b === v));
      sec.classList.toggle("view-table", v.dataset.view === "table");
      sec.classList.toggle("view-gallery", v.dataset.view !== "table");
    }
  });
}

/* Copy email button. */
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-copy]");
  if (!btn) return;
  const label = btn.querySelector("span");
  const old = label.textContent;
  try {
    await navigator.clipboard.writeText(btn.dataset.copy);
    label.textContent = "Copied";
  } catch {
    label.textContent = btn.dataset.copy;
  }
  setTimeout(() => (label.textContent = old), 2200);
});

initReveal();
initCount();
initCircuitCover();
initCommandMenu();
initTilt();
decodeName();

/* Assistant, voice, simulators, LED matrix */
let siteData = null;
try {
  siteData = JSON.parse(document.getElementById("site-data")?.textContent || "null");
} catch {}
if (siteData) initAssistant(siteData);
const flashLink = (name) => {
  const a = [...document.querySelectorAll(".props a, .chips a")].find((x) => x.textContent.trim() === name);
  if (!a) return;
  a.scrollIntoView({ behavior: "smooth", block: "center" });
  a.classList.remove("flash");
  void a.offsetWidth;
  a.classList.add("flash");
  a.focus({ preventScroll: true });
};
initVoice({ ask, openSim: (k) => openCaseByKey(k), setDevice: (id, v) => live.setDevice?.(id, v), openSnake, link: flashLink });
initLedMatrix();
addCommand({ when: "ai", group: "Ask", label: "Ask the assistant a question", run: openAssistant });
addCommand({ when: "voice", group: "Voice", label: "Start voice control", run: startVoice });
addCommand({ when: "sims", group: "Try", label: "Bumper car simulator", run: () => openCaseByKey("car") });
addCommand({ when: "sims", group: "Try", label: "Cable fault locator simulator", run: () => openCaseByKey("cable") });
addCommand({ when: "sims", group: "Try", label: "Patient monitor simulator", run: () => openCaseByKey("patient") });
addCommand({ when: "sims", group: "Try", label: "Smart home simulator", run: () => openCaseByKey("home") });
addCommand({ when: "led", group: "Play", label: "Play Snake on the LED matrix", run: openSnake });

/* Content edited in /admin shows up without a redeploy. */
{
  const apply = (content) => {
    const html = renderSlots(content);
    for (const [name, value] of Object.entries(html)) {
      const slot = document.querySelector(`[data-slot="${name}"]`);
      if (!slot) continue;
      slot.innerHTML = value;
      if (SECTIONS.includes(name)) document.getElementById(name).hidden = !value.trim();
      for (const el of slot.querySelectorAll(".rise")) el.style.animation = "none";
      initReveal(slot, true);
      initCount(slot);
      initTilt(slot);
    }
    setSiteData(content);
    const resume = document.getElementById("resume-btn");
    if (content.profile.resume) resume.href = content.profile.resume;
    document.body.dataset.updated = content.updatedAt;
  };

  fetch("/api/content", { headers: { accept: "application/json" } })
    .then((r) => (r.ok ? r.json() : null))
    .then((content) => {
      if (content && content.profile && content.updatedAt !== document.body.dataset.updated) apply(content);
    })
    .catch(() => {});
}

/* Contact form */
{
  const form = document.getElementById("contact-form");
  const status = form.querySelector(".form-status");
  const button = form.querySelector("button[type=submit]");
  const email = () => document.querySelector("[data-copy]")?.dataset.copy || "my email";
  const say = (msg, isError = false) => {
    status.textContent = msg;
    status.classList.toggle("err", isError);
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const problems = [];
    const check = (id, ok, msg) => {
      const el = form.querySelector(`#${id}`);
      el.setAttribute("aria-invalid", String(!ok));
      if (!ok) problems.push([el, msg]);
    };
    check("cf-name", data.name.trim().length > 0, "Add your name.");
    check("cf-email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim()), "Add an email address I can reply to.");
    check("cf-message", data.message.trim().length >= 10, "Write a message of at least 10 characters.");
    if (problems.length) {
      say(problems[0][1], true);
      problems[0][0].focus();
      return;
    }

    button.disabled = true;
    say("Sending…");
    let error = "The message couldn’t be sent.";
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.ok) {
        form.reset();
        say("Message sent. I’ll reply by email.");
        error = "";
      } else if (body.error) {
        error = body.error;
      }
    } catch {
      // network error or no backend (static preview): keep the default message
    }
    if (error) say(`${error} You can also write to ${email()}.`, true);
    button.disabled = false;
  });
}
