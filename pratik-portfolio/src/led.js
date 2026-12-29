// An 8×32 LED matrix (like four chained MAX7219 modules) that scrolls a
// visitor counter, and a hidden Snake game on a 16×16 LED board.
// Type "snake" anywhere on the page, or tap the matrix, to play.

const root = document.documentElement;
const on = () => root.classList.contains("wow-led");
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// 5×7 pixel font, rows top to bottom.
const FONT = {
  A: ".###. #...# #...# ##### #...# #...# #...#", B: "####. #...# #...# ####. #...# #...# ####.", C: ".###. #...# #.... #.... #.... #...# .###.",
  D: "####. #...# #...# #...# #...# #...# ####.", E: "##### #.... #.... ####. #.... #.... #####", F: "##### #.... #.... ####. #.... #.... #....",
  G: ".###. #...# #.... #.### #...# #...# .####", H: "#...# #...# #...# ##### #...# #...# #...#", I: ".###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.",
  J: "..### ...#. ...#. ...#. ...#. #..#. .##..", K: "#...# #..#. #.#.. ##... #.#.. #..#. #...#", L: "#.... #.... #.... #.... #.... #.... #####",
  M: "#...# ##.## #.#.# #.#.# #...# #...# #...#", N: "#...# #...# ##..# #.#.# #..## #...# #...#", O: ".###. #...# #...# #...# #...# #...# .###.",
  P: "####. #...# #...# ####. #.... #.... #....", Q: ".###. #...# #...# #...# #.#.# #..#. .##.#", R: "####. #...# #...# ####. #.#.. #..#. #...#",
  S: ".#### #.... #.... .###. ....# ....# ####.", T: "##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..", U: "#...# #...# #...# #...# #...# #...# .###.",
  V: "#...# #...# #...# #...# #...# .#.#. ..#..", W: "#...# #...# #...# #.#.# #.#.# #.#.# .#.#.", X: "#...# #...# .#.#. ..#.. .#.#. #...# #...#",
  Y: "#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..", Z: "##### ....# ...#. ..#.. .#... #.... #####",
  0: ".###. #...# #..## #.#.# ##..# #...# .###.", 1: "..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.", 2: ".###. #...# ....# ...#. ..#.. .#... #####",
  3: "####. ....# ....# .###. ....# ....# ####.", 4: "...#. ..##. .#.#. #..#. ##### ...#. ...#.", 5: "##### #.... ####. ....# ....# #...# .###.",
  6: "..##. .#... #.... ####. #...# #...# .###.", 7: "##### ....# ...#. ..#.. .#... .#... .#...", 8: ".###. #...# #...# .###. #...# #...# .###.",
  9: ".###. #...# #...# .#### ....# ...#. .##..", "!": "..#.. ..#.. ..#.. ..#.. ..#.. ..... ..#..", "#": ".#.#. .#.#. ##### .#.#. ##### .#.#. .#.#.",
  ".": "..... ..... ..... ..... ..... .##.. .##..", "-": "..... ..... ..... .###. ..... ..... .....", ":": "..... .##.. .##.. ..... .##.. .##.. .....",
  ",": "..... ..... ..... ..... .##.. ..#.. .#...", "'": "..#.. ..#.. .#... ..... ..... ..... .....",
};

function textColumns(text) {
  const cols = [];
  for (const ch of text.toUpperCase()) {
    if (ch === " ") {
      cols.push(0, 0, 0);
      continue;
    }
    const g = FONT[ch];
    if (!g) continue;
    const rows = g.split(" ");
    for (let x = 0; x < 5; x++) {
      let bits = 0;
      for (let y = 0; y < 7; y++) if (rows[y][x] === "#") bits |= 1 << y;
      cols.push(bits);
    }
    cols.push(0);
  }
  return cols;
}

function drawLeds(ctx, W, H, rows, cols, lit, { gap = 0, color = "255,59,48" } = {}) {
  const cell = Math.min(W / cols, H / rows);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#0d0d0d";
  ctx.fillRect(0, 0, W, H);
  const r = cell * 0.36;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cx = x * cell + cell / 2 + (gap ? Math.floor(x / gap) * 0 : 0);
      const cy = y * cell + cell / 2;
      const v = lit(x, y);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (v) {
        ctx.fillStyle = `rgba(${color},${v === true ? 1 : v})`;
        ctx.shadowColor = `rgba(${color},0.9)`;
        ctx.shadowBlur = cell * 0.6;
      } else {
        ctx.fillStyle = `rgba(${color},0.10)`;
        ctx.shadowBlur = 0;
      }
      ctx.fill();
    }
  }
  ctx.shadowBlur = 0;
  if (gap) {
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    for (let m = 1; m < cols / gap; m++) ctx.fillRect(m * gap * cell - 0.5, 0, 1, H);
  }
}

function fitCanvas(canvas, ratio) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 320;
  const hgt = Math.round(w / ratio);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(hgt * dpr);
  canvas.style.height = `${hgt}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, W: w, H: hgt };
}

/* ---------- Visitor counter on the matrix ---------- */

let message = "HELLO! THANKS FOR VISITING - TYPE SNAKE TO PLAY";

async function visitorCount() {
  try {
    const today = new Date().toISOString().slice(0, 10);
    let seen = null;
    try {
      seen = localStorage.getItem("visit-day");
    } catch {}
    const res = await fetch("/api/visits", { method: seen === today ? "GET" : "POST" });
    if (!res.ok) return null;
    const { count } = await res.json();
    try {
      localStorage.setItem("visit-day", today);
    } catch {}
    return Number(count) || null;
  } catch {
    return null;
  }
}

export function initLedMatrix() {
  const foot = document.querySelector(".foot");
  if (!foot || document.querySelector(".led-dev")) return;
  const dev = document.createElement("div");
  dev.className = "led-dev";
  dev.innerHTML = `<button type="button" class="led-btn" aria-label="LED matrix. Tap to play Snake"><canvas class="led" aria-hidden="true"></canvas></button><p class="led-hint">8×32 LED matrix, like four chained MAX7219 modules. Psst: type <kbd>snake</kbd> or tap it to play.</p>`;
  foot.prepend(dev);
  const canvas = dev.querySelector("canvas");
  let g = fitCanvas(canvas, 4);
  let cols = textColumns(message);
  let off = 0, last = 0, visible = false;

  new ResizeObserver(() => (g = fitCanvas(canvas, 4))).observe(canvas);
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);

  const frame = (t) => {
    if (on() && visible && !document.hidden && t - last > 55) {
      last = t;
      off = (off + 1) % (cols.length + 32);
      drawLeds(g.ctx, g.W, g.H, 8, 32, (x, y) => {
        const i = off + x - 32;
        return i >= 0 && i < cols.length && y < 7 && (cols[i] >> y) & 1;
      }, { gap: 8 });
    }
    requestAnimationFrame(frame);
  };
  if (calm()) {
    cols = textColumns("HELLO!");
    drawLeds(g.ctx, g.W, g.H, 8, 32, (x, y) => x - 2 >= 0 && x - 2 < cols.length && y < 7 && (cols[x - 2] >> y) & 1, { gap: 8 });
  } else requestAnimationFrame(frame);

  visitorCount().then((n) => {
    if (!n) return;
    message = `HI! YOU ARE VISITOR #${n} - THANKS FOR STOPPING BY - TYPE SNAKE TO PLAY`;
    cols = textColumns(message);
  });

  dev.querySelector(".led-btn").addEventListener("click", openSnake);

  // secret code
  let buf = "";
  document.addEventListener("keydown", (e) => {
    if (!on() || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") || e.key.length !== 1) return;
    buf = (buf + e.key.toLowerCase()).slice(-5);
    if (buf === "snake") {
      buf = "";
      openSnake();
    }
  });
}

/* ---------- Snake ---------- */

const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abfgcd" };
function drawSeven(ctx, W, H, value) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#0d0d0d";
  ctx.fillRect(0, 0, W, H);
  const digits = String(value).padStart(4, "0").slice(-4);
  const dw = W / 4, pad = dw * 0.18, t = Math.max(3, dw * 0.11);
  const w = dw - pad * 2, hh = (H - pad * 2) / 2;
  [...digits].forEach((d, i) => {
    const x = i * dw + pad, y = pad;
    const segs = {
      a: [x + t, y, w - 2 * t, t], d: [x + t, y + 2 * hh - t, w - 2 * t, t], g: [x + t, y + hh - t / 2, w - 2 * t, t],
      f: [x, y + t, t, hh - 1.5 * t], b: [x + w - t, y + t, t, hh - 1.5 * t], e: [x, y + hh + t / 2, t, hh - 1.5 * t], c: [x + w - t, y + hh + t / 2, t, hh - 1.5 * t],
    };
    for (const [k, r] of Object.entries(segs)) {
      const lit = SEG[d].includes(k);
      ctx.fillStyle = lit ? "#ff3b30" : "rgba(255,59,48,0.10)";
      ctx.shadowColor = "rgba(255,59,48,0.8)";
      ctx.shadowBlur = lit ? 8 : 0;
      ctx.fillRect(...r);
    }
  });
  ctx.shadowBlur = 0;
}

let dlg;
export function openSnake() {
  if (!dlg) buildSnake();
  if (!dlg.open) dlg.showModal();
  dlg._start();
}

function buildSnake() {
  dlg = document.createElement("dialog");
  dlg.className = "snake";
  dlg.setAttribute("aria-label", "Snake game");
  dlg.innerHTML = `
    <div class="snake-in">
      <header><div><p class="snake-title">Snake on a 16×16 LED matrix</p><p class="snake-sub">Arrow keys or WASD. Swipe or use the pad on a phone.</p></div><button type="button" class="case-close" aria-label="Close game">×</button></header>
      <div class="snake-score"><canvas class="seven" aria-hidden="true"></canvas><p>Score <b class="sc">0</b> · Best <b class="hi">0</b></p></div>
      <canvas class="board" aria-label="Game board"></canvas>
      <p class="snake-msg" aria-live="polite"></p>
      <div class="pad" aria-label="Direction pad"><button type="button" data-d="up" aria-label="Up">▲</button><button type="button" data-d="left" aria-label="Left">◀</button><button type="button" data-d="down" aria-label="Down">▼</button><button type="button" data-d="right" aria-label="Right">▶</button></div>
    </div>`;
  document.body.appendChild(dlg);
  const board = dlg.querySelector(".board");
  const seven = dlg.querySelector(".seven");
  const msg = dlg.querySelector(".snake-msg");
  const N = 16;
  let snake, dir, next, food, score, best = 0, timer = 0, over = false, blink = 0, g, s;
  try {
    best = Number(localStorage.getItem("snake-best")) || 0;
  } catch {}
  dlg.querySelector(".hi").textContent = best;

  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const place = () => {
    do food = [Math.floor(Math.random() * N), Math.floor(Math.random() * N)];
    while (snake.some(([x, y]) => x === food[0] && y === food[1]));
  };
  const paint = () => {
    blink++;
    drawLeds(g.ctx, g.W, g.H, N, N, (x, y) => {
      if (snake.some(([a, b]) => a === x && b === y)) return over ? (blink % 2 ? 1 : 0.25) : true;
      if (food && food[0] === x && food[1] === y) return blink % 2 ? 1 : 0.55;
      return 0;
    });
    drawSeven(s.ctx, s.W, s.H, score);
  };
  const step = () => {
    if (over) return paint();
    dir = next;
    const [hx, hy] = snake[0];
    const nx = (hx + DIRS[dir][0] + N) % N;
    const ny = (hy + DIRS[dir][1] + N) % N;
    if (snake.some(([x, y]) => x === nx && y === ny)) {
      over = true;
      if (score > best) {
        best = score;
        try {
          localStorage.setItem("snake-best", best);
        } catch {}
        dlg.querySelector(".hi").textContent = best;
      }
      msg.textContent = `Game over. Score ${score}. Press Space or tap the board to play again.`;
      return paint();
    }
    snake.unshift([nx, ny]);
    if (nx === food[0] && ny === food[1]) {
      score++;
      dlg.querySelector(".sc").textContent = score;
      place();
      clearInterval(timer);
      timer = setInterval(step, Math.max(70, 150 - score * 5));
    } else snake.pop();
    paint();
  };
  dlg._start = () => {
    g = fitCanvas(board, 1);
    s = fitCanvas(seven, 3.2);
    snake = [[7, 8], [6, 8], [5, 8]];
    dir = next = "right";
    score = 0;
    over = false;
    dlg.querySelector(".sc").textContent = 0;
    msg.textContent = "";
    place();
    clearInterval(timer);
    timer = setInterval(step, 150);
    paint();
  };
  const turn = (d) => {
    const opp = { up: "down", down: "up", left: "right", right: "left" };
    if (d && d !== opp[dir]) next = d;
  };
  dlg.addEventListener("keydown", (e) => {
    const map = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
    const d = map[e.key] || map[e.key.toLowerCase?.()];
    if (d) {
      e.preventDefault();
      turn(d);
    } else if (e.key === " " && over) {
      e.preventDefault();
      dlg._start();
    }
  });
  for (const b of dlg.querySelectorAll(".pad button")) b.addEventListener("click", () => turn(b.dataset.d));
  let sx = 0, sy = 0;
  board.addEventListener("pointerdown", (e) => ((sx = e.clientX), (sy = e.clientY)));
  board.addEventListener("pointerup", (e) => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) {
      if (over) dlg._start();
      return;
    }
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  });
  dlg.querySelector(".case-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", () => clearInterval(timer));
  dlg.addEventListener("click", (e) => e.target === dlg && dlg.close());
}
