// Builds the static site into dist/.
// The page is pre-rendered from content/content.json so it loads fast and
// reads well without JavaScript; edits made in /admin are fetched on top.
import { readFile, writeFile, mkdir, cp, rm, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");

const load = (rel) => import(`${pathToFileURL(path.join(root, rel)).href}?v=${Date.now()}`);

export async function build({ demo = false } = {}) {
  const { renderSlots, esc, safeUrl, SECTIONS } = await load("src/render.js");
  const { normalizeContent } = await load("src/schema.js");

  const raw = JSON.parse(await readFile(path.join(root, "content/content.json"), "utf8"));
  const { content, errors } = normalizeContent(raw);
  if (errors.length) throw new Error(`content/content.json has problems:\n- ${errors.join("\n- ")}`);
  content.updatedAt = raw.updatedAt || new Date().toISOString();

  let html = await readFile(path.join(root, "src/index.html"), "utf8");
  const slots = renderSlots(content);
  for (const [name, value] of Object.entries(slots)) html = html.replace(`<!--slot:${name}-->`, () => value);
  for (const id of SECTIONS) {
    if (!slots[id].trim()) html = html.replace(new RegExp(`(<section class="[^"]*" id="${id}")>`), "$1 hidden>");
  }

  const p = content.profile;
  const about = p.glance || p.summary || "";
  const vars = {
    TITLE: p.role ? `${p.name} · ${p.role}` : p.name,
    DESCRIPTION: about.length > 160 ? `${about.slice(0, 157).replace(/\s+\S*$/, "")}…` : about,
    UPDATED: content.updatedAt,
    NAME: p.name,
    INITIAL: (p.name || "?").trim().charAt(0).toUpperCase(),
    RESUME: safeUrl(p.resume) || "#contact",
  };
  html = html.replace(/%([A-Z]+)%/g, (m, k) => (k in vars ? esc(vars[k]) : m));
  // Content as data for the assistant; "<" escaped so it can't end the script tag.
  html = html.replace("%SITEDATA%", () => JSON.stringify(content).replace(/</g, "\\u003c"));

  if (demo) html = html.replace("</body>", '<link rel="stylesheet" href="demo.css">\n<script type="module" src="demo.js"></script>\n</body>');

  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  await writeFile(path.join(dist, "index.html"), html);
  for (const f of ["styles.css", "boot.js", "main.js", "render.js", "wow.js", "assistant.js", "voice.js", "sims.js", "led.js", "schema.js"]) await cp(path.join(root, "src", f), path.join(dist, f));
  await cp(path.join(root, "src/admin"), path.join(dist, "admin"), { recursive: true });
  if (demo) for (const f of ["demo.js", "demo.css"]) await cp(path.join(root, "src/demo", f), path.join(dist, f));
  for (const f of await readdir(path.join(root, "static"))) await cp(path.join(root, "static", f), path.join(dist, f), { recursive: true });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  build({ demo: process.argv.includes("--demo") })
    .then(() => console.log("Built the site into dist/"))
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}
