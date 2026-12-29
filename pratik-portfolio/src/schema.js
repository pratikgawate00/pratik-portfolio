// Shape of the site's content. Shared by the admin editor (browser)
// and the API (Node), so both validate the same way.

const text = (label, max = 200, extra = {}) => ({ type: "text", label, max, ...extra });
const area = (label, max = 1200, extra = {}) => ({ type: "textarea", label, max, ...extra });
const url = (label, extra = {}) => ({ type: "url", label, max: 500, ...extra });
const lines = (label, extra = {}) => ({ type: "lines", label, max: 400, maxItems: 30, ...extra });

export const schema = {
  profile: {
    type: "object",
    label: "Profile",
    fields: {
      name: text("Name", 80, { required: true }),
      role: text("Subtitle under your name", 160),
      status: text("Status", 120, { hint: "Shown as a green pill. Leave empty to hide it." }),
      education: text("Education line", 200),
      cgpa: text("CGPA", 20, { hint: "For example: 8.6. Leave empty to hide it." }),
      location: text("Location", 120),
      email: { type: "email", label: "Email", max: 200 },
      phone: text("Phone", 40),
      github: url("GitHub URL"),
      linkedin: url("LinkedIn URL"),
      resume: url("Résumé link", { hint: "Upload a PDF in Files, then paste its link here." }),
      glance: area("At a glance", 500, { hint: "The short callout at the top, next to the light bulb." }),
      summary: area("Summary", 1500, { hint: "Leave a blank line between paragraphs." }),
      photo: { type: "image", label: "Profile photo", max: 500 },
      cover: { type: "image", label: "Cover image", max: 500, hint: "Your own photo. It sits under the live circuit, slightly darkened." },
      coverStyle: {
        type: "select",
        label: "Cover banner",
        hint: "Used when no cover image is uploaded.",
        options: [
          ["pcb", "PCB board"],
          ["scope", "Oscilloscope"],
          ["blueprint", "Blueprint schematic"],
          ["copper", "Copper traces"],
          ["waves", "Signal waves"],
          ["plain", "Plain gradient"],
        ],
      },
    },
  },
  stats: {
    type: "list",
    label: "Stats",
    itemLabel: "stat",
    titleField: "value",
    maxItems: 4,
    fields: {
      value: text("Number", 20, { required: true, hint: "For example: 300+, Top 50, 33 ms. The number counts up on the site." }),
      label: text("What it means", 80),
    },
  },
  experience: {
    type: "list",
    label: "Experience and education",
    itemLabel: "entry",
    titleField: "role",
    maxItems: 30,
    fields: {
      role: text("Role or degree", 160, { required: true }),
      org: text("Organization", 160),
      place: text("Place", 120),
      start: text("Start", 40, { hint: "For example: Oct 2026" }),
      end: text("End", 40, { hint: "Leave empty for a single date, or write Present." }),
      summary: area("Summary", 600),
      points: lines("Details, one per line", { hint: "Wrap words in **double stars** to make them bold." }),
      tech: lines("Skills used, one per line", { max: 60 }),
      badge: text("Badge", 40, { hint: "A small pill, for example: CGPA 8.6 or Certificate of Merit" }),
    },
  },
  projects: {
    type: "list",
    label: "Projects",
    itemLabel: "project",
    titleField: "title",
    maxItems: 30,
    fields: {
      title: text("Title", 160, { required: true }),
      category: text("Type", 40, { hint: "Used for the filter chips, for example IoT or Embedded." }),
      highlight: text("Label on the card", 120, { hint: "Shown in the colored band, for example: IoT · Most Popular Project 2026" }),
      date: text("Date", 40),
      role: text("Your role", 120),
      summary: area("Summary", 700),
      points: lines("Details, one per line", { hint: "Wrap words in **double stars** to make them bold." }),
      tagline: text("One-line footer", 120),
      tech: lines("Parts and tools, one per line", { max: 60 }),
      links: { type: "links", label: "Links", hint: "One per line: Label | https://…", maxItems: 6 },
      image: { type: "image", label: "Photo", max: 500 },
      imageAlt: text("Photo description", 200, { hint: "What the photo shows, for screen readers." }),
    },
  },
  publications: {
    type: "list",
    label: "Publications",
    itemLabel: "publication",
    titleField: "title",
    maxItems: 20,
    fields: {
      authors: text("Authors", 300),
      title: text("Title", 300, { required: true }),
      venue: text("Journal or conference", 300),
      details: text("Volume, pages, ISSN", 200),
      date: text("Date", 40),
      url: url("Link to the paper"),
    },
  },
  recognition: {
    type: "list",
    label: "Awards and certifications",
    itemLabel: "item",
    titleField: "title",
    maxItems: 40,
    fields: {
      title: text("Title", 160, { required: true }),
      issuer: text("Issued by", 200),
      date: text("Date", 40),
      kind: { type: "select", label: "Kind", options: [["award", "Award"], ["certification", "Certification"]] },
    },
  },
  toolkit: {
    type: "list",
    label: "Technical skills",
    itemLabel: "group",
    titleField: "group",
    maxItems: 12,
    fields: {
      group: text("Group", 60, { required: true }),
      items: lines("Items, one per line", { max: 60 }),
    },
  },
};

export function isSafeUrl(value) {
  if (typeof value !== "string" || !value) return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  return /^(https?:\/\/|mailto:|tel:)/i.test(value);
}

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

function clean(value, max) {
  return String(value ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
}

function field(def, value, path, errors) {
  switch (def.type) {
    case "text":
    case "textarea": {
      const v = clean(value, def.max);
      if (def.required && !v) errors.push(`${path}: ${def.label} is required.`);
      return v;
    }
    case "email": {
      const v = clean(value, def.max);
      if (v && !EMAIL.test(v)) errors.push(`${path}: “${v}” is not an email address.`);
      return v;
    }
    case "url":
    case "image": {
      const v = clean(value, def.max);
      if (v && !isSafeUrl(v)) errors.push(`${path}: links must start with https://, http://, mailto:, tel: or /.`);
      return v;
    }
    case "select": {
      const allowed = def.options.map((o) => o[0]);
      return allowed.includes(value) ? value : allowed[0];
    }
    case "lines": {
      const arr = Array.isArray(value) ? value : String(value ?? "").split("\n");
      return arr.map((s) => clean(s, def.max)).filter(Boolean).slice(0, def.maxItems);
    }
    case "links": {
      const arr = Array.isArray(value) ? value : [];
      return arr
        .map((l) => ({ label: clean(l?.label, 120), url: clean(l?.url, 500) }))
        .filter((l) => l.label || l.url)
        .slice(0, def.maxItems)
        .map((l, i) => {
          if (!isSafeUrl(l.url)) errors.push(`${path}: link ${i + 1} needs a URL starting with https://, http:// or /.`);
          return { label: l.label || l.url, url: l.url };
        });
    }
    default:
      return undefined;
  }
}

function record(fields, value, path, errors) {
  const out = {};
  const src = value && typeof value === "object" ? value : {};
  for (const [key, def] of Object.entries(fields)) out[key] = field(def, src[key], `${path} › ${def.label}`, errors);
  return out;
}

// Returns { content, errors }. Unknown keys are dropped; strings are trimmed and capped.
export function normalizeContent(input) {
  const errors = [];
  const src = input && typeof input === "object" ? input : {};
  const content = {};
  for (const [key, def] of Object.entries(schema)) {
    if (def.type === "object") {
      content[key] = record(def.fields, src[key], def.label, errors);
    } else {
      const items = Array.isArray(src[key]) ? src[key].slice(0, def.maxItems) : [];
      content[key] = items.map((item, i) => record(def.fields, item, `${def.label} ${i + 1}`, errors));
    }
  }
  return { content, errors };
}
