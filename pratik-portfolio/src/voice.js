// Voice control: tap the mic and talk to the portfolio. Built on the browser's
// speech recognition (Chrome, Edge, Android). Anything that isn't a command is
// passed to the assistant as a question.

const root = document.documentElement;
const on = () => root.classList.contains("wow-voice");
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

let ov, status, heard, hint, rec, listening = false, hooks = {};

function say(text) {
  if (!("speechSynthesis" in window) || !text) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-IN";
  u.rate = 1.05;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

function show(msg, sub = "", state = "") {
  ov.hidden = false;
  ov.dataset.state = state;
  status.textContent = msg;
  heard.textContent = sub;
  requestAnimationFrame(() => ov.classList.add("open"));
}
function hide(delay = 0) {
  setTimeout(() => {
    ov.classList.remove("open");
    setTimeout(() => (ov.hidden = true), 200);
  }, delay);
}

const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

// Returns a short confirmation, or null when it isn't a command.
export function runCommand(text) {
  const t = text.toLowerCase().replace(/[.,!?]/g, " ").replace(/\s+/g, " ").trim();
  const has = (re) => re.test(t);

  if (has(/\b(light|bright) (mode|theme)\b|\blight mode\b/) || (has(/\blight\b/) && has(/\b(switch|turn|go|make)\b/) && !has(/\b(on|off)\b/))) {
    root.dataset.theme = "light";
    try { localStorage.setItem("theme", "light"); } catch {}
    return "Switched to light mode";
  }
  if (has(/\bdark (mode|theme)\b|\bdark\b/)) {
    root.dataset.theme = "dark";
    try { localStorage.setItem("theme", "dark"); } catch {}
    return "Switched to dark mode";
  }

  const appliance = t.match(/\b(turn|switch|put)\s+(on|off)\s+(the\s+)?(light|lights|fan|tv|television|socket|plug)\b|\b(turn|switch)\s+(the\s+)?(light|lights|fan|tv|television|socket|plug)\s+(on|off)\b/);
  if (appliance) {
    const state = (appliance[2] || appliance[8]) === "on";
    const raw = appliance[4] || appliance[7];
    const id = { lights: "light", television: "tv", plug: "socket" }[raw] || raw;
    hooks.openSim?.("home");
    setTimeout(() => hooks.setDevice?.(id, state), 350);
    return `Turning ${state ? "on" : "off"} the ${id === "tv" ? "TV" : id}`;
  }

  if (has(/\b(snake|game|play)\b/)) {
    hooks.openSnake?.();
    return "Starting Snake";
  }
  if (has(/\b(bumper|braking|brake|car)\b/)) return hooks.openSim?.("car") ? "Opening the bumper car simulator" : null;
  if (has(/\b(cable|fault|underground)\b/)) return hooks.openSim?.("cable") ? "Opening the cable fault locator" : null;
  if (has(/\b(patient|monitor|health|hospital)\b/)) return hooks.openSim?.("patient") ? "Opening the patient monitor" : null;
  if (has(/\bsmart home|home automation\b/)) return hooks.openSim?.("home") ? "Opening the smart home" : null;

  if (has(/\b(resume|résumé|cv)\b/)) {
    hooks.link?.("Résumé");
    return "Here's the résumé";
  }
  if (has(/\bgithub\b/)) { hooks.link?.("GitHub"); return "Here's GitHub"; }
  if (has(/\blinked ?in\b/)) { hooks.link?.("LinkedIn"); return "Here's LinkedIn"; }

  const sections = [
    [/\bprojects?\b/, "projects", "Projects"], [/\b(experience|internships?|education|work)\b/, "experience", "Experience"],
    [/\b(skills?|tools|tech)\b/, "skills", "Skills"], [/\b(certificat\w*|courses?)\b/, "certifications", "Certifications"],
    [/\b(awards?|achievements?|activities)\b/, "achievements", "Achievements"], [/\b(papers?|publications?|research)\b/, "publications", "Publications"],
    [/\b(contact|email|reach|hire)\b/, "contact", "Contact"], [/\b(summary|about)\b/, "summary", "Summary"], [/\b(top|home|start)\b/, "top", "Top of the page"],
  ];
  if (has(/\b(show|open|go|take|scroll|jump|see|view)\b/) || t.split(" ").length <= 2) {
    for (const [re, id, label] of sections) if (re.test(t)) {
      scrollTo(id);
      return label === "Top of the page" ? "Back to the top" : `Here are the ${label.toLowerCase()}`;
    }
  }
  return null;
}

function start() {
  if (!on()) return;
  if (!SR) {
    show("Voice control isn’t available in this browser", "It works in Chrome, Edge and on Android. You can still type to the assistant.", "error");
    hide(4200);
    return;
  }
  if (listening) return rec.stop();
  rec = new SR();
  rec.lang = "en-IN";
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  let finalText = "";
  rec.onstart = () => {
    listening = true;
    show("Listening…", "", "listening");
  };
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    heard.textContent = `“${(finalText + interim).trim()}”`;
  };
  rec.onerror = (e) => {
    listening = false;
    const why = {
      "not-allowed": "Microphone access is blocked. Allow the microphone for this site in your browser settings.",
      "service-not-allowed": "Microphone access is blocked. Allow the microphone for this site in your browser settings.",
      "no-speech": "Didn’t catch anything. Tap the mic and try again.",
      "audio-capture": "No microphone was found.",
      network: "Speech recognition needs an internet connection.",
    }[e.error] || "Voice control stopped. Tap the mic to try again.";
    show("Couldn’t listen", why, "error");
    hide(3800);
  };
  rec.onend = () => {
    listening = false;
    const text = finalText.trim();
    if (!text) {
      if (ov.dataset.state === "listening") hide();
      return;
    }
    handle(text);
  };
  try {
    rec.start();
  } catch {
    listening = false;
  }
}

export function handle(text) {
  const done = runCommand(text);
  if (done) {
    show(done, `“${text}”`, "done");
    say(done);
    hide(1600);
    return done;
  }
  show("Asking the assistant…", `“${text}”`, "done");
  hide(900);
  hooks.ask?.(text, { speak: true });
  return "asked";
}

export function initVoice(h) {
  hooks = h;
  if (document.querySelector(".voice-ov")) return;
  ov = document.createElement("div");
  ov.className = "voice-ov";
  ov.hidden = true;
  ov.setAttribute("role", "status");
  ov.innerHTML = `
    <div class="voice-card">
      <div class="voice-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <p class="voice-status"></p>
      <p class="voice-heard"></p>
      <p class="voice-hint">Try: “show projects”, “light mode”, “open the bumper car”, “turn on the fan”, “play snake”, or ask any question.</p>
      <button type="button" class="chip voice-stop">Stop</button>
    </div>`;
  document.body.appendChild(ov);
  status = ov.querySelector(".voice-status");
  heard = ov.querySelector(".voice-heard");
  hint = ov.querySelector(".voice-hint");
  ov.querySelector(".voice-stop").addEventListener("click", () => {
    try { rec?.abort(); } catch {}
    listening = false;
    hide();
  });
  document.getElementById("voice-btn")?.addEventListener("click", start);
}

export const startVoice = start;
