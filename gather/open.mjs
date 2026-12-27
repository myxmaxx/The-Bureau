// Step 2 of a run. Waits for GitHub's answer, opens it and saves the stories where the build reads them.
//   node app/gather/open.mjs --in=~/bureau/in --lists=~/bureau/lists
// Step 3, only for desks in other languages: write translated.json as it asks, then
//   node app/gather/open.mjs --in=~/bureau/in --translated=translated.json
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import os from "node:os";
import { unlock } from "./lock.mjs";

const arg = n => process.argv.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3).replace(/^~(?=\/)/, os.homedir());
const REPO = process.env.BUREAU_REPO || "https://github.com/myxmaxx/The-Bureau", WAIT = +(process.env.BUREAU_WAIT || 360), DAY3 = 72 * 36e5;
const dir = path.resolve(arg("in") || "in");
const fileOf = r => path.join(dir, `${r.kind === "voice" ? "voice-" : ""}${r.code}.jsonl`);
const save = (r, items) => writeFile(fileOf(r), items.map(i => JSON.stringify(i)).join("\n") + "\n");
await mkdir(dir, { recursive: true });

if (arg("translated")) {
  const waiting = JSON.parse(await readFile("to-translate.json", "utf8")), done = JSON.parse(await readFile(arg("translated"), "utf8"));
  for (const r of waiting) {
    const mine = new Map((done[r.code] || []).map(t => [t.n, t]));
    const items = r.items.filter(i => mine.get(i.n)?.title).map(i => ({ orig: i.orig, title: mine.get(i.n).title, link: i.link, date: i.date, ...(i.desc ? { desc: mine.get(i.n).desc || "" } : {}) }));
    if (items.length) await save(r, items);
    console.log(`${r.code}: ${items.length} of ${r.items.length} translated and saved`);
  }
  process.exit(0);
}

const run = JSON.parse(await readFile("gather-run.json", "utf8"));
let box = null;
for (const end = Date.now() + WAIT * 1000; !box && Date.now() < end;) {
  try {
    await rm("gathered", { recursive: true, force: true });
    execFileSync("git", ["clone", "-q", "--depth", "1", "--branch", "feeds", REPO, "gathered"], { stdio: "ignore", timeout: 60000 });
    const b = JSON.parse(await readFile("gathered/news.json", "utf8"));
    if (b.asked === run.asked) box = b;
  } catch { /* not there yet */ }
  if (!box) await new Promise(r => setTimeout(r, 10000));
}
if (!box) { console.log("NO ANSWER from GitHub: read every feed and voice the old way (RUN.md, section 2)."); process.exit(2); }
const results = JSON.parse(unlock(box, run.mine));
await rm("gather-run.json"); await rm("gathered", { recursive: true, force: true });

const fresh = r => r.kind === "voice" ? r.items : r.items.filter(i => !(Date.now() - new Date(i.date) > DAY3));
const waiting = [], old = [];
let saved = 0;
for (const r of results) {
  const items = r.ok ? fresh(r) : [];
  if (!r.ok) old.push(`${r.code} (${r.error})`);
  else if (!items.length) console.log(`${r.code}: nothing newer than three days, left out`);
  else if (r.lang) waiting.push({ code: r.code, kind: r.kind, lang: r.lang, items: items.map((i, n) => ({ n, orig: i.title, desc: i.desc, link: i.link, date: i.date })) });
  else { await save(r, items); saved++; }
}
// A source or voice added to the working lists since the repo's copy was made is read the old way too.
if (arg("lists")) {
  const list = async n => JSON.parse(await readFile(path.join(arg("lists"), `${n}.json`), "utf8"))[n], known = new Set(results.map(r => r.code));
  const voices = (await list("voices")).filter(v => run.voices === "all" || run.voices.includes(v.code));
  [...await list("feeds"), ...voices].filter(d => !known.has(d.code)).forEach(d => old.push(`${d.code} (new to the lists)`));
}
await writeFile("to-translate.json", JSON.stringify(waiting, null, 1));
console.log(`${saved} saved, gathered at ${box.gathered}`);
console.log(old.length ? `READ THE OLD WAY: ${old.join(", ")}` : "Nothing left to read the old way.");
if (waiting.length) {
  console.log(`TO TRANSLATE: ${waiting.map(w => `${w.code} (${w.lang}, ${w.items.length})`).join(", ")}. Write translated.json: {"CODE": [{"n": 0, "title": "literal English", "desc": "literal English"}]}. n, original and description:`);
  for (const w of waiting) { console.log(`\n${w.code}`); w.items.forEach(i => console.log(`${i.n} | ${i.orig}${i.desc ? ` | ${i.desc}` : ""}`)); }
}
