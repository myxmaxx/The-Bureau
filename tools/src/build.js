// Fetch → rank → (brief) → write dist/index.html and dist/data.json
//   node src/build.js              live feeds
//   node src/build.js --fixtures   sample feeds in ./fixtures (works offline)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchAll } from "./fetch.js";
import { rank } from "./rank.js";
import { brief } from "./brief.js";
import { makeClassifier } from "./classify.js";
import { carryHistory, carryDossiers, carryVoices, sundayEdition, londonDay } from "./history.js";
import { blindSpots } from "./blindspots.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fromArg = process.argv.find(a => a.startsWith("--from="));       // --from=<dir>: feeds saved as <CODE>.xml, real clock
const useFixtures = process.argv.includes("--fixtures") || !!fromArg;
const fixturesPath = fromArg ? path.resolve(fromArg.slice(7)) : path.join(root, "fixtures");

const readJSON = async p => JSON.parse(await readFile(path.join(root, p), "utf8"));

const { feeds } = await readJSON("lists/feeds.json");
const { collections } = await readJSON("lists/sources.json");

const now = useFixtures && !fromArg ? Date.parse("2026-11-21T03:00:00Z") : Date.now();
// The previous edition (<from>/prev.json = the live data.json): open files, dossiers, first-seen times, and voices on evening runs.
const prev = useFixtures ? await readFile(path.join(fixturesPath, "prev.json"), "utf8").then(JSON.parse).catch(() => null) : null;
const { items, status } = await fetchAll(feeds, { fixturesDir: useFixtures ? fixturesPath : null, now });

// First-seen times: undated items (mostly Telegram posts) keep the time they were first seen, carried in data.json "seen",
// instead of taking each build's time and looking new in every edition. Older than 72 hours since first seen: set aside.
const SEEN_DAYS = 7, MAX_AGE_MS = 72 * 36e5;
const linkKey = u => (u || "").split("?")[0].replace(/\/$/, "");
const seen = { ...(prev?.seen || {}) };
(prev?.ledger || []).forEach(f => { const k = linkKey(f.link); if (f.link && f.published && !seen[k]) seen[k] = f.published; });
(prev?.voices || []).forEach(v => (v.posts || []).forEach(p => { const k = linkKey(p.link); if (p.link && p.published && !seen[k]) seen[k] = p.published; }));
const stampSeen = (link, fallback) => { const k = linkKey(link); if (!seen[k]) seen[k] = fallback; return seen[k]; };
let restamped = 0, stale = 0;
for (let k = items.length - 1; k >= 0; k--) {
  const it = items[k];
  if (!it.undated) continue;
  const first = stampSeen(it.link, it.published);
  if (first !== it.published) { it.published = first; restamped++; }
  if (now - new Date(first) > MAX_AGE_MS) { items.splice(k, 1); stale++; }
}
if (restamped || stale) console.log(`[first seen] ${restamped} undated items keep an earlier first-seen time · ${stale} first seen over 72 hours ago set aside`);

// De-duplication within each desk: the same link, or a near-identical title (a Telegram post repeating an RSS headline).
// The RSS item is kept first; otherwise the earlier one in feed order.
const words = t => (t || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(w => w.length > 1);
const similar = (a, b) => {
  const A = words(a), B = words(b);
  if (A.length < 4 || B.length < 4) return A.join(" ") === B.join(" ") && A.length > 0;
  const [s, l] = A.length <= B.length ? [A, B] : [B, A];
  if (l.slice(0, s.length).join(" ") === s.join(" ")) return true;      // one starts with the other
  const L = new Set(l); const shared = s.filter(w => L.has(w)).length;
  return shared / s.length >= 0.8;
};
const isTg = it => /^https?:\/\/t\.me\//.test(it.link || "");
{
  const byDesk = new Map();
  items.forEach(it => { if (!byDesk.has(it.code)) byDesk.set(it.code, []); byDesk.get(it.code).push(it); });
  const drop = new Set();
  for (const list of byDesk.values()) {
    const order = list.slice().sort((a, b) => (isTg(a) - isTg(b)) || (a.feedPos - b.feedPos));
    const keptHere = [];
    for (const it of order) {
      const twin = keptHere.find(x => linkKey(x.link) === linkKey(it.link) || similar(x.title, it.title) || (it.orig && x.orig && similar(x.orig, it.orig)));
      if (twin) drop.add(it); else keptHere.push(it);
    }
  }
  if (drop.size) { for (let k = items.length - 1; k >= 0; k--) if (drop.has(items[k])) items.splice(k, 1); console.log(`[dedupe] ${drop.size} duplicate items removed (same link or near-identical title within a desk)`); }
}

// The Western comparison feeds ("baseline") are set aside at once: they only feed Blind spots.
const baseCodes = new Set(feeds.filter(f => f.baseline).map(f => f.code));
const baseline = items.filter(it => baseCodes.has(it.code)), baseStatus = status.filter(s => baseCodes.has(s.code));
for (let k = items.length - 1; k >= 0; k--) if (baseCodes.has(items[k].code)) items.splice(k, 1);
for (let k = status.length - 1; k >= 0; k--) if (baseCodes.has(status[k].code)) status.splice(k, 1);
const ok = status.filter(s => s.ok);
console.log(`[fetch] ${ok.length}/${status.length} desks reporting, ${items.length} items`);
status.filter(s => !s.ok).forEach(s => console.log(`[fetch]   ✗ ${s.code} ${s.name}: ${s.error}`));

// --editor=<file.json>: a human (or Claude) picks leads, Under the radar and Marginalia, writes the notes,
// and can move any file between drawers:  "classes": { "geo": [urls], "misc": [urls], "drop": [urls] }
const editorArg = process.argv.find(a => a.startsWith("--editor="));
const editor = editorArg ? JSON.parse(await readFile(path.resolve(editorArg.slice(9)), "utf8")) : null;
const key = u => (u || "").split("?")[0];

// Sort every file: geopolitics stays in the registry, the rest waits for Marginalia, lifestyle/promotional goes.
const filters = await readJSON("lists/filters.json").catch(() => ({ url: [], title: [] }));
const classify = makeClassifier(filters);
const override = new Map();
for (const [cls, urls] of Object.entries(editor?.classes || {})) (urls || []).forEach(u => override.set(key(u), cls));
items.forEach(it => { it.cls = override.get(key(it.link)) || classify(it); });
const misc = items.filter(it => it.cls === "misc");
baseline.forEach(it => { it.cls = classify(it); });
const counts = items.reduce((a, it) => (a[it.cls] = (a[it.cls] || 0) + 1, a), {});
console.log(`[classify] geopolitics ${counts.geo || 0} · other ${counts.misc || 0} · dropped ${counts.drop || 0}`);
// The Tech shelf adds to the registry without taking it over: at most 4 files per tech source.
const shelfCount = {};
// Files the editor chose (leads, Magnolia) are never dropped by the cap.
const pinned = new Set([...(editor?.leads || []).flatMap(l => l.links || []), ...(editor?.marginalia || []).map(m => m.link)].map(key));
const geoItems = items.filter(it => it.cls === "geo").sort((a, b) => new Date(b.published) - new Date(a.published))
  .filter(it => it.shelf !== "tech" || pinned.has(key(it.link)) || (shelfCount[it.code] = (shelfCount[it.code] || 0) + 1) <= 4);
// Per-source cap (feeds.json "max"): a prolific source keeps only its strongest files, in feed order,
// so a desk read from both RSS and Telegram fills its places from the RSS first.
const maxOf = Object.fromEntries(feeds.filter(f => f.max).map(f => [f.code, f.max]));
// Editor-chosen files are never dropped, but they count towards the limit, so a source can't exceed it through the leads.
const kept = {};
geoItems.forEach(it => { if (maxOf[it.code] && pinned.has(key(it.link))) kept[it.code] = (kept[it.code] || 0) + 1; });
const capped = geoItems.slice().sort((a, b) => a.feedPos - b.feedPos)
  .filter(it => !maxOf[it.code] || pinned.has(key(it.link)) || (kept[it.code] = (kept[it.code] || 0) + 1) <= maxOf[it.code]);
const keep = new Set(capped);
const dropped = geoItems.length - keep.size;
if (dropped) console.log(`[cap] ${dropped} files over a source's limit set aside (${Object.entries(maxOf).map(([c, m]) => c + " " + m).join(", ")})`);
items.length = 0; items.push(...geoItems.filter(it => keep.has(it)));

if (!items.length) {
  console.error("[build] no items at all — keeping the previous page.");
  process.exit(1);
}

// The map (added 27 Dec 2026). editor.radar[].places and editor.marginalia[].places = one place each, for the full-screen map.
// editor.leads[].places = up to two { "name", "lat", "lon" } named in that lead's reports.
// Each gets "at": its position (0 to 1, from the top left) on the page's Peirce quincuncial map, north pole at the centre.
// The projection follows d3-geo-projection's geoPeirceQuincuncial (ISC licence, Mike Bostock and others).
function peirce(lon, lat) {
  const { PI, abs, sin, cos, tan, atan, atan2, asin, sqrt, exp, log, sinh, sign, pow } = Math, H = PI / 2, Q = Math.SQRT1_2;
  const F = (phi, m) => { let a = 1, b = sqrt(1 - m), c = sqrt(m), i = 0;
    for (; abs(c) > 1e-6; i++) { if (phi % PI) { let d = atan(b * tan(phi) / a); if (d < 0) d += PI; phi += d + ~~(phi / PI) * PI; } else phi += phi;
      c = (a + b) / 2; b = sqrt(a * b); c = ((a = c) - b) / 2; }
    return phi / (pow(2, i) * a); };
  const Fi = (phi, psi, m) => { const r = abs(phi), sh = sinh(abs(psi)); if (!r) return [0, F(atan(sh), 1 - m) * sign(psi)];
    const cs = 1 / sin(r), ct = 1 / (tan(r) * tan(r)), b = -(ct + m * sh * sh * cs * cs - 1 + m), c = (m - 1) * ct, cl = (-b + sqrt(b * b - 4 * c)) / 2;
    return [F(atan(1 / sqrt(cl)), m) * sign(phi), F(atan(sqrt(Math.max(0, (cl / ct - 1) / m))), 1 - m) * sign(psi)]; };
  const k_ = (Math.SQRT2 - 1) / (Math.SQRT2 + 1), m = 1 - k_ * k_, K = F(H, m);
  const guyou = (l, p) => { const e = exp(-log(tan(PI / 4 + abs(p) / 2))) / sqrt(k_), x = e * cos(-l), y = e * sin(-l), t = 1 - x * x - y * y;
    const f = Fi(0.5 * ((x >= 0 ? H : -H) - atan2(t, 2 * x)), -0.25 * log(t * t + 4 * x * x) + 0.5 * log((y + 1) * (y + 1) + x * x), m);
    return [-f[1], (p >= 0 ? 1 : -1) * (0.5 * K - f[0])]; };
  // Turn the globe so the north pole faces the reader (d3 rotate [-90, -90, 45]).
  const rad = PI / 180; let l = lon * rad - H; if (l < -PI) l += 2 * PI; const p = lat * rad;
  const x = cos(l) * cos(p), y = sin(l) * cos(p), z = sin(p), cg = cos(PI / 4), sg = sin(PI / 4), k = z * 0 + x * -1;
  const L = atan2(y * cg - k * sg, x * 0 - z * -1), P = asin(Math.max(-1, Math.min(1, k * cg + y * sg)));
  const near = abs(L) < H, g = guyou(near ? L : L > 0 ? L - PI : L + PI, P), dx = guyou(H, 0)[0] - guyou(-H, 0)[0];
  let X = (g[0] - g[1]) * Q, Y = (g[0] + g[1]) * Q;
  if (!near) { const d = dx * Q, s = (X > 0) !== (Y > 0) ? -1 : 1; [X, Y] = [s * X - sign(Y) * d, s * Y - sign(X) * d]; }
  const side = 2 * dx * Q;
  return [X / side + 0.5, 0.5 - Y / side].map(v => +v.toFixed(4));
}
const mapPlaces = list => (Array.isArray(list) ? list : []).flatMap(p => {
  const name = String(p?.name || "").trim(), lat = p?.lat, lon = p?.lon;
  if (!name || typeof lat !== "number" || typeof lon !== "number" || Math.abs(lat) > 90 || Math.abs(lon) > 180) { console.warn(`[map] ignored a place that needs a name, lat and lon: ${JSON.stringify(p)}`); return []; }
  return [{ name, lat, lon, at: peirce(lon, lat) }];
}).slice(0, 2);
const mapLog = (num, f) => console.log(`[map] ${num} ${f.places?.length ? f.places.map(p => `${p.name} (${p.lat}, ${p.lon})`).join(" + ") : "NO PLACE: add \"places\" in editor.json if its reports name one (RUN.md, section 4)"} · ${(f.lead || f).title.slice(0, 60)}`);

let { leads, ledger, radar } = rank(items, { now });

if (editor) {
  const byLink = new Map(ledger.map(it => [it.link.split("?")[0], it]));
  const picked = (editor.leads || []).map(e => {
    const found = (e.links || []).map(l => byLink.get(l.split("?")[0])).filter(Boolean);
    if (!found.length) { console.warn(`[editor] no match for ${e.links?.[0]}`); return null; }
    return {
      lead: found[0],
      coverage: found.map(o => ({ code: o.code, outlet: o.outlet, region: o.region, title: o.title, link: o.link })),
      regions: [...new Set(found.map(o => o.region))],
      why: e.why || null, framing: e.framing || null, urgent: !!e.urgent, voiceLinks: e.voices || [],
      fileHint: e.file || null, changed: e.changed || null, places: mapPlaces(e.places),
    };
  }).filter(Boolean);
  if (picked.length) leads = picked;
  leads.forEach((c, i) => mapLog(`L-0${i + 1}`, c));
  const placed = leads.filter(c => c.places?.length).length;
  console.log(placed >= 3 ? `[map] ${placed} of ${leads.length} leads on the map` : `[map] only ${placed} leads placed: the page shows no map card with fewer than three`);
}
// editor.radar: optional list of { "link": "...", "note": "..." } to hand-pick Under the radar.
if (editor?.radar?.length) {
  const byLink = new Map(ledger.map(it => [it.link.split("?")[0], it]));
  const picked = editor.radar.map(r => { const it = byLink.get(r.link.split("?")[0]); return it ? { ...it, note: r.note || null, places: mapPlaces(r.places).slice(0, 1) } : null; }).filter(Boolean);
  if (picked.length) radar = picked;
  radar.forEach((f, i) => mapLog(`R-0${i + 1}`, f));
}
// Marginalia: small stories that say more than they should (editor.marginalia: [{ "link", "note" }]).
let marginalia = [];
if (editor?.marginalia?.length) {
  const pool = new Map([...misc, ...ledger].map(it => [key(it.link), it]));
  marginalia = editor.marginalia.map(m => { const it = pool.get(key(m.link)); return it ? (({ tokens, score, ...r }) => ({ ...r, note: m.note || null, places: mapPlaces(m.places).slice(0, 1) }))(it) : null; }).filter(Boolean);
  marginalia.forEach((f, i) => mapLog(`¶ 0${i + 1}`, f));
}
// Voices: people, not outlets (lists/voices.json). Their posts come from <from>/voice-<CODE>.jsonl.
// A voice with "linkTo": "home" (titles read from a mirror feed) links each post to the person's own channel instead.
const { voices: voiceDesks = [] } = await readJSON("lists/voices.json").catch(() => ({ voices: [] }));
const voices = [];
let voiceFiles = 0;
const fetchedVoices = new Set();
for (const v of voiceDesks) {
  const raw = useFixtures ? await readFile(path.join(fixturesPath, `voice-${v.code}.jsonl`), "utf8").catch(() => "") : "";
  if (raw.trim()) { voiceFiles++; fetchedVoices.add(v.code); }
  const posts = raw.split("\n").map(l => l.trim()).filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean)
    .map(p => { const d = new Date(p.date || NaN); return { title: p.title, link: v.linkTo === "home" && v.home ? `${v.home}#${encodeURIComponent((p.title || "").slice(0, 60))}` : p.link, published: isNaN(d) ? stampSeen(p.link, new Date(now).toISOString()) : d.toISOString(), ...(p.orig ? { orig: p.orig, lang: p.lang || v.lang || null } : {}) }; }).slice(0, 10);
  voices.push({ code: v.code, name: v.name, platform: v.platform, home: v.home, label: v.label, theatres: v.theatres || [], region: v.region || null, country: v.country || null, cadence: v.cadence || "daily", posts });
}
// A voice not fetched in this run keeps its previous posts until it is next fetched: weekly essayists between Sunday
// fetches, and every voice on evening runs (which fetch none). The voices count stays the same.
if (prev && Array.isArray(prev.voices)) {
  const old = new Map(prev.voices.map(v => [v.code, v.posts || []]));
  let n = 0, who = 0;
  voices.forEach(v => {
    if (fetchedVoices.has(v.code)) return;
    v.posts = (old.get(v.code) || []).slice(0, 10);
    if (v.posts.length) { n += v.posts.length; who++; }
  });
  if (n) console.log(`[voices] ${who} voices not fetched this run: carried ${n} posts from the previous edition`);
}
console.log(`[voices] ${voices.filter(v => v.posts.length).length}/${voices.length} voices with posts`);
// Stage 3: voices who actually commented on a lead (editor.leads[].voices = [post links]).
const vkey = u => (u || "").split("?")[0];
const postIndex = new Map();
voices.forEach(v => v.posts.forEach(p => postIndex.set(vkey(p.link), { v, p })));
leads.forEach(c => {
  const found = (c.voiceLinks || []).map(l => postIndex.get(vkey(l))).filter(Boolean);
  const byVoice = new Map();
  found.forEach(({ v, p }) => { if (!byVoice.has(v.code)) byVoice.set(v.code, { code: v.code, name: v.name, platform: v.platform, home: v.home, label: v.label, theatres: v.theatres, posts: [] }); byVoice.get(v.code).posts.push(p); });
  c.voices = [...byVoice.values()];
  delete c.voiceLinks;
});
// Watch list (lists/watch.json): topics the editor follows across editions. Log matching files to help the editor.
const { topics: watch = [] } = await readJSON("lists/watch.json").catch(() => ({ topics: [] }));
// A term matches as a whole word or phrase, with plural and past-tense endings (hack, hacks, hacked, hackers).
const termRe = terms => new RegExp("(?<![\\p{L}\\p{N}])(" + terms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[\s-]+/g, "[\\s-]+")).join("|") + ")(?:s|es|ed|d|er|ers|ing)?(?![\\p{L}\\p{N}])", "iu");
const matchRule = (r, text) => {
  const strong = r.strong?.length ? termRe(r.strong).exec(text) : null;
  const weak = r.weak?.length ? termRe(r.weak).exec(text) : null;
  const cyber = r.cyberWords?.length ? termRe(r.cyberWords).test(text) : false;
  const action = strong ? { word: strong[1], strong: true } : (weak && cyber ? { word: weak[1], strong: false } : null);
  if (!action) return null;
  for (const [cls, terms] of Object.entries(r.targets || {})) {
    if (!terms.length || ((r.strongOnly || []).includes(cls) && !action.strong)) continue;
    const m = termRe(terms).exec(text);
    if (m) return `${cls}: ${m[1]} + ${action.word}`;
  }
  return null;
};
for (const t of watch) {
  const re = t.keywords?.length ? termRe(t.keywords) : null;
  const hits = [];
  for (const it of ledger) {
    const text = it.title + " " + (it.summary || "");
    const why = t.rule ? matchRule(t.rule, text) : (re && re.test(text) ? "keyword" : null);
    if (why) hits.push({ ...it, why });
  }
  console.log(`[watch] ${t.name}: ${hits.length} files from ${new Set(hits.map(h => h.code)).size} sources${t.rule ? " (target + action rule)" : ""}`);
  hits.forEach(h => console.log(`[watch]   ${h.code} ${h.title} — ${h.link} [${h.why}]`));
}
const briefing = editor ? { overview: editor.overview || null, leads: [], model: "editor" } : await brief(leads);
if (briefing) {
  briefing.leads.forEach(b => { const c = leads[b.n - 1]; if (c) { c.why = b.why || null; c.framing = b.framing || null; } });
}

// Open files: carry the registry's memory forward from the previous edition (<from>/prev.json = the live data.json).
if (!prev) console.warn("[open files] ⚠ no previous edition at <from>/prev.json: open files start afresh. Save the live data.json there before building.");
const { history, log: fileLog } = carryHistory(prev, leads, now);
fileLog.forEach(l => console.log("[open files] " + l));
leads.forEach(c => { delete c.fileHint; delete c.changed; });
// Dossiers: standing files on ongoing wars, from lists/dossiers.json.
const { dossiers: allDossiers = [] } = await readJSON("lists/dossiers.json").catch(() => ({ dossiers: [] }));
// A dossier on standby (Cuba) opens only when editor.json says "open": ["cuba"], and stays open, remembered in history.opened, until "close".
const opened = { ...(prev?.history?.opened || {}) };
(editor?.open || []).forEach(id => { if (!allDossiers.some(d => d.id === id && d.standby)) console.warn(`[dossiers] "open": no standby dossier called ${id}`); else opened[id] = opened[id] || londonDay(now); });
(editor?.close || []).forEach(id => { delete opened[id]; });
const dossierDefs = allDossiers.filter(d => !d.standby || opened[d.id]);
allDossiers.filter(d => d.standby).forEach(d => console.log(`[dossiers] ${d.id}: ${opened[d.id] ? `OPEN since ${opened[d.id]}` : "on standby (opens only on actual conflict: RUN.md, section 4)"}`));
const { dossiers, log: dosLog } = carryDossiers(prev, dossierDefs, { ledger, voices, leads, briefs: editor?.dossiers || {} }, now);
dosLog.forEach(l => console.log("[dossiers] " + l));
history.dossiers = dossiers;
history.opened = opened;
carryVoices(history, voices, now);
// Sundays: the week in one place, with Claude's editorial (editor.json "sunday": {"title", "editorial"}). BUREAU_SUNDAY=1 forces it for testing.
// An evening rebuild of a Sunday edition keeps the morning's editorial unless editor.json gives a new one.
const sameDay = prev && prev.builtAt && londonDay(prev.builtAt) === londonDay(now);
const sundayText = editor?.sunday || (sameDay && prev.sunday && prev.sunday.editorial ? { title: prev.sunday.title, editorial: prev.sunday.editorial } : {});
const sunday = sundayEdition(history, voiceDesks, now, sundayText, !!process.env.BUREAU_SUNDAY);
// The week's essays: weekly voices' posts from the past seven days, for the Sunday edition.
if (sunday) {
  sunday.essays = voices.filter(v => v.cadence === "weekly" && v.platform !== "Telegram").flatMap(v => v.posts
    .filter(p => now - new Date(p.published) < 7 * 864e5)
    .map(p => ({ code: v.code, name: v.name, region: v.region, platform: v.platform, title: p.title, link: p.link, published: p.published, ...(p.orig ? { orig: p.orig, lang: p.lang } : {}) })))
    .sort((a, b) => (a.region || "").localeCompare(b.region || "") || new Date(b.published) - new Date(a.published));
  console.log(`[sunday] the week's essays: ${sunday.essays.length} from ${new Set(sunday.essays.map(e => e.code)).size} essayists`);
}
// The Palimpsest archive: every Sunday editorial is kept in history.palimpsest, so it survives the weekday editions.
history.palimpsest = Array.isArray(prev?.history?.palimpsest) ? prev.history.palimpsest.slice() : [];
if (sunday && sunday.editorial) {
  const day = londonDay(now), entry = { day, title: sunday.title || "", editorial: sunday.editorial };
  const i = history.palimpsest.findIndex(e => e.day === day);
  if (i >= 0) history.palimpsest[i] = entry; else history.palimpsest.push(entry);
  console.log(`[palimpsest] archived the editorial for ${day} (${history.palimpsest.length} in the archive)`);
}

if (sunday) {
  console.log(`[sunday] the week to ${sunday.weekTo}: ${sunday.editions} editions${sunday.editorial ? "" : " · no editorial yet (editor.json \"sunday\")"}`);
  sunday.threads.forEach(t => console.log(`[sunday]   thread ${t.id} · led ${t.daysLed} of ${sunday.editions} days · ${t.codes.join(",")} · "${t.first}" → "${t.latest}"`));
  sunday.dossiers.forEach(d => console.log(`[sunday]   dossier ${d.id}: ${d.files} files this week`));
  sunday.voices.forEach(v => console.log(`[sunday]   voice ${v.code}: ${v.posts} posts`));
}

// Blind spots: compare the regional desks with the Western comparison feeds.
const blind = { ...blindSpots({ ledger, misc, leads, baseline }), base: baseStatus.map(s => ({ code: s.code, name: s.name, ok: s.ok, count: s.count || 0 })) };
console.log(`[blind spots] compared with ${blind.base.filter(b => b.ok).map(b => b.code).join(", ") || "nothing (no comparison feed reported)"}: ${blind.here.length} led here not there, ${blind.there.length} led there not here`);

const data = {
  builtAt: new Date(now).toISOString(),
  // Each desk carries where it sits, so the Source index can file it by region and country.
  desks: status.map(s => { const f = feeds.find(x => x.code === s.code) || {};
    return { ...s, region: f.region || null, origin: f.origin || null, country: f.country || null, label: f.label || null, shelf: f.shelf || null }; }),
  overview: briefing?.overview || null,
  model: briefing?.model || null,
  edited: !!editor,
  leads,
  radar,
  marginalia,
  voices,
  ledger: ledger.slice(0, 160),
  collections,
  history,
  blind,
  sunday,
  // First-seen times for undated items and posts (kept for a week), so the next edition doesn't treat them as new.
  seen: Object.fromEntries(Object.entries(seen).filter(([, t]) => now - new Date(t) < SEEN_DAYS * 864e5)),
};

const template = await readFile(path.join(root, "template/index.html"), "utf8");
const safe = JSON.stringify(data).replace(/</g, "\\u003c").replace(/[\u2028\u2029]/g, " ");
// --split: leave the page empty and let it load data.json (used when only the data is republished)
const split = process.argv.includes("--split");
const html = split ? template : template.replace("/*__DATA__*/null", safe);

await mkdir(path.join(root, "dist"), { recursive: true });
await writeFile(path.join(root, "dist/index.html"), html);
await writeFile(path.join(root, "dist/data.json"), split ? JSON.stringify(data) : JSON.stringify(data, null, 1));
console.log(`[build] wrote dist/index.html — ${leads.length} leads, ${data.ledger.length} files${briefing ? ", with briefing" : ""}`);
