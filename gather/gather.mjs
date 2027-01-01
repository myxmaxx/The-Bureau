// Runs on GitHub when a run pushes gather/request.json: reads every feed and the voices asked for, then locks the result.
// The log of a public repo is public, so it shows only codes and counts.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFeed, readTelegram, readNotes } from "./read.mjs";
import { lock } from "./lock.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const json = async p => JSON.parse(await readFile(path.join(root, p), "utf8"));
const request = await json("gather/request.json");
const { feeds } = await json("tools/lists/feeds.json"), { voices } = await json("tools/lists/voices.json");

async function get(url) {
  for (let turn = 1; ; turn++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { "User-Agent": "TheBureau/1.0 (+https://github.com/myxmaxx/The-Bureau)", Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, text/html, application/json, */*;q=0.5" } });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { final: res.status < 500 });
      const bytes = Buffer.from(await res.arrayBuffer());
      const charset = /charset=["']?([\w-]+)/i.exec(res.headers.get("content-type") || "")?.[1] || /<\?xml[^>]*encoding=["']([\w-]+)/i.exec(bytes.subarray(0, 200).toString("latin1"))?.[1] || "utf-8";
      let decoder; try { decoder = new TextDecoder(charset); } catch { decoder = new TextDecoder(); }
      return decoder.decode(bytes);
    } catch (e) {                                   // a refusal is final; a hiccup gets one more try
      if (e.final || turn === 2) throw e;
      await new Promise(r => setTimeout(r, 1500));
    }
  }
}
const isTelegram = u => /^https?:\/\/t\.me\/s\//.test(u);

async function one(desk, kind) {
  const out = { code: desk.code, kind, ...(desk.lang ? { lang: desk.lang } : {}) };
  if (desk.page || desk.read) return { ...out, ok: false, error: "not a feed" };      // list pages are still read by the run
  try {
    const url = (desk.url || desk.feed).replace(/(substack\.com)\/archive$/, "$1/feed");
    const text = await get(url), max = kind === "feed" ? 8 : 6;
    let items = isTelegram(url) ? readTelegram(text) : readFeed(text, { max: desk.match ? 60 : /bsky\.app/.test(url) ? 8 : max, only: desk.only });
    for (let n = 2; n <= (desk.pages || 1); n++) {                                                             // a feed that shows one story at a time: read its next pages too
      const more = await get(`${url}${url.includes("?") ? "&" : "?"}paged=${n}`).then(t => readFeed(t, { max, only: desk.only })).catch(() => []);
      if (!more.length) break;
      items.push(...more.filter(i => !items.some(x => x.link === i.link)));
    }
    if (desk.match) items = items.filter(i => i.link.includes(desk.match)).slice(0, max);                       // one language of a mixed feed
    if (desk.host) items.forEach(i => { i.link = i.link.replace(desk.host[0], desk.host[1]); });               // the feed's internal address, made public
    if (desk.telegram) items.push(...await get(desk.telegram).then(readTelegram).catch(() => []));
    if (desk.notes) {
      items.push(...await get(desk.notes).then(t => readNotes(t, desk.handle)).catch(() => []));
      items.sort((a, b) => new Date(b.date) - new Date(a.date));
    }
    if (kind === "voice") items = items.map(({ title, link, date }) => ({ title, link, date }));
    return items.length ? { ...out, ok: true, items } : { ...out, ok: false, error: "nothing to read" };
  } catch (e) {
    return { ...out, ok: false, error: String(e.name === "TimeoutError" ? "timed out" : e.cause?.code || e.message).slice(0, 60) };
  }
}

const wanted = request.voices === "all" ? voices : voices.filter(v => (request.voices || []).includes(v.code));
// A trial reads only the candidates written in the request, so nothing is added to the lists and no edition is touched.
const jobs = request.trial ? request.trial.map(d => [d, "voice"]) : [...feeds.map(f => [f, "feed"]), ...wanted.map(v => [v, "voice"])], results = [];
await Promise.all(Array.from({ length: 10 }, async () => { for (let j; (j = jobs.shift());) results.push(await one(...j)); }));
results.sort((a, b) => a.kind.localeCompare(b.kind) || a.code.localeCompare(b.code));
for (const r of results) console.log(`${r.ok ? "ok " : "✗  "} ${r.kind.padEnd(5)} ${r.code.padEnd(11)} ${r.ok ? r.items.length : r.error}`);
console.log(`${results.filter(r => r.ok).length} of ${results.length} read`);

await mkdir(path.join(root, "out"), { recursive: true });
await writeFile(path.join(root, "out/news.json"), JSON.stringify({ asked: request.asked, gathered: new Date().toISOString(), ...lock(JSON.stringify(results), request.key) }));
