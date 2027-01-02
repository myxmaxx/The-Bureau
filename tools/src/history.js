// Open files: the registry's memory. Each edition's leads are matched to the files opened in earlier editions,
// so a story that keeps leading carries its day count, what changed, and its earlier headlines.
// The history travels inside data.json; each run reads the previous edition's data.json from <from>/prev.json.
import { createHash } from "node:crypto";
import { words, GENERIC, capWords } from "./rank.js";

const DAY = 864e5;
const KEEP_EDITIONS = 90, KEEP_FILE_DAYS = 60, MATCH_WITHIN_DAYS = 21;
export const londonDay = t => new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);

const keysOf = titles => {
  const keys = new Set(), names = new Set();
  titles.forEach(t => { words(t).forEach(w => { if (!GENERIC.has(w)) keys.add(w); }); capWords(t).forEach(w => names.add(w)); });
  return { keys, names };
};

// Undo the last edition's entries (a rebuild of the same day's edition: stages one to three, or a re-run).
function rollback(h) {
  const last = h.editions.pop();
  (last.files || []).forEach(id => {
    const f = h.files.find(x => x.id === id);
    if (!f) return;
    const gone = f.entries.pop();
    // Keep the replaced entry's words for matching, so a rebuild still finds the story it filed earlier that day.
    f.carry = { keys: gone.keys || [], names: gone.names || [] };
    if (!f.entries.length) f.ghost = true;
    else { f.last = f.entries[f.entries.length - 1].day; refreshKeys(f); }
  });
}
// A file is recognised by the words of its last three entries, so it can drift as the story moves on.
function refreshKeys(f) {
  const recent = f.entries.slice(-3);
  f.keys = [...new Set(recent.flatMap(e => e.keys || []))];
  f.names = [...new Set(recent.flatMap(e => e.names || []))];
}

function file(h, leads, t, log) {
  const day = londonDay(t), prevEd = h.editions[h.editions.length - 1];
  const ed = { day, at: new Date(t).toISOString(), files: [] }, used = new Set();
  leads.forEach((c, i) => {
    const { keys, names } = keysOf(c.coverage.map(x => x.title));
    let f = null, how = "new file";
    if (c.fileHint && c.fileHint !== "new") { f = h.files.find(x => x.id === c.fileHint) || null; if (f) how = "editor's choice"; }
    if (!f && c.fileHint !== "new") {
      // Words found in three or more open files (Iran, Trump, Russian…) say little about WHICH story it is:
      // a match needs two distinctive shared words, or one distinctive word among three shared.
      const df = new Map();
      h.files.forEach(x => new Set([...x.keys, ...(x.carry ? x.carry.keys : [])]).forEach(w => df.set(w, (df.get(w) || 0) + 1)));
      let best = 0;
      for (const x of h.files) {
        if (used.has(x.id) || between(x.last, day) > MATCH_WITHIN_DAYS) continue;
        const xk = new Set([...x.keys, ...(x.carry ? x.carry.keys : [])]), xn = new Set([...x.names, ...(x.carry ? x.carry.names : [])]);
        const shared = [...keys].filter(w => xk.has(w)), named = shared.filter(w => names.has(w) || xn.has(w));
        const distinct = shared.filter(w => (df.get(w) || 0) < 3);
        const ok = named.length && (distinct.length >= 2 || (distinct.length >= 1 && shared.length >= 3));
        const score = distinct.length + 0.5 * (shared.length - distinct.length);
        if (ok && score > best) { best = score; f = x; how = "matched on " + [...distinct, ...shared.filter(w => !distinct.includes(w))].slice(0, 4).join(", "); }
      }
    }
    const before = f ? f.entries[f.entries.length - 1] : null;
    const reopened = !!f && !!before && !!prevEd && !(prevEd.files || []).includes(f.id) && before.day !== day;
    if (!f) { h.next = (h.next || 0) + 1; f = { id: "F-" + String(h.next).padStart(3, "0"), opened: day, last: day, entries: [], keys: [], names: [] }; h.files.push(f); }
    f.entries.push({ day, title: c.lead.title, link: c.lead.link, codes: [...new Set(c.coverage.map(x => x.code))], changed: c.changed || null, keys: [...keys], names: [...names] });
    f.last = day; refreshKeys(f); used.add(f.id); ed.files.push(f.id);
    const dayNo = between(f.opened, day) + 1;
    c.file = {
      id: f.id, day: dayNo, opened: f.opened, reopened, changed: c.changed || null,
      previous: f.entries.slice(0, -1).slice(-4).reverse().map(e => ({ day: between(f.opened, e.day) + 1, date: e.day, title: e.title, link: e.link, codes: e.codes })),
    };
    log.push(`L-${String(i + 1).padStart(2, "0")} → ${f.id} · Day ${dayNo}${reopened ? " · reopened" : ""} (${how})${before && before.day !== day ? ` · last: "${before.title}"` : ""}`);
  });
  // A file opened earlier the same day and not filed again by this rebuild goes; the rest drop their carried words.
  h.files = h.files.filter(x => !(x.ghost && !used.has(x.id)));
  h.files.forEach(x => { delete x.carry; delete x.ghost; });
  h.editions.push(ed);
  h.editions = h.editions.slice(-KEEP_EDITIONS);
  h.files = h.files.filter(f => between(f.last, day) <= KEEP_FILE_DAYS);
}

export function carryHistory(prev, leads, now) {
  const log = [];
  let h = prev && prev.history ? JSON.parse(JSON.stringify(prev.history)) : { files: [], editions: [] };
  // A previous edition from before open files existed: file its leads as day one.
  if (prev && !prev.history && Array.isArray(prev.leads) && prev.leads.length && prev.builtAt) {
    const seed = prev.leads.map(c => ({ ...c, fileHint: null, changed: null }));
    file(h, seed, Date.parse(prev.builtAt), []);
    log.push(`seeded from the edition of ${londonDay(prev.builtAt)} (${seed.length} files)`);
  }
  const last = h.editions[h.editions.length - 1];
  if (last && last.day === londonDay(now)) { rollback(h); log.push(`rebuilding the ${last.day} edition: its earlier entries replaced`); }
  file(h, leads, now, log);
  return { history: h, log };
}

// Dossiers: standing files on ongoing wars (lists/dossiers.json), built from what the Bureau has filed.
// Every registry file and voice post whose headline matches a dossier is added. Changed 2 Jan 2027, when one day of the Iran war
// pushed out everything before it: only the newest day is kept in full. Each earlier day keeps its leads and a spread of sources,
// for 21 days. `tally` counts everything ever matched, `log` keeps each day's state of play, and `dropped` remembers files no
// longer listed, so they aren't filed twice.
const DOSSIER_DAYS = 21, DOSSIER_TODAY = 60, FILES_A_DAY = 6, VOICES_A_DAY = 2, LOG_DAYS = 60;
const matcher = d => new RegExp("(^|[^\\p{L}])(" + d.keywords.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "iu");
export const dossierOf = (defs, text) => { for (const d of defs) if (matcher(d).test(text)) return d.id; return null; };
const mark = link => createHash("sha1").update(link).digest("base64url").slice(0, 8);
// The n best of a day: leads from different sources, then other sources, then more leads, then the rest.
export function spread(list, n) {
  const out = [], codes = new Set();
  for (const ok of [e => e.lead && !codes.has(e.code), e => !codes.has(e.code), e => e.lead, () => true])
    for (const e of list) if (out.length < n && !out.includes(e) && ok(e)) { out.push(e); codes.add(e.code); }
  return out;
}
export function trimDossier(box, today) {
  const days = [...new Set(box.entries.map(e => e.day))].filter(d => between(d, today) < DOSSIER_DAYS).sort().reverse(), kept = [];
  days.forEach((day, k) => {
    const all = box.entries.filter(e => e.day === day).sort((a, b) => (b.lead ? 1 : 0) - (a.lead ? 1 : 0));
    const keep = k === 0 ? all.slice(0, DOSSIER_TODAY) : [...spread(all.filter(e => e.kind === "file"), FILES_A_DAY), ...spread(all.filter(e => e.kind === "voice"), VOICES_A_DAY)];
    kept.push(...keep);
    const gone = all.filter(e => !keep.includes(e)).map(e => mark(e.link));
    if (gone.length) box.dropped[day] = [...new Set([...(box.dropped[day] || []), ...gone])];
  });
  box.entries = kept;
  for (const day of Object.keys(box.dropped)) if (between(day, today) > 4) delete box.dropped[day];          // nothing older can come back: files are at most three days old
  for (const day of Object.keys(box.tally)) { if (between(day, today) >= LOG_DAYS) delete box.tally[day]; else if (between(day, today) >= DOSSIER_DAYS) delete box.tally[day].by; }
  box.log = box.log.filter(l => between(l.day, today) < LOG_DAYS).sort((a, b) => b.day.localeCompare(a.day));
  return box;
}
const count = (tally, e) => { const t = tally[e.day] = tally[e.day] || { files: 0, voices: 0, by: {} }; if (e.kind === "voice") t.voices++; else { t.files++; t.by = t.by || {}; t.by[e.code] = (t.by[e.code] || 0) + 1; } };

export function carryDossiers(prev, defs, { ledger, voices, leads, briefs = {} }, now) {
  const today = londonDay(now), log = [];
  const old = (prev && prev.history && prev.history.dossiers) || {};
  const out = {};
  const collect = (box, d, day, files, vs, leadLinks) => {
    const re = matcher(d), had = new Map(box.entries.map(e => [e.link, e])), gone = new Set(Object.values(box.dropped).flat()), fresh = [];
    const add = e => {
      const was = had.get(e.link);
      if (was) { if (was.day === day && e.lead) was.lead = true; return; }
      if (gone.has(mark(e.link))) return;
      had.set(e.link, e); fresh.push(e); count(box.tally, e);
    };
    files.filter(f => re.test(f.title + " " + (f.summary || ""))).forEach(f =>
      add({ day, kind: "file", title: f.title, link: f.link, code: f.code, lead: leadLinks.has(f.link) }));
    vs.forEach(v => (v.posts || []).filter(p => re.test(p.title + " " + (p.orig || ""))).forEach(p =>
      add({ day, kind: "voice", title: p.title, link: p.link, code: v.code, name: v.name, lang: p.lang || null })));
    box.entries = [...fresh, ...box.entries];                                                                // an evening edition adds to the morning's files, newest first
  };
  for (const d of defs) {
    const was = structuredClone(old[d.id] || {});
    const box = { id: d.id, name: d.name, entries: was.entries || [], tally: was.tally || {}, log: was.log || [], dropped: was.dropped || {}, brief: was.brief || null, briefDay: was.briefDay || null };
    if (!was.tally) box.entries.forEach(e => count(box.tally, e));                                           // a dossier from before 2 Jan 2027
    if (!was.log && box.brief) box.log.push({ day: box.briefDay, text: box.brief });
    // The first run after dossiers existed: file the previous edition too, so they open with two days.
    if (!old[d.id] && prev && Array.isArray(prev.ledger) && prev.builtAt) {
      const pday = londonDay(prev.builtAt);
      if (pday !== today) collect(box, d, pday, prev.ledger, prev.voices || [], new Set((prev.leads || []).flatMap(c => c.coverage.map(x => x.link))));
    }
    const before = (box.tally[today]?.files || 0) + (box.tally[today]?.voices || 0);
    collect(box, d, today, ledger, voices, new Set(leads.flatMap(c => c.coverage.map(x => x.link))));
    if (briefs[d.id]) { box.brief = briefs[d.id]; box.briefDay = today; box.log = [{ day: today, text: box.brief }, ...box.log.filter(l => l.day !== today)]; }
    trimDossier(box, today);
    const fresh = (box.tally[today]?.files || 0) + (box.tally[today]?.voices || 0) - before;
    out[d.id] = box;
    log.push(`${d.id}: ${fresh} new today, ${box.entries.length} on file${box.brief ? ` · state of play from ${box.briefDay}` : " · no state of play yet"}`);
  }
  // Each lead points to the dossier it belongs to, if any.
  leads.forEach(c => { c.dossier = dossierOf(defs, c.coverage.map(x => x.title).join(" ")); });
  return { dossiers: out, log };
}

// Voices across the week: each edition records which posts each voice had, so Sunday can say who said the most.
export function carryVoices(h, voices, now) {
  const today = londonDay(now), vw = h.voiceWeek || {};
  for (const v of voices) {
    const list = (vw[v.code] || []).filter(e => e.day !== today && between(e.day, today) < 7);
    const seen = new Set(list.map(e => e.link));
    (v.posts || []).filter(p => !p.published || between(londonDay(p.published), today) < 7).forEach(p => { if (!seen.has(p.link)) { seen.add(p.link); list.push({ day: today, link: p.link, title: p.title }); } });
    vw[v.code] = list;
  }
  h.voiceWeek = vw;
}

// The Sunday edition: the week's threads, dossiers and voices, from the history. Claude's editorial comes from editor.json.
export function sundayEdition(h, voices, now, ed = {}, force = false) {
  const today = londonDay(now);
  const weekday = new Date(now).toLocaleDateString("en-GB", { weekday: "long", timeZone: "Europe/London" });
  if (weekday !== "Sunday" && !force) return null;
  const inWeek = d => between(d, today) < 7;
  const threads = (h.files || []).map(f => {
    const wk = f.entries.filter(e => inWeek(e.day));
    if (!wk.length) return null;
    return { id: f.id, daysLed: wk.length, day: between(f.opened, today) + 1, opened: f.opened, first: wk[0].title, latest: wk[wk.length - 1].title, link: wk[wk.length - 1].link, codes: [...new Set(wk.flatMap(e => e.codes))] };
  }).filter(Boolean).sort((a, b) => b.daysLed - a.daysLed || b.codes.length - a.codes.length).slice(0, 8);
  const dossiers = Object.values(h.dossiers || {}).map(d => ({ id: d.id, name: d.name, files: d.tally ? Object.entries(d.tally).reduce((n, [day, t]) => n + (inWeek(day) ? t.files : 0), 0) : d.entries.filter(e => e.kind === "file" && inWeek(e.day)).length, brief: d.brief || null }))
    .filter(d => d.files).sort((a, b) => b.files - a.files);
  const meta = Object.fromEntries(voices.map(v => [v.code, v]));
  const voicesOut = Object.entries(h.voiceWeek || {}).map(([code, list]) => ({ code, name: meta[code]?.name || code, label: meta[code]?.label || "", posts: list.length, latest: list[list.length - 1] || null }))
    .filter(v => v.posts && meta[v.code]).sort((a, b) => b.posts - a.posts).slice(0, 5);
  const days = [...new Set((h.editions || []).filter(e => inWeek(e.day)).map(e => e.day))];
  return { weekTo: today, editions: days.length, title: ed.title || null, editorial: ed.editorial || null, threads, dossiers, voices: voicesOut };
}
