import { schema, normalizeContent } from "/schema.js";

const $ = (sel, el = document) => el.querySelector(sel);

// Tiny element builder. Text is always set as text, never parsed as HTML.
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "value") el.value = v;
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

let uid = 0;
const fmtDate = (iso) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/* ---------- Server calls ---------- */

async function api(path, { method = "GET", body, form } = {}) {
  const headers = { "x-requested-with": "admin" };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(path, { method, headers, body: payload, credentials: "same-origin" });
  } catch {
    throw new Error("Couldn’t reach the server. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/api/session") showLogin("Your session has ended. Log in again.");
  if (!res.ok) {
    const err = new Error(data.error || `The server answered ${res.status}.`);
    err.details = data.details;
    throw err;
  }
  return data;
}

let toastTimer;
function toast(message) {
  const t = $("#toast");
  t.textContent = message;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3600);
}

/* ---------- Login ---------- */

function showLogin(message = "") {
  $("#booting").hidden = true;
  $("#shell").hidden = true;
  $("#login").hidden = false;
  $(".login-msg").textContent = message;
  $("#pw").focus();
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pw = $("#pw");
  const btn = $("#login-form button");
  if (!pw.value) {
    $(".login-msg").textContent = "Enter your admin password.";
    pw.focus();
    return;
  }
  btn.disabled = true;
  try {
    await api("/api/session", { method: "POST", body: { password: pw.value } });
    pw.value = "";
    showShell();
  } catch (err) {
    $(".login-msg").textContent = err.message;
    pw.select();
  } finally {
    btn.disabled = false;
  }
});

$("#logout").addEventListener("click", async () => {
  if (isDirty() && !confirm("You have unsaved changes. Log out anyway?")) return;
  await api("/api/session", { method: "DELETE" }).catch(() => {});
  saved = draft = null;
  showLogin("You’re logged out.");
});

let shellReady = false;
function showShell() {
  $("#booting").hidden = true;
  $("#login").hidden = true;
  $("#shell").hidden = false;
  if (!shellReady) {
    shellReady = true;
    window.addEventListener("hashchange", route);
  }
  loadMessages();
  loadContent();
  route();
}

/* ---------- Tabs ---------- */

const TABS = ["messages", "content", "files"];
function route() {
  const tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "messages";
  for (const t of TABS) {
    $(`#pane-${t}`).hidden = t !== tab;
    const link = $(`.tabs [data-tab="${t}"]`);
    if (t === tab) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (tab === "files") loadFiles();
}

/* ---------- Messages ---------- */

let messages = [];

async function loadMessages() {
  try {
    ({ messages } = await api("/api/messages"));
    renderMessages();
  } catch (err) {
    $("#messages-list").replaceChildren(h("p", { class: "empty" }, err.message));
  }
}

function renderMessages() {
  const unread = messages.filter((m) => !m.read).length;
  $("#unread").hidden = !unread;
  $("#unread").textContent = String(unread);
  const list = $("#messages-list");
  if (!messages.length) {
    list.replaceChildren(h("p", { class: "empty" }, "No messages yet. When someone uses the contact form on your site, it shows up here."));
    return;
  }
  list.replaceChildren(
    ...messages.map((m) =>
      h(
        "article",
        { class: `msg${m.read ? "" : " unread"}` },
        h("div", { class: "msg-head" }, h("p", { class: "msg-from" }, m.name), h("p", { class: "msg-when" }, fmtDate(m.createdAt))),
        h("p", { class: "msg-email" }, m.email),
        h("p", { class: "msg-body" }, m.message),
        h(
          "div",
          { class: "msg-actions" },
          h("a", { class: "btn-link", href: `mailto:${m.email}?subject=${encodeURIComponent("Re: your message on my portfolio")}`, onclick: () => !m.read && setRead(m, true) }, "Reply by email"),
          h("button", { type: "button", class: "ghost", onclick: () => setRead(m, !m.read) }, m.read ? "Mark as unread" : "Mark as read"),
          h("button", { type: "button", class: "danger", onclick: () => deleteMessage(m) }, "Delete"),
        ),
      ),
    ),
  );
}

async function setRead(m, read) {
  try {
    Object.assign(m, await api(`/api/messages/${encodeURIComponent(m.id)}`, { method: "PATCH", body: { read } }));
    renderMessages();
  } catch (err) {
    toast(err.message);
  }
}

async function deleteMessage(m) {
  if (!confirm(`Delete the message from ${m.name}? This can’t be undone.`)) return;
  try {
    await api(`/api/messages/${encodeURIComponent(m.id)}`, { method: "DELETE" });
    messages = messages.filter((x) => x !== m);
    renderMessages();
    toast("Message deleted.");
  } catch (err) {
    toast(err.message);
  }
}

/* ---------- Content editor ---------- */

let saved = null; // what the live site shows
let draft = null; // what you're editing
let source = "file";
let section = "profile";
const openItems = new Set();

const strip = (c) => JSON.stringify(normalizeContent(c).content);
const isDirty = () => Boolean(saved && draft && strip(saved) !== strip(draft));

async function loadContent() {
  try {
    const c = await api("/api/content");
    source = c.source;
    delete c.source;
    saved = c;
    draft = structuredClone(c);
    openItems.clear();
    renderSectionNav();
    renderEditor();
    updateSavebar();
  } catch (err) {
    $("#editor").replaceChildren(h("p", { class: "empty" }, err.message));
  }
}

function renderSectionNav() {
  const nav = $("#section-nav");
  nav.replaceChildren(
    ...Object.entries(schema).map(([key, def]) =>
      h("button", { type: "button", "aria-current": key === section ? "true" : null, onclick: () => { section = key; renderSectionNav(); renderEditor(); } }, def.label),
    ),
    ...(source === "admin" ? [h("button", { type: "button", class: "reset", onclick: resetToFile }, "Reset to content.json")] : []),
  );
}

function blank(def) {
  const item = {};
  for (const [k, f] of Object.entries(def.fields)) item[k] = f.type === "lines" || f.type === "links" ? [] : f.type === "select" ? f.options[0][0] : "";
  return item;
}

function renderEditor() {
  const def = schema[section];
  const editor = $("#editor");
  const head = h("div", { class: "editor-head" }, h("h1", {}, def.label));

  if (def.type === "object") {
    editor.replaceChildren(head, h("div", { class: "card" }, ...fields(def.fields, draft[section])));
    return;
  }

  const list = draft[section];
  const add = h(
    "button",
    {
      type: "button",
      class: "ghost add",
      disabled: list.length >= def.maxItems,
      onclick: () => {
        const item = blank(def);
        list.push(item);
        openItems.add(item);
        renderEditor();
        updateSavebar();
        editor.querySelector(".item:last-of-type input, .item:last-of-type textarea")?.focus();
      },
    },
    `Add ${def.itemLabel}`,
  );
  const body = list.length
    ? h("div", {}, ...list.map((item, i) => itemEl(def, list, item, i)))
    : h("p", { class: "empty" }, `No ${def.label.toLowerCase()} yet. This section is hidden on the site until you add one.`);
  editor.replaceChildren(head, body, add);
}

function itemEl(def, list, item, i) {
  const title = h("span", { class: "item-title" });
  const name = () => item[def.titleField] || `New ${def.itemLabel}`;
  const setTitle = () => {
    title.textContent = name();
    title.classList.toggle("untitled", !item[def.titleField]);
  };
  setTitle();

  const move = (dir) => (e) => {
    e.preventDefault();
    const j = i + dir;
    [list[i], list[j]] = [list[j], list[i]];
    renderEditor();
    updateSavebar();
  };
  const remove = (e) => {
    e.preventDefault();
    if (!confirm(`Remove “${name()}”? You can still discard this before saving.`)) return;
    list.splice(i, 1);
    openItems.delete(item);
    renderEditor();
    updateSavebar();
  };

  const details = h(
    "details",
    { class: "item", open: openItems.has(item) },
    h(
      "summary",
      {},
      title,
      h(
        "span",
        { class: "item-tools" },
        h("button", { type: "button", class: "icon-btn", "aria-label": `Move ${name()} up`, disabled: i === 0, onclick: move(-1) }, "↑"),
        h("button", { type: "button", class: "icon-btn", "aria-label": `Move ${name()} down`, disabled: i === list.length - 1, onclick: move(1) }, "↓"),
        h("button", { type: "button", class: "icon-btn remove", onclick: remove }, "Remove"),
      ),
    ),
    h("div", { class: "item-body" }, ...fields(def.fields, item, setTitle)),
  );
  details.addEventListener("toggle", () => (details.open ? openItems.add(item) : openItems.delete(item)));
  return details;
}

// Short fields sit two to a row.
const isShort = (f) => f.type === "select" || (f.type === "text" && f.max <= 60);

function fields(defs, obj, onChange = () => {}) {
  const out = [];
  let row = null;
  for (const [key, def] of Object.entries(defs)) {
    const el = widget(key, def, obj, () => {
      onChange();
      updateSavebar();
    });
    if (isShort(def)) {
      if (row && row.children.length < 2) {
        row.append(el);
        continue;
      }
      row = h("div", { class: "f-row" }, el);
      out.push(row);
    } else {
      row = null;
      out.push(el);
    }
  }
  return out;
}

function widget(key, def, obj, changed) {
  const id = `f-${++uid}`;
  const hint = def.hint ? h("p", { class: "hint", id: `${id}-hint` }, def.hint) : null;
  const base = { id, "aria-describedby": hint ? `${id}-hint` : null };
  let input;

  switch (def.type) {
    case "image":
      return imageField(id, key, def, obj, changed);
    case "textarea":
      input = h("textarea", { ...base, rows: 4, maxlength: def.max, value: obj[key] ?? "" });
      input.addEventListener("input", () => { obj[key] = input.value; changed(); });
      break;
    case "lines": {
      const v = obj[key] || [];
      input = h("textarea", { ...base, rows: Math.min(10, Math.max(3, v.length + 1)), value: v.join("\n") });
      input.addEventListener("input", () => { obj[key] = input.value.split("\n"); changed(); });
      break;
    }
    case "links": {
      const v = (obj[key] || []).map((l) => `${l.label} | ${l.url}`);
      input = h("textarea", { ...base, rows: Math.max(2, v.length + 1), value: v.join("\n") });
      input.addEventListener("input", () => {
        obj[key] = input.value
          .split("\n")
          .map((line) => {
            const at = line.lastIndexOf("|");
            return at < 0 ? { label: "", url: line.trim() } : { label: line.slice(0, at).trim(), url: line.slice(at + 1).trim() };
          })
          .filter((l) => l.label || l.url);
        changed();
      });
      break;
    }
    case "select":
      input = h("select", base, ...def.options.map(([v, label]) => h("option", { value: v, selected: obj[key] === v }, label)));
      input.addEventListener("change", () => { obj[key] = input.value; changed(); });
      break;
    default:
      input = h("input", {
        ...base,
        type: def.type === "email" ? "email" : "text",
        inputmode: def.type === "url" ? "url" : null,
        maxlength: def.max,
        value: obj[key] ?? "",
      });
      input.addEventListener("input", () => { obj[key] = input.value; changed(); });
  }
  return h("div", { class: "f" }, h("label", { for: id }, def.label), input, hint);
}

function imageField(id, key, def, obj, changed) {
  const preview = h("img", { alt: "", hidden: !obj[key] });
  if (obj[key]) preview.src = obj[key];
  const input = h("input", { id, type: "text", inputmode: "url", value: obj[key] || "", placeholder: "Upload a photo, or paste a link" });
  const show = (v) => {
    preview.hidden = !v;
    if (v) preview.src = v;
  };
  input.addEventListener("input", () => { obj[key] = input.value.trim(); show(obj[key]); changed(); });

  const picker = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/gif", hidden: true });
  const upload = h("button", { type: "button", class: "ghost", onclick: () => picker.click() }, "Upload photo");
  const clear = h("button", { type: "button", class: "ghost", onclick: () => { obj[key] = ""; input.value = ""; show(""); changed(); } }, "Remove photo");
  picker.addEventListener("change", async () => {
    const file = picker.files[0];
    if (!file) return;
    upload.disabled = true;
    upload.textContent = "Uploading…";
    try {
      const { url } = await uploadFile(file);
      obj[key] = url;
      input.value = url;
      show(url);
      changed();
      toast("Photo uploaded. Save changes to put it on the site.");
    } catch (err) {
      toast(err.message);
    } finally {
      upload.disabled = false;
      upload.textContent = "Upload photo";
      picker.value = "";
    }
  });

  return h(
    "div",
    { class: "f" },
    h("label", { for: id }, def.label),
    h("div", { class: "img-field" }, preview, h("div", { class: "img-controls" }, input, h("div", { class: "img-buttons" }, upload, clear, picker))),
  );
}

function updateSavebar() {
  const dirty = isDirty();
  $("#savebar").hidden = !dirty;
  if (!dirty) $("#save-errors").hidden = true;
}

function showErrors(list) {
  const ul = $("#save-errors");
  ul.replaceChildren(...list.map((e) => h("li", {}, e)));
  ul.hidden = !list.length;
}

async function save() {
  const { content, errors } = normalizeContent(draft);
  showErrors(errors);
  if (errors.length) {
    $("#save-state").textContent = "Fix these before saving:";
    return;
  }
  const btn = $("#save");
  btn.disabled = true;
  btn.textContent = "Saving…";
  try {
    const res = await api("/api/content", { method: "PUT", body: content });
    source = res.source;
    delete res.source;
    const openIdx = Array.isArray(draft[section]) ? draft[section].map((it, i) => (openItems.has(it) ? i : -1)).filter((i) => i >= 0) : [];
    saved = res;
    draft = structuredClone(res);
    openItems.clear();
    if (Array.isArray(draft[section])) for (const i of openIdx) if (draft[section][i]) openItems.add(draft[section][i]);
    renderSectionNav();
    renderEditor();
    updateSavebar();
    toast("Saved. Your site shows the changes now.");
  } catch (err) {
    $("#save-state").textContent = "Couldn’t save:";
    showErrors(err.details || [err.message]);
  } finally {
    btn.disabled = false;
    btn.textContent = "Save changes";
  }
}

$("#save").addEventListener("click", save);
$("#discard").addEventListener("click", () => {
  if (!confirm("Discard all unsaved changes?")) return;
  draft = structuredClone(saved);
  openItems.clear();
  renderEditor();
  updateSavebar();
  $("#save-state").textContent = "You have unsaved changes.";
});

async function resetToFile() {
  if (!confirm("Replace everything you’ve edited here with the content in content/content.json? This can’t be undone.")) return;
  try {
    const res = await api("/api/content", { method: "DELETE" });
    source = res.source;
    delete res.source;
    saved = res;
    draft = structuredClone(res);
    openItems.clear();
    renderSectionNav();
    renderEditor();
    updateSavebar();
    toast("Reset. The site now shows content.json.");
  } catch (err) {
    toast(err.message);
  }
}

document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && isDirty()) {
    e.preventDefault();
    save();
  }
});

window.addEventListener("beforeunload", (e) => {
  if (isDirty()) {
    e.preventDefault();
    e.returnValue = "";
  }
});

/* ---------- Files ---------- */

function uploadFile(file) {
  const form = new FormData();
  form.append("file", file);
  return api("/api/media", { method: "POST", form });
}

async function loadFiles() {
  const list = $("#files-list");
  try {
    const { files } = await api("/api/media");
    if (!files.length) {
      list.replaceChildren(h("p", { class: "empty" }, "No uploads yet. Upload project photos, or a PDF of your résumé."));
      return;
    }
    list.replaceChildren(
      ...files.map((f) =>
        h(
          "div",
          { class: "file" },
          f.type.startsWith("image/") ? h("img", { class: "thumb", src: f.url, alt: "" }) : h("span", { class: "thumb" }, "PDF"),
          h("div", {}, h("p", { class: "file-name" }, f.name), h("p", { class: "file-meta" }, `${fmtSize(f.size)}, ${f.url}`)),
          h(
            "div",
            { class: "file-actions" },
            h("button", { type: "button", class: "ghost", onclick: () => copyLink(f.url) }, "Copy link"),
            h("button", { type: "button", class: "danger", onclick: () => deleteFile(f) }, "Delete"),
          ),
        ),
      ),
    );
  } catch (err) {
    list.replaceChildren(h("p", { class: "empty" }, err.message));
  }
}

async function copyLink(url) {
  try {
    await navigator.clipboard.writeText(url);
    toast(`Copied ${url}`);
  } catch {
    toast(`Copy this link: ${url}`);
  }
}

async function deleteFile(f) {
  if (!confirm(`Delete ${f.name}? Anywhere on the site that uses it will lose it.`)) return;
  try {
    await api(`/api/media/${encodeURIComponent(f.key)}`, { method: "DELETE" });
    toast("File deleted.");
    loadFiles();
  } catch (err) {
    toast(err.message);
  }
}

$("#file-input").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    await uploadFile(file);
    toast(`Uploaded ${file.name}.`);
    loadFiles();
  } catch (err) {
    toast(err.message);
  } finally {
    e.target.value = "";
  }
});

/* ---------- Start ---------- */

api("/api/session")
  .then(({ admin }) => (admin ? showShell() : showLogin()))
  .catch(() => showLogin());
