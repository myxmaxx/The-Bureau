// Puts the public page together in dist/:  node scripts/build.mjs
import { readFile, writeFile, readdir, mkdir, rm, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { icon } from "./icon.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (...p) => path.join(root, ...p), read = p => readFile(at(p), "utf8");
const sha = s => createHash("sha256").update(s).digest("hex");
const joined = async (dir, re) => {
  const names = (await readdir(at(dir))).filter(f => re.test(f)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  return (await Promise.all(names.map(f => read(`${dir}/${f}`)))).join("");
};

// The edition: checked whole, so half a set of parts is never published.
const meta = JSON.parse(await read("edition/meta.json"));
const text = (await Promise.all(Array.from({ length: meta.parts }, (_, i) => read(`edition/part-${i + 1}.txt`)))).join("");
if (sha(text) !== meta.sha256) throw new Error("The edition's parts don't match meta.json: the last page stays up.");
const data = JSON.parse(text);
if (!data.leads?.length || !data.ledger?.length) throw new Error("The edition has no leads or no files.");
if (/"(summary|desc)":/.test(text)) throw new Error("The edition carries outlets' summaries, which must not be published.");

const geo = await joined("site", /^geo-\d+\.txt$/);
JSON.parse(geo);

await rm(at("dist"), { recursive: true, force: true });
await mkdir(at("dist"), { recursive: true });
await writeFile(at("dist/data.json"), text);
await writeFile(at("dist/geo.js"), `window.GEO=${geo};\n`);
const app = await joined("site", /^app-\d+\.js$/);       // one script, kept in two files
await writeFile(at("dist/app.js"), app);
for (const f of ["index.html", "style.css", "manifest.webmanifest"]) await copyFile(at("site", f), at("dist", f));
for (const [name, size, scale] of [["icon-180.png", 180, 1.08], ["icon-192.png", 192, 1.12], ["icon-512.png", 512, 1.12], ["icon-maskable-512.png", 512, 0.96]]) await writeFile(at("dist", name), icon(size, scale));
const design = await Promise.all(["index.html", "style.css", "sw.js"].map(f => read(`site/${f}`)));
await writeFile(at("dist/sw.js"), (await read("site/sw.js")).replace("__BUILD__", sha(design.join("") + app + geo + text).slice(0, 12)));
await writeFile(at("dist/robots.txt"), "User-agent: *\nDisallow: /\n");
await writeFile(at("dist/.nojekyll"), "");
console.log(`[build] edition of ${meta.builtAt}: ${data.leads.length} leads, ${data.ledger.length} files`);
