// Turns a finished edition (the build's data.json) into the public one, in edition/.
//   node scripts/export-edition.mjs path/to/data.json
// The outlets' own summaries never leave this step. Where a summary names a place or topic that the page's
// filters look for, only the matched words are kept ("kw"), so a story stays in its region.
import { readFile, writeFile, readdir, rm, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = JSON.parse(await readFile(process.argv[2], "utf8"));
const app = await readFile(path.join(root, "site/app-1.js"), "utf8");
const filters = [...app.slice(app.indexOf("const T={"), app.indexOf("// Saved on this device")).matchAll(/re:\/((?:\\.|[^/\\])+)\/i/g)].map(m => new RegExp(m[1], "gi"));
if (filters.length < 10) throw new Error("the page's filters were not found in site/app-1.js");

const words = s => [...new Set(filters.flatMap(re => s.match(re) || []).map(w => w.toLowerCase()))].join(" · ");
const clean = o => {
  if (Array.isArray(o)) return o.map(clean);
  if (!o || typeof o !== "object") return o;
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (k === "summary" || k === "desc") { const kw = typeof v === "string" ? words(v) : ""; if (kw) out.kw = kw; }
    else out[k] = clean(v);
  }
  return out;
};

const { seen, history = {}, ...rest } = src;      // the registry's working memory stays with the editor
const text = JSON.stringify(clean({ ...rest, history: { dossiers: history.dossiers, palimpsest: history.palimpsest } }));

// Split into parts small enough for the GitHub connector. meta.json goes up last: it starts the build.
const dir = path.join(root, "edition"), SIZE = 45000;
await mkdir(dir, { recursive: true });
for (const f of await readdir(dir)) if (/^part-\d+\.txt$/.test(f)) await rm(path.join(dir, f));
const parts = []; let cur = "", bytes = 0;
for (const ch of text) { const n = Buffer.byteLength(ch); if (bytes + n > SIZE) { parts.push(cur); cur = ""; bytes = 0; } cur += ch; bytes += n; }
parts.push(cur);
for (const [i, p] of parts.entries()) await writeFile(path.join(dir, `part-${i + 1}.txt`), p);
const meta = { builtAt: src.builtAt, parts: parts.length, sha256: createHash("sha256").update(text).digest("hex") };
await writeFile(path.join(dir, "meta.json"), JSON.stringify(meta, null, 2) + "\n");
console.log(`[export] ${parts.length} parts, ${Buffer.byteLength(text)} bytes`);
// What to push, in this order, one call each. A part's "content" is a reference to the file, not its text.
for (const [i, p] of parts.entries()) console.log(JSON.stringify({ path: `edition/part-${i + 1}.txt`, content: `sha256:${createHash("sha256").update(p).digest("hex")}:${path.join(dir, `part-${i + 1}.txt`)}` }));
console.log("last, as plain text: " + JSON.stringify({ path: "edition/meta.json", content: JSON.stringify(meta, null, 2) + "\n" }));
