// The site's current content: edits saved in /admin, or content/content.json,
// whichever is newer. Shared by the content and assistant endpoints.
import defaults from "../../content/content.json" with { type: "json" };
import { normalizeContent } from "../../src/schema.js";
import { store } from "./store.mjs";

export const KEY = "content";

export function fileVersion() {
  const { content } = normalizeContent(defaults);
  return { ...content, updatedAt: defaults.updatedAt };
}

export async function currentContent() {
  const saved = await (await store("site")).get(KEY, { type: "json" });
  const file = fileVersion();
  if (saved && String(saved.updatedAt) > String(file.updatedAt)) return { ...saved, source: "admin" };
  return { ...file, source: "file" };
}
