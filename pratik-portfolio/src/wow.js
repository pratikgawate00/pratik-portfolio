// Optional "wow" features. Each one is switched on by a class on <html>:
//   wow-cover   live circuit banner
//   wow-cmdk    Ctrl+K / ⌘K command menu
//   wow-decode  name decodes on load
//   wow-tilt    3D project cards that open a case-study panel
// All of them stay still for people who prefer reduced motion.

import { simKey, mountSim } from "./sims.js";

const root = document.documentElement;
const on = (name) => root.classList.contains(`wow-${name}`);
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Live circuit cover ---------- */

export function initCircuitCover() {
  const cover = document.querySelector(".cover");
  if (!cover || cover.querySelector("canvas.circuit")) return;
  const canvas = document.createElement("canvas");
  canvas.className = "circuit";
  canvas.setAttribute("aria-hidden", "true");
  cover.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  const STEP = 26;
  let W = 0, H = 0, dpr = 1, traces = [], pulses = [], mouse = null, visible = true, frame = 0, last = 0;

  // Small seeded random so the board looks the same on every visit.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  function build() {
    seed = 7;
    traces = [];
    const rows = Math.floor(H / STEP);
    const count = Math.max(10, Math.round(W / 70));
    for (let t = 0; t < count; t++) {
      let x = Math.round(rand() * (W / STEP)) * STEP - STEP * 3;
      let y = (1 + Math.floor(rand() * (rows - 1))) * STEP;
      const pts = [[x, y]];
      const len = 6 + Math.floor(rand() * 10);
      for (let i = 0; i < len; i++) {
        const run = (2 + Math.floor(rand() * 5)) * STEP;
        x += run;
        pts.push([x, y]);
        if (rand() < 0.55) {
          const dy = (rand() < 0.5 ? -1 : 1) * STEP * (1 + Math.floor(rand() * 2));
          const ny = Math.min(H - STEP, Math.max(STEP, y + dy));
          const d = Math.abs(ny - y);
          x += d;
          y = ny;
          pts.push([x, y]);
        }
      }
      // cumulative lengths, for moving pulses along the path
      const segs = [];
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        segs.push(l);
        total += l;
      }
      traces.push({ pts, segs, total });
    }
    pulses = [];
  }

  function resize() {
    const r = cover.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
    draw(0);
  }

  function pointAt(tr, d) {
    let acc = 0;
    for (let i = 0; i < tr.segs.length; i++) {
      if (acc + tr.segs[i] >= d) {
        const k = (d - acc) / tr.segs[i];
        const [x1, y1] = tr.pts[i];
        const [x2, y2] = tr.pts[i + 1];
        return [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k];
      }
      acc += tr.segs[i];
    }
    return tr.pts[tr.pts.length - 1];
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const tr of traces) {
      ctx.beginPath();
      tr.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.strokeStyle = "rgba(255,255,255,0.13)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // copper vias at each end
      for (const [x, y] of [tr.pts[0], tr.pts[tr.pts.length - 1]]) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.fill();
      }
    }

    // traces light up near the cursor
    if (mouse) {
      const g = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 170);
      g.addColorStop(0, "rgba(110,220,255,0.75)");
      g.addColorStop(1, "rgba(110,220,255,0)");
      ctx.save();
      ctx.strokeStyle = g;
      ctx.lineWidth = 2;
      for (const tr of traces) {
        ctx.beginPath();
        tr.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }
      ctx.restore();
    }

    // spawn and move signal pulses
    if (dt > 0 && pulses.length < Math.max(6, traces.length * 0.6) && Math.random() < 0.06) {
      const near = mouse && Math.random() < 0.6;
      let tr = traces[Math.floor(Math.random() * traces.length)];
      if (near) {
        let best = Infinity;
        for (const t of traces) {
          for (const [x, y] of t.pts) {
            const d = Math.hypot(x - mouse.x, y - mouse.y);
            if (d < best) (best = d), (tr = t);
          }
        }
      }
      pulses.push({ tr, d: 0, v: 120 + Math.random() * 140, hue: Math.random() < 0.25 ? "255,190,90" : "110,220,255" });
    }
    for (const p of pulses) {
      p.d += (p.v * dt) / 1000;
      for (let k = 0; k < 10; k++) {
        const [x, y] = pointAt(p.tr, Math.max(0, p.d - k * 5));
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.6, 2.6 - k * 0.22), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.hue},${(1 - k / 10) * 0.85})`;
        ctx.fill();
      }
      const [hx, hy] = pointAt(p.tr, p.d);
      const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, 14);
      glow.addColorStop(0, `rgba(${p.hue},0.55)`);
      glow.addColorStop(1, `rgba(${p.hue},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(hx - 14, hy - 14, 28, 28);
    }
    pulses = pulses.filter((p) => p.d < p.tr.total);
  }

  function loop(t) {
    const dt = last ? Math.min(50, t - last) : 16;
    last = t;
    if (on("cover") && visible && !document.hidden) draw(dt);
    frame = requestAnimationFrame(loop);
  }

  new ResizeObserver(resize).observe(cover);
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(cover);
  cover.addEventListener("pointermove", (e) => {
    const r = cover.getBoundingClientRect();
    mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  cover.addEventListener("pointerleave", () => (mouse = null));
  resize();
  if (!calm()) frame = requestAnimationFrame(loop);
}

/* ---------- Name decode ---------- */

export function decodeName() {
  const h1 = document.querySelector(".name");
  if (!h1 || !on("decode") || calm()) return;
  const final = h1.dataset.text || h1.textContent;
  h1.dataset.text = final;
  h1.setAttribute("aria-label", final);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@*<>/";
  const start = performance.now();
  const dur = 1100;
  const tick = (t) => {
    const k = Math.min(1, (t - start) / dur);
    const shown = Math.floor(final.length * k);
    let out = "";
    for (let i = 0; i < final.length; i++) {
      out += i < shown || final[i] === " " ? final[i] : chars[Math.floor(Math.random() * chars.length)];
    }
    h1.textContent = out;
    if (k < 1) requestAnimationFrame(tick);
    else {
      h1.textContent = final;
      h1.removeAttribute("aria-label");
    }
  };
  requestAnimationFrame(tick);
}

/* ---------- Command menu ---------- */

const extraCommands = [];
export function addCommand(cmd) {
  extraCommands.push(cmd);
}

export function initCommandMenu() {
  if (document.getElementById("cmdk")) return;
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const dlg = document.createElement("dialog");
  dlg.id = "cmdk";
  dlg.className = "cmdk";
  dlg.setAttribute("aria-label", "Command menu");
  dlg.innerHTML = `
    <div class="cmdk-in">
      <input class="cmdk-input" type="text" placeholder="Search sections and actions" aria-label="Search sections and actions" role="combobox" aria-expanded="true" aria-controls="cmdk-list" autocomplete="off">
      <ul class="cmdk-list" id="cmdk-list" role="listbox"></ul>
      <p class="cmdk-foot"><span>↑↓ to move</span><span>Enter to open</span><span>Esc to close</span></p>
    </div>`;
  document.body.appendChild(dlg);
  const input = dlg.querySelector("input");
  const list = dlg.querySelector("ul");

  const trigger = document.getElementById("cmdk-btn");
  if (trigger) trigger.querySelector(".kbd").textContent = isMac ? "⌘K" : "Ctrl K";

  const commands = () => {
    const items = [];
    for (const sec of document.querySelectorAll("main section[id]:not([hidden])")) {
      const h = sec.querySelector("h2");
      if (h) items.push({ group: "Go to", label: h.textContent.trim(), run: () => sec.scrollIntoView({ behavior: calm() ? "auto" : "smooth" }) });
    }
    const email = document.querySelector("[data-copy]")?.dataset.copy;
    if (email) {
      items.push({ group: "Actions", label: "Copy email address", run: () => navigator.clipboard?.writeText(email) });
      items.push({ group: "Actions", label: "Send an email", run: () => (location.href = `mailto:${email}`) });
    }
    const link = (text) => [...document.querySelectorAll(".props a, .chips a")].find((a) => a.textContent.trim() === text);
    for (const name of ["Résumé", "GitHub", "LinkedIn"]) {
      const a = link(name);
      if (a) items.push({ group: "Open", label: `Open ${name}`, run: () => window.open(a.href, "_blank", "noopener") });
    }
    items.push({ group: "Actions", label: root.dataset.theme === "light" ? "Switch to dark theme" : "Switch to light theme", run: () => document.getElementById("theme-toggle").click() });
    for (const x of extraCommands) if (on(x.when)) items.push(x);
    return items;
  };

  let items = [];
  let active = 0;
  const paint = () => {
    const q = input.value.trim().toLowerCase();
    const shown = items.filter((c) => !q || `${c.group} ${c.label}`.toLowerCase().includes(q));
    active = Math.min(active, Math.max(0, shown.length - 1));
    list.replaceChildren(
      ...shown.map((c, i) => {
        const li = document.createElement("li");
        li.id = `cmdk-${i}`;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", String(i === active));
        li.innerHTML = `<span class="cmdk-g"></span><span class="cmdk-l"></span>`;
        li.firstChild.textContent = c.group;
        li.lastChild.textContent = c.label;
        li.addEventListener("click", () => exec(c));
        li.addEventListener("mousemove", () => {
          if (active !== i) {
            active = i;
            paint();
          }
        });
        return li;
      }),
    );
    if (!shown.length) {
      const li = document.createElement("li");
      li.className = "cmdk-empty";
      li.textContent = "No matches. Try “projects” or “email”.";
      list.append(li);
    }
    input.setAttribute("aria-activedescendant", shown.length ? `cmdk-${active}` : "");
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
    return shown;
  };
  const exec = (c) => {
    dlg.close();
    setTimeout(() => c.run(), 60);
  };
  const open = () => {
    if (!on("cmdk") || dlg.open) return;
    items = commands();
    input.value = "";
    active = 0;
    paint();
    dlg.showModal();
    input.focus();
  };

  input.addEventListener("input", () => {
    active = 0;
    paint();
  });
  input.addEventListener("keydown", (e) => {
    const shown = paint();
    if (e.key === "ArrowDown") (active = (active + 1) % Math.max(1, shown.length)), paint(), e.preventDefault();
    else if (e.key === "ArrowUp") (active = (active - 1 + shown.length) % Math.max(1, shown.length)), paint(), e.preventDefault();
    else if (e.key === "Enter" && shown[active]) exec(shown[active]);
  });
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
  });
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
    if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
      e.preventDefault();
      open();
    }
  });
  trigger?.addEventListener("click", open);
}

/* ---------- 3D project cards and case-study panel ---------- */

let caseDlg;
function caseDialog() {
  if (caseDlg) return caseDlg;
  caseDlg = document.createElement("dialog");
  caseDlg.className = "case";
  caseDlg.innerHTML = `<div class="case-in"><button type="button" class="case-close" aria-label="Close case study">×</button><div class="case-body"></div></div>`;
  document.body.appendChild(caseDlg);
  caseDlg.querySelector(".case-close").addEventListener("click", () => caseDlg.close());
  caseDlg.addEventListener("close", () => {
    cleanupSim();
    cleanupSim = () => {};
  });
  caseDlg.addEventListener("click", (e) => {
    if (e.target === caseDlg) caseDlg.close();
  });
  return caseDlg;
}

let cleanupSim = () => {};
export function openCase(card) {
  const dlg = caseDialog();
  const body = dlg.querySelector(".case-body");
  cleanupSim();
  body.replaceChildren();
  for (const sel of [".shot", ".band", ".pbody", ".pfoot"]) {
    const el = card.querySelector(sel);
    if (el) body.appendChild(el.cloneNode(true));
  }
  body.querySelector(".case-btn")?.remove();
  const h = body.querySelector("h3");
  if (h) {
    h.id = "case-title";
    dlg.setAttribute("aria-labelledby", "case-title");
  }
  const key = simKey(card.querySelector("h3")?.textContent);
  if (on("sims") && key) {
    const wrap = document.createElement("section");
    wrap.className = "sim-wrap";
    wrap.innerHTML = `<h4>Try it live</h4><div class="sim-mount"></div>`;
    const pb = body.querySelector(".pbody");
    pb ? pb.after(wrap) : body.appendChild(wrap);
    cleanupSim = mountSim(key, wrap.querySelector(".sim-mount"));
  }
  if (!dlg.open) dlg.showModal();
  dlg.querySelector(".case-close").focus();
  if (key && on("sims")) setTimeout(() => body.querySelector(".sim-wrap")?.scrollIntoView({ block: "nearest" }), 50);
}

export function openCaseByKey(key) {
  const card = [...document.querySelectorAll(".pcard")].find((c) => simKey(c.querySelector("h3")?.textContent) === key);
  if (!card) return false;
  openCase(card);
  return true;
}

export function initTilt(scope = document) {
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  for (const card of scope.querySelectorAll(".pcard")) {
    if (card.dataset.wow) continue;
    card.dataset.wow = "1";
    // keyboard and touch way in
    if (simKey(card.querySelector("h3")?.textContent)) card.dataset.sim = "1";
    if (!card.querySelector(".case-btn")) {
      const foot = card.querySelector(".pfoot") || card;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "case-btn";
      btn.innerHTML = `<span class="cb-case">View case study</span><span class="cb-sim">Try it live</span>`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openCase(card);
      });
      foot.appendChild(btn);
    }
    card.addEventListener("click", (e) => {
      if (!on("tilt") || e.target.closest("a, button")) return;
      openCase(card);
    });
    if (!fine) continue;
    card.addEventListener("pointermove", (e) => {
      if (!on("tilt") || calm()) return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--rx", `${(0.5 - y) * 7}deg`);
      card.style.setProperty("--ry", `${(x - 0.5) * 9}deg`);
      card.style.setProperty("--gx", `${x * 100}%`);
      card.style.setProperty("--gy", `${y * 100}%`);
      card.classList.add("tilting");
    });
    card.addEventListener("pointerleave", () => {
      card.classList.remove("tilting");
      card.style.setProperty("--rx", "0deg");
      card.style.setProperty("--ry", "0deg");
    });
  }
}
