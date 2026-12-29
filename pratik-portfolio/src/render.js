// Turns content.json into HTML for each part of the page.
// Runs at build time (Node) and again in the browser when content
// changes through the admin page, so it has no dependencies.

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

// Escapes, then turns **word** into <strong>word</strong>.
const rich = (v) => esc(v).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

export const safeUrl = (u) => {
  const s = String(u ?? "").trim();
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  return /^(https?:\/\/|mailto:|tel:)/i.test(s) ? s : "";
};
const isExternal = (u) => /^https?:\/\//i.test(u);

function link(url, label, cls = "") {
  const href = safeUrl(url);
  if (!href) return esc(label);
  const ext = isExternal(href) ? ' rel="noopener" target="_blank"' : "";
  return `<a href="${esc(href)}"${cls ? ` class="${cls}"` : ""}${ext}>${esc(label)}</a>`;
}

const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const range = (a, b) => (a && b ? `${a} – ${b}` : a || b || "");
const tel = (p) => `tel:${String(p).replace(/[^\d+]/g, "")}`;

// Every tag gets the same color everywhere it appears.
const COLORS = ["blue", "green", "yellow", "orange", "purple", "pink", "red", "brown", "gray"];
function tone(word) {
  let h = 0;
  for (const ch of String(word).toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}
const tags = (list, cls = "tags") =>
  list.length ? `<ul class="${cls}">${list.map((t) => `<li class="tag t-${tone(t)}">${esc(t)}</li>`).join("")}</ul>` : "";

export function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

const ICON = {
  award: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>`,
};

export const COVER_STYLES = ["pcb", "scope", "blueprint", "copper", "waves", "plain"];

function cover(c) {
  const img = safeUrl(c.profile.cover);
  if (img) return `<img src="${esc(img)}" alt="">`;
  const style = COVER_STYLES.includes(c.profile.coverStyle) ? c.profile.coverStyle : "pcb";
  return `<div class="cover-art cs-${style}" aria-hidden="true"></div>`;
}

function profile(c) {
  const p = c.profile;
  const photo = safeUrl(p.photo);
  const initial = esc((p.name || "?").trim().charAt(0).toUpperCase());
  const links = [
    p.resume && link(p.resume, "Résumé", "chip chip-blue"),
    p.github && link(p.github, "GitHub", "chip"),
    p.linkedin && link(p.linkedin, "LinkedIn", "chip"),
  ].filter(Boolean);
  const contact = [
    p.email && link(`mailto:${p.email}`, p.email),
    p.phone && link(tel(p.phone), p.phone),
  ].filter(Boolean);
  const rows = [
    p.status && ["Status", `<span class="status"><span class="dot" aria-hidden="true"></span>${esc(p.status)}</span>`],
    p.education && ["Education", `${esc(p.education)}${p.cgpa ? `<br><span class="pill t-purple">CGPA: ${esc(p.cgpa)}</span>` : ""}`],
    p.location && ["Location", esc(p.location)],
    contact.length && ["Contact", contact.join('<span class="sep" aria-hidden="true"> · </span>')],
    links.length && ["Links", `<span class="chips">${links.join("")}</span>`],
  ].filter(Boolean);
  const stats = c.stats
    .map((s) => {
      const m = String(s.value).match(/^(\D*?)(\d+(?:\.\d+)?)(.*)$/);
      const attrs = m ? ` data-count="${esc(m[2])}" data-pre="${esc(m[1])}" data-post="${esc(m[3])}"` : "";
      return `<li><p class="stat-v"${attrs}>${esc(s.value)}</p><p class="stat-l">${esc(s.label)}</p></li>`;
    })
    .join("");
  return `
<div class="avatar rise">${photo ? `<img src="${esc(photo)}" alt="${esc(p.name)}">` : `<span>${initial}</span>`}</div>
<h1 class="name rise" data-d="1">${esc(p.name)}</h1>
${p.role ? `<p class="role rise" data-d="2">${esc(p.role)}</p>` : ""}
${rows.length ? `<dl class="props rise" data-d="3">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>` : ""}
${p.glance || stats ? `<aside class="callout glance rise" data-d="4"><div>${p.glance ? `<p><strong>At a glance:</strong> ${esc(p.glance)}</p>` : ""}${stats ? `<ul class="stats">${stats}</ul>` : ""}</div></aside>` : ""}`;
}

function summary(c) {
  const paras = String(c.profile.summary || "").split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  return paras.length ? `<blockquote class="quote rv">${paras.map((x) => `<p>${rich(x)}</p>`).join("")}</blockquote>` : "";
}

const BANDS = ["blue", "purple", "green", "orange", "pink", "red"];

function projects(c) {
  if (!c.projects.length) return "";
  const cats = [...new Set(c.projects.map((p) => p.category).filter(Boolean))];
  const filters = cats.length > 1
    ? `<div class="filters" role="group" aria-label="Filter projects">
  <button type="button" class="chip" data-filter="" aria-pressed="true">All (${c.projects.length})</button>
  ${cats.map((k) => `<button type="button" class="chip" data-filter="${esc(k)}" aria-pressed="false">${esc(k)} (${c.projects.filter((p) => p.category === k).length})</button>`).join("")}
</div>`
    : "";
  const cards = c.projects
    .map((p, i) => {
      const img = safeUrl(p.image);
      const main = p.links[0];
      return `
<article class="pcard rv" id="${esc(slug(p.title))}" data-cat="${esc(p.category)}">
  ${img ? `<img class="shot" src="${esc(img)}" alt="${esc(p.imageAlt)}" loading="lazy" decoding="async">` : ""}
  <div class="band b-${BANDS[i % BANDS.length]}">
    ${p.highlight || p.category ? `<span class="band-tag">${esc(p.highlight || p.category)}</span>` : "<span></span>"}
    ${p.date ? `<span class="mono">${esc(p.date)}</span>` : ""}
  </div>
  <div class="pbody">
    <h3>${esc(p.title)}</h3>
    ${p.role ? `<p class="meta">${esc(p.role)}</p>` : ""}
    ${p.summary ? `<p class="psum">${rich(p.summary)}</p>` : ""}
    ${p.points.length ? `<ul class="points">${p.points.map((x) => `<li>${rich(x)}</li>`).join("")}</ul>` : ""}
    ${tags(p.tech)}
  </div>
  ${p.tagline || main ? `<div class="pfoot"><span>${esc(p.tagline)}</span>${p.links.map((l) => link(l.url, l.label, "go")).join("")}</div>` : ""}
</article>`;
    })
    .join("");
  const rows = c.projects
    .map(
      (p) => `<tr data-cat="${esc(p.category)}"><td><strong>${esc(p.title)}</strong>${p.highlight ? `<br><span class="muted">${esc(p.highlight)}</span>` : ""}</td><td>${esc(p.category)}</td><td>${esc(p.tech.slice(0, 4).join(", "))}${p.tech.length > 4 ? "…" : ""}</td><td class="mono nowrap">${esc(p.date)}</td><td>${p.links[0] ? link(p.links[0].url, "Open", "go") : ""}</td></tr>`,
    )
    .join("");
  return `
<div class="pcontrols rv">
  ${filters}
  <div class="views" role="group" aria-label="Layout">
    <button type="button" class="chip" data-view="gallery" aria-pressed="true">▦ Gallery</button>
    <button type="button" class="chip" data-view="table" aria-pressed="false">☰ Table</button>
  </div>
</div>
<div class="gallery">${cards}</div>
<div class="table-wrap"><table class="ptable"><thead><tr><th>Project</th><th>Type</th><th>Built with</th><th>Date</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function experience(c) {
  if (!c.experience.length) return "";
  return `<div class="stack">${c.experience
    .map((e, i) => {
      const badge = e.badge || (/^b\.?\s?tech|bachelor|degree/i.test(e.role) && c.profile.cgpa ? `CGPA: ${c.profile.cgpa}` : "");
      return `
<article class="card ecard rv">
  <h3>${esc(e.role)}</h3>
  <p class="org">${esc([e.org, e.place].filter(Boolean).join(", "))}</p>
  ${e.summary ? `<p class="esum">${rich(e.summary)}</p>` : ""}
  ${e.points.length ? `<ul class="points">${e.points.map((x) => `<li>${rich(x)}</li>`).join("")}</ul>` : ""}
  ${tags(e.tech)}
  ${range(e.start, e.end) || badge ? `<div class="erow"><span class="mono">${esc(range(e.start, e.end))}</span>${badge ? `<span class="pill t-${i % 2 ? "blue" : "green"}">${esc(badge)}</span>` : ""}</div>` : ""}
</article>`;
    })
    .join("")}</div>`;
}

function publications(c) {
  if (!c.publications.length) return "";
  const parts = String(c.profile.name || "").trim().split(/\s+/);
  const me = parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : "";
  return `<ul class="card rows">${c.publications
    .map((p) => {
      let authors = esc(p.authors);
      if (me) authors = authors.replace(esc(me), `<strong>${esc(me)}</strong>`);
      return `<li class="rv"><div><p class="row-t">${esc(p.title)}</p><p class="row-s">${[esc(p.venue), esc(p.details)].filter(Boolean).join(", ")}</p>${authors ? `<p class="row-s">${authors}</p>` : ""}${safeUrl(p.url) ? `<p class="row-link">${link(p.url, "Read the paper", "go")}</p>` : ""}</div><span class="mono">${esc(p.date)}</span></li>`;
    })
    .join("")}</ul>`;
}

function skills(c) {
  if (!c.toolkit.length) return "";
  return `<div class="card groups rv">${c.toolkit.map((t) => `<div class="group"><h3>${esc(t.group)}</h3>${tags(t.items)}</div>`).join("")}</div>`;
}

function certifications(c) {
  const items = c.recognition.filter((r) => r.kind === "certification");
  if (!items.length) return "";
  return `<ul class="card rows">${items
    .map((r) => `<li class="rv"><div><p class="row-t">${esc(r.title)}</p>${r.issuer ? `<p class="row-s">${esc(r.issuer)}</p>` : ""}</div><span class="mono">${esc(r.date)}</span></li>`)
    .join("")}</ul>`;
}

function achievements(c) {
  const items = c.recognition.filter((r) => r.kind === "award");
  if (!items.length) return "";
  return `<div class="stack">${items
    .map((r) => `<aside class="callout has-icon rv"><span class="aicon" aria-hidden="true">${ICON.award}</span><p><strong>${esc(r.title)}</strong>${r.issuer ? `, ${esc(r.issuer)}` : ""}${r.date ? ` <span class="muted">(${esc(r.date)})</span>` : ""}</p></aside>`)
    .join("")}</div>`;
}

function contact(c) {
  const p = c.profile;
  const btns = [
    p.email && `<button type="button" class="chip" data-copy="${esc(p.email)}">${ICON.copy}<span>Copy email</span></button>`,
    p.email && link(`mailto:${p.email}`, "Email", "chip chip-blue"),
    p.phone && link(tel(p.phone), p.phone, "chip"),
    p.github && link(p.github, "GitHub", "chip"),
    p.linkedin && link(p.linkedin, "LinkedIn", "chip"),
    p.resume && link(p.resume, "Résumé", "chip chip-blue"),
  ].filter(Boolean);
  return btns.length ? `<div class="chips">${btns.join("")}</div>` : "";
}

function footer(c) {
  return `<p>© ${new Date().getFullYear()} · ${esc(c.profile.name)}</p>${c.profile.location ? `<p>${esc(c.profile.location)}</p>` : ""}`;
}

export const SECTIONS = ["summary", "projects", "experience", "publications", "skills", "certifications", "achievements"];

export function renderSlots(content) {
  return {
    cover: cover(content),
    profile: profile(content),
    summary: summary(content),
    projects: projects(content),
    experience: experience(content),
    publications: publications(content),
    skills: skills(content),
    certifications: certifications(content),
    achievements: achievements(content),
    contact: contact(content),
    footer: footer(content),
  };
}
