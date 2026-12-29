// Demo only: a small panel to switch each wow feature on and off.
import { decodeName } from "./wow.js";

const root = document.documentElement;
const FEATURES = [
  ["ai", "AI assistant", "Tap “Ask about Pratik” at the bottom right and ask anything."],
  ["voice", "Voice control", "Tap the mic at the top and say “show projects” or “turn on the fan”. Needs Chrome or Edge and microphone access."],
  ["sims", "Project simulators", "Tap “Try it live” on a project card."],
  ["led", "LED matrix and Snake", "Scroll to the bottom. Type snake or tap the matrix to play."],
  ["cover", "Live circuit cover", "Move your mouse over the banner."],
  ["cmdk", "Command menu", "Press Ctrl K (⌘K on Mac) or /, or tap the search button."],
  ["decode", "Name decode intro", "Plays when the page opens."],
  ["tilt", "3D cards and case study", "Hover a project card, then click it."],
];

const panel = document.createElement("aside");
panel.className = "demo-panel";
panel.setAttribute("aria-label", "Wow features demo");
panel.innerHTML = `
  <button type="button" class="demo-head" aria-expanded="true">
    <span>Wow features</span><span class="demo-tag">Demo</span><span class="demo-caret" aria-hidden="true"></span>
  </button>
  <div class="demo-body">
    <ul></ul>
    <div class="demo-covers">
      <p class="demo-sub" id="demo-cover-label">Cover banner</p>
      <div class="demo-thumbs" role="radiogroup" aria-labelledby="demo-cover-label"></div>
      <p class="h demo-cover-name"></p>
    </div>
    <button type="button" class="demo-replay">Replay name intro</button>
    <p class="demo-note">Switch each one on or off to compare, then tell me which to keep.</p>
  </div>`;
const ul = panel.querySelector("ul");
for (const [key, label, hint] of FEATURES) {
  const li = document.createElement("li");
  if (key === "cover") ul.appendChild(Object.assign(document.createElement("li"), { className: "demo-sep", textContent: "Earlier set" }));
  li.dataset.key = key;
  li.innerHTML = `<button type="button" role="switch" aria-checked="true"><span class="sw" aria-hidden="true"></span><span class="t"></span></button><p class="h"></p>`;
  li.querySelector(".t").textContent = label;
  li.querySelector(".h").textContent = hint;
  const btn = li.querySelector("button");
  btn.addEventListener("click", () => {
    const now = !root.classList.contains(`wow-${key}`);
    root.classList.toggle(`wow-${key}`, now);
    btn.setAttribute("aria-checked", String(now));
    if (key === "decode" && now) decodeName();
  });
  ul.appendChild(li);
}
panel.querySelector(".demo-replay").addEventListener("click", () => {
  root.classList.add("wow-decode");
  ul.querySelector('[data-key="decode"] button').setAttribute("aria-checked", "true");
  document.querySelector(".name").scrollIntoView({ block: "center" });
  decodeName();
});
// Cover banner chooser: swaps the picture under the live circuit.
const COVERS = [
  ["pcb", "PCB board"],
  ["scope", "Oscilloscope"],
  ["blueprint", "Blueprint schematic"],
  ["copper", "Copper traces"],
  ["waves", "Signal waves"],
  ["plain", "Plain gradient"],
];
const thumbs = panel.querySelector(".demo-thumbs");
const coverName = panel.querySelector(".demo-cover-name");
const art = () => document.querySelector(".cover .cover-art");
const current = (art()?.className.match(/cs-(\w+)/) || [])[1] || "pcb";
function pickCover(key) {
  const el = art();
  if (el) el.className = `cover-art cs-${key}`;
  for (const b of thumbs.children) b.setAttribute("aria-checked", String(b.dataset.cover === key));
  coverName.textContent = COVERS.find((c) => c[0] === key)[1];
}
for (const [key, label] of COVERS) {
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("role", "radio");
  b.dataset.cover = key;
  b.title = label;
  b.setAttribute("aria-label", label);
  b.innerHTML = `<span class="cover-art cs-${key}"></span>`;
  b.addEventListener("click", () => pickCover(key));
  thumbs.appendChild(b);
}
pickCover(current);

const head = panel.querySelector(".demo-head");
head.addEventListener("click", () => {
  const open = head.getAttribute("aria-expanded") !== "true";
  head.setAttribute("aria-expanded", String(open));
  panel.classList.toggle("closed", !open);
});
if (matchMedia("(max-width: 600px)").matches) head.click();
document.body.appendChild(panel);
