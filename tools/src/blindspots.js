// Blind spots: what the regional desks lead on that the Western press isn't carrying, and the reverse.
// The comparison feeds (feeds.json "baseline": true) never appear anywhere else on the page.
// Two files are "the same story" by the rules threads use: two distinctive words in common, one of them a name.
// Matching reads headlines and descriptions on both sides, so a story is only called missing when it plainly is.
import { words, GENERIC, capWords } from "./rank.js";

const keyset = t => ({ k: new Set(words(t).filter(w => !GENERIC.has(w))), n: new Set(capWords(t)) });
const same = (a, b) => { const sh = [...a.k].filter(w => b.k.has(w)); return sh.length >= 2 && sh.some(w => a.n.has(w) || b.n.has(w)); };
const text = f => f.title + " " + (f.summary || "");

export function blindSpots({ ledger, misc = [], leads = [], baseline = [] }) {
  const base = baseline.map(b => ({ ...b, ks: keyset(text(b)) }));
  // Led here: stories carried by two or more regional outlets, plus the leads (Tech Drawer aside).
  const groups = new Map();
  ledger.filter(f => f.shelf !== "tech").forEach(f => { if (!groups.has(f.cluster)) groups.set(f.cluster, []); groups.get(f.cluster).push(f); });
  const stories = [...groups.values()].filter(g => new Set(g.map(f => f.code)).size >= 2);
  leads.filter(c => c.lead.shelf !== "tech").forEach(c => {
    if (!stories.some(g => g.some(f => c.coverage.some(x => x.link === f.link))))
      stories.push(c.coverage.map(x => ledger.find(f => f.link === x.link) || x));
  });
  const here = stories.map(g => {
    const ks = g.map(f => keyset(text(f)));
    return base.some(b => ks.some(k => same(k, b.ks))) ? null : { title: g[0].title, link: g[0].link, codes: [...new Set(g.map(f => f.code))] };
  }).filter(Boolean).sort((a, b) => b.codes.length - a.codes.length).slice(0, 6);
  // Led there: the comparison feeds' geopolitical files that no regional desk carried at all.
  const regional = [...ledger, ...misc].map(f => keyset(text(f)));
  const there = base.filter(b => b.cls === "geo" && !regional.some(k => same(k, b.ks)))
    .map(b => ({ title: b.title, link: b.link, code: b.code, outlet: b.outlet })).slice(0, 6);
  return { here, there, compared: base.length };
}
