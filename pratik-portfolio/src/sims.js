// Playable simulators of Pratik's projects, shown in the case-study panel.
// They illustrate how each system behaves; values are simulated.

export const live = {}; // controls of the simulator that is open right now (used by voice control)

export function simKey(title) {
  const t = String(title).toLowerCase();
  if (t.includes("bumper") || t.includes("braking")) return "car";
  if (t.includes("cable") || t.includes("fault")) return "cable";
  if (t.includes("patient") || t.includes("health")) return "patient";
  if (t.includes("home")) return "home";
  return "";
}

const h = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function mountSim(key, box) {
  for (const k of Object.keys(live)) delete live[k];
  const make = { car, cable, patient, home }[key];
  return make ? make(box) : () => {};
}

/* ---------- Bumper car: staged braking ---------- */

function car(box) {
  box.innerHTML = `
  <div class="sim sim-car">
    <div class="track" aria-hidden="true">
      <span class="mark" data-d="50"><i>50 cm</i></span><span class="mark" data-d="30"><i>30 cm</i></span><span class="mark" data-d="15"><i>15 cm</i></span>
      <div class="car">
        <svg viewBox="0 0 96 44"><rect class="body" x="6" y="10" width="74" height="20" rx="6"/><rect class="cabin" x="22" y="3" width="34" height="12" rx="4"/><g class="sensor"><rect x="80" y="14" width="5" height="12" rx="1.5"/></g><g class="bumper"><rect class="rod" x="80" y="19" width="8" height="2"/><rect class="pad" x="86" y="11" width="5" height="18" rx="2"/></g><circle class="wheel" cx="24" cy="32" r="7"/><circle class="wheel" cx="64" cy="32" r="7"/></svg>
        <span class="ping"></span>
      </div>
      <div class="wall"></div>
    </div>
    <div class="sim-controls">
      <label class="slider">Obstacle starts at <output>120 cm</output><input type="range" min="20" max="150" step="5" value="120" aria-label="Obstacle start distance in centimetres"></label>
      <div class="sim-btns"><button type="button" class="chip chip-blue go-btn">Drive</button><button type="button" class="chip reset-btn">Reset</button></div>
    </div>
    <dl class="readouts">
      <div><dt>Distance (HC-SR04)</dt><dd class="r-d">120 cm</dd></div>
      <div><dt>Motor PWM</dt><dd class="r-s">0%</dd></div>
      <div><dt>Braking stage</dt><dd class="r-st">Parked</dd></div>
      <div><dt>Bumper</dt><dd class="r-b">Ready</dd></div>
    </dl>
    <p class="sim-note">Illustration of the braking logic: the car slows at 50 cm and 30 cm, stops at 15 cm and fires the pneumatic bumper (33–67 ms in the real tests).</p>
  </div>`;
  const root = box.firstElementChild;
  const track = root.querySelector(".track");
  const carEl = root.querySelector(".car");
  const range = root.querySelector("input");
  const out = root.querySelector("output");
  const r = { d: root.querySelector(".r-d"), s: root.querySelector(".r-s"), st: root.querySelector(".r-st"), b: root.querySelector(".r-b") };
  const MAX = 150;
  let d = 120, v = 0, running = false, raf = 0, last = 0, fired = false;

  const place = () => {
    const p = 1 - d / MAX;
    carEl.style.setProperty("--p", p.toFixed(4));
    r.d.textContent = `${Math.max(0, Math.round(d))} cm`;
  };
  for (const m of root.querySelectorAll(".mark")) m.style.setProperty("--p", (1 - Number(m.dataset.d) / MAX).toFixed(4));

  const stage = (x) => (x > 50 ? [100, "Cruising"] : x > 30 ? [60, "Stage 1: slow down"] : x > 15 ? [25, "Stage 2: crawl"] : [0, "Stage 3: stop"]);

  const tick = (t) => {
    const dt = Math.min(0.05, (t - (last || t)) / 1000);
    last = t;
    const [pwm, label] = stage(d);
    const target = (pwm / 100) * 42; // cm/s at full speed
    v += (target - v) * Math.min(1, dt * 6);
    d -= v * dt;
    r.s.textContent = `${pwm}%`;
    r.st.textContent = label;
    track.dataset.stage = pwm === 100 ? "0" : pwm === 60 ? "1" : pwm === 25 ? "2" : "3";
    if (d <= 15 && !fired) {
      fired = true;
      const ms = 33 + Math.round(Math.random() * 34);
      carEl.classList.add("fired");
      r.b.textContent = `Deployed in ${ms} ms`;
    }
    place();
    if (pwm === 0 && v < 0.4) {
      running = false;
      carEl.classList.remove("moving");
      r.st.textContent = "Stopped safely";
      return;
    }
    raf = requestAnimationFrame(tick);
  };

  const reset = () => {
    cancelAnimationFrame(raf);
    running = false;
    fired = false;
    v = 0;
    last = 0;
    d = Number(range.value);
    carEl.classList.remove("fired", "moving");
    track.dataset.stage = "";
    r.s.textContent = "0%";
    r.st.textContent = "Parked";
    r.b.textContent = "Ready";
    place();
  };
  range.addEventListener("input", () => {
    out.textContent = `${range.value} cm`;
    reset();
  });
  root.querySelector(".go-btn").addEventListener("click", () => {
    if (running) return;
    if (d <= 15.5) reset();
    running = true;
    last = 0;
    carEl.classList.add("moving");
    if (calm()) {
      d = 14;
      fired = false;
      tick(0);
      return;
    }
    raf = requestAnimationFrame(tick);
  });
  root.querySelector(".reset-btn").addEventListener("click", reset);
  live.drive = () => root.querySelector(".go-btn").click();
  reset();
  return () => cancelAnimationFrame(raf);
}

/* ---------- Cable fault locator ---------- */

const READ = { 0: [1023, "5.00"], 1: [93, "0.45"], 2: [171, "0.84"], 3: [236, "1.15"], 4: [292, "1.43"] };

function cable(box) {
  box.innerHTML = `
  <div class="sim sim-cable">
    <div class="lines"></div>
    <div class="lcd" aria-live="polite"><div class="lcd-row"></div><div class="lcd-row"></div></div>
    <p class="sim-note">Click a point on any line to put a fault there; click it again to clear it. The relays scan R, Y and B in turn and the LCD shows the distance worked out from the ADC reading (values from the real build).</p>
  </div>`;
  const root = box.firstElementChild;
  const lines = root.querySelector(".lines");
  const rows = root.querySelectorAll(".lcd-row");
  const fault = { R: 0, Y: 2, B: 0 };
  let scan = 0, timer = 0;

  for (const ph of ["R", "Y", "B"]) {
    const row = h("div", `line ph-${ph}`);
    row.innerHTML = `<span class="ph">${ph}</span><div class="wire"><span class="relay" title="Relay"></span></div><span class="adc"></span>`;
    const wire = row.querySelector(".wire");
    for (let k = 1; k <= 4; k++) {
      const b = h("button", "node");
      b.type = "button";
      b.style.setProperty("--k", k);
      b.setAttribute("aria-label", `Line ${ph}, ${k * 2} km`);
      b.innerHTML = `<i>${k * 2} km</i>`;
      b.addEventListener("click", () => {
        fault[ph] = fault[ph] === k ? 0 : k;
        paint();
      });
      wire.appendChild(b);
    }
    lines.appendChild(row);
  }

  const lcdText = () => {
    const f = (ph) => (fault[ph] ? `${fault[ph] * 2}KM` : "NF");
    const l1 = `R:${f("R")}`.padEnd(8) + `Y:${f("Y")}`;
    const active = ["R", "Y", "B"][scan];
    const l2 = `B:${f("B")}`.padEnd(8) + `A0:${READ[fault[active]][0]}`;
    return [l1.padEnd(16).slice(0, 16), l2.padEnd(16).slice(0, 16)];
  };
  const paint = () => {
    for (const ph of ["R", "Y", "B"]) {
      const row = lines.querySelector(`.ph-${ph}`);
      row.classList.toggle("scanning", ["R", "Y", "B"][scan] === ph);
      row.style.setProperty("--f", fault[ph] || 5);
      row.classList.toggle("has-fault", Boolean(fault[ph]));
      for (const n of row.querySelectorAll(".node")) n.classList.toggle("on", Number(n.style.getPropertyValue("--k")) === fault[ph]);
      const [adc, vlt] = READ[fault[ph]];
      row.querySelector(".adc").textContent = `${adc} · ${vlt} V`;
    }
    lcdText().forEach((t, i) => {
      rows[i].replaceChildren(...[...t].map((ch) => h("span", "", ch === " " ? " " : ch)));
    });
  };
  const step = () => {
    scan = (scan + 1) % 3;
    paint();
  };
  paint();
  timer = setInterval(step, 1100);
  return () => clearInterval(timer);
}

/* ---------- Remote patient monitor ---------- */

function patient(box) {
  box.innerHTML = `
  <div class="sim sim-patient">
    <div class="pm-top"><span class="risk ok">Normal</span><label class="net"><input type="checkbox" checked> <span>Network online</span></label></div>
    <div class="tiles">
      <div class="tile hr"><p class="tk">Heart rate</p><p class="tv"><b>72</b> bpm</p><canvas class="spark" width="300" height="70" aria-hidden="true"></canvas></div>
      <div class="tile temp"><p class="tk">Temperature (DS18B20)</p><p class="tv"><b>36.8</b> °C</p><div class="bar"><span></span></div></div>
      <div class="tile pir"><p class="tk">Motion (PIR)</p><p class="tv"><b>Still</b></p></div>
      <div class="tile iv"><p class="tk">IV dosage</p><p class="tv"><b>55</b> mg/hr</p><input type="range" min="0" max="120" value="55" aria-label="IV dosage"></div>
      <div class="tile bed"><p class="tk">Bed angle (servo)</p><p class="tv"><b>44</b>°</p><input type="range" min="0" max="60" value="44" aria-label="Bed angle"><svg viewBox="0 0 120 56" aria-hidden="true"><rect x="8" y="44" width="104" height="4" rx="2"/><rect x="12" y="48" width="4" height="8"/><rect x="104" y="48" width="4" height="8"/><g class="back"><rect x="10" y="36" width="50" height="7" rx="3"/><rect x="12" y="30" width="16" height="6" rx="3" class="pillow"/></g><rect x="58" y="36" width="52" height="7" rx="3"/></svg></div>
    </div>
    <div class="pm-actions"><button type="button" class="chip fever">Simulate fever</button><button type="button" class="chip move">Patient moves</button></div>
    <pre class="mqtt" aria-label="MQTT messages"></pre>
    <p class="sim-note">Simulated data. The real system runs on an ESP32 with FreeRTOS and publishes over MQTT to Adafruit IO, buffering readings when the network drops.</p>
  </div>`;
  const root = box.firstElementChild;
  const $ = (s) => root.querySelector(s);
  const ctx = $(".spark").getContext("2d");
  let hr = 72, temp = 36.8, tempTarget = 36.8, moving = 0, online = true, buffer = 0, t = 0;
  const log = (line) => {
    const m = $(".mqtt");
    m.textContent = `${line}\n${m.textContent}`.split("\n").slice(0, 6).join("\n");
  };
  // ECG trace that sweeps across like a bedside monitor; its rate follows the heart rate.
  const W = 300, H = 70, trace = new Float32Array(W).fill(0);
  let x = 0, phase = 0, prev = 0, raf = 0;
  const ecg = (p) => {
    const g = (c, w, a) => a * Math.exp(-((p - c) ** 2) / (2 * w * w));
    return g(0.16, 0.025, 0.12) - g(0.34, 0.008, 0.14) + g(0.37, 0.011, 1) - g(0.4, 0.01, 0.28) + g(0.62, 0.045, 0.28);
  };
  const draw = (now) => {
    const dt = Math.min(0.05, (now - (prev || now)) / 1000);
    prev = now;
    const px = Math.max(1, Math.round(dt * 110));
    for (let i = 0; i < px; i++) {
      phase = (phase + hr / 60 / 110) % 1;
      trace[x] = ecg(phase);
      x = (x + 1) % W;
    }
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = hr > 110 ? "#ff8a7d" : "#5fc08e";
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < W; i++) {
      const gap = (i - x + W) % W < 14;
      const y = H - 12 - trace[i] * (H - 22);
      if (gap) {
        pen = false;
        continue;
      }
      pen ? ctx.lineTo(i, y) : ctx.moveTo(i, y);
      pen = true;
    }
    ctx.stroke();
    const hx = (x - 1 + W) % W;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(hx, H - 12 - trace[hx] * (H - 22), 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) raf = requestAnimationFrame(draw);
  };
  const tick = () => {
    t++;
    const pulse = Math.sin(t * 1.7) * 2 + (Math.random() - 0.5) * 3;
    const base = 72 + (temp - 36.8) * 18 + moving * 30;
    hr = Math.round(hr + (base + pulse - hr) * 0.35);
    temp += (tempTarget - temp) * 0.3;
    moving = Math.max(0, moving - 0.12);
    $(".hr b").textContent = hr;
    $(".temp b").textContent = temp.toFixed(1);
    $(".temp .bar span").style.setProperty("--v", ((temp - 35) / 5).toFixed(3));
    $(".pir b").textContent = moving > 0.05 ? "Movement" : "Still";
    const high = hr > 110 || temp >= 38;
    const risk = $(".risk");
    risk.textContent = high ? "High risk: nurse alerted" : "Normal";
    risk.className = `risk ${high ? "bad" : "ok"}`;
    const msg = `patient/vitals  {"hr":${hr},"temp":${temp.toFixed(1)},"pir":${moving > 0.05 ? 1 : 0}}`;
    if (online) {
      if (buffer) {
        log(`↻ reconnected, synced ${buffer} buffered readings`);
        buffer = 0;
      }
      log(`→ ${msg}`);
    } else {
      buffer++;
      log(`⧗ offline, buffered locally (${buffer})`);
    }
  };
  $(".net input").addEventListener("change", (e) => {
    online = e.target.checked;
    $(".net span").textContent = online ? "Network online" : "Network offline";
  });
  $(".iv input").addEventListener("input", (e) => {
    $(".iv b").textContent = e.target.value;
    if (online) log(`→ patient/iv/set  ${e.target.value}`);
  });
  $(".bed input").addEventListener("input", (e) => {
    $(".bed b").textContent = e.target.value;
    $(".bed .back").style.setProperty("--a", `${e.target.value}deg`);
    if (online) log(`→ patient/bed/set  ${e.target.value}`);
  });
  $(".bed .back").style.setProperty("--a", "44deg");
  $(".fever").addEventListener("click", () => (tempTarget = tempTarget > 37.5 ? 36.8 : 38.7));
  $(".move").addEventListener("click", () => (moving = 1));
  tick();
  raf = requestAnimationFrame(draw);
  const timer = setInterval(tick, 1000);
  return () => {
    clearInterval(timer);
    cancelAnimationFrame(raf);
  };
}

/* ---------- Smart home ---------- */

function home(box) {
  box.innerHTML = `
  <div class="sim sim-home">
    <div class="link" role="group" aria-label="Connection"><button type="button" class="chip" data-link="wifi" aria-pressed="true">Wi-Fi (Blynk)</button><button type="button" class="chip" data-link="bt" aria-pressed="false">Bluetooth</button></div>
    <div class="devices"></div>
    <pre class="mqtt blynk" aria-label="Commands sent"></pre>
    <p class="sim-note">Each switch drives a relay module from the Arduino. With voice control on, try saying “turn on the fan”.</p>
  </div>`;
  const root = box.firstElementChild;
  const list = root.querySelector(".devices");
  const log = (line) => {
    const m = root.querySelector(".mqtt");
    m.textContent = `${line}\n${m.textContent}`.split("\n").slice(0, 4).join("\n");
  };
  let link = "wifi";
  const DEV = [
    ["light", "Light", `<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>`],
    ["fan", "Fan", `<svg viewBox="0 0 24 24"><g class="blades"><path d="M12 12c0-4 1-7 3.5-7S17 8 12 12zM12 12c4 0 7 1 7 3.5S16 17 12 12zM12 12c0 4-1 7-3.5 7S7 16 12 12zM12 12c-4 0-7-1-7-3.5S8 7 12 12z"/></g><circle cx="12" cy="12" r="1.6"/></svg>`],
    ["tv", "TV", `<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/></svg>`],
    ["socket", "Socket", `<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M10 9v3M14 9v3M12 15v1"/></svg>`],
  ];
  const state = {};
  DEV.forEach(([id, name, icon], i) => {
    const card = h("div", `dev dev-${id}`);
    card.innerHTML = `<span class="dev-ico" aria-hidden="true">${icon}</span><p class="dev-name">${name}</p><p class="relay"><span class="led" aria-hidden="true"></span>Relay ${i + 1}</p><button type="button" role="switch" aria-checked="false" aria-label="${name}"><span class="sw"></span></button>`;
    const btn = card.querySelector("button");
    const set = (v) => {
      state[id] = v;
      card.classList.toggle("on", v);
      btn.setAttribute("aria-checked", String(v));
      log(link === "wifi" ? `→ Blynk V${i + 1} = ${v ? 1 : 0}  (Wi-Fi, via cloud)` : `→ BT "${id.toUpperCase()}_${v ? "ON" : "OFF"}"  (Bluetooth, direct)`);
    };
    btn.addEventListener("click", () => set(!state[id]));
    state[id] = false;
    card._set = set;
    list.appendChild(card);
  });
  for (const b of root.querySelectorAll("[data-link]")) {
    b.addEventListener("click", () => {
      link = b.dataset.link;
      for (const x of root.querySelectorAll("[data-link]")) x.setAttribute("aria-pressed", String(x === b));
    });
  }
  live.setDevice = (id, v) => {
    const card = list.querySelector(`.dev-${id}`);
    if (card) card._set(v);
    return Boolean(card);
  };
  return () => {};
}
