// Works out what the desks are LEADING with, not just what's newest.
//
// 1. Each item gets a score: higher if it's near the top of its feed, and if it's recent.
// 2. Items about the same story are grouped into clusters by shared key words.
// 3. A cluster scores more when several outlets, in different regions, are covering it.

const STOP = new Set(`a an the and or but of to in on at for from by with as is are was were be been being it its this that these those
after before over under into about against amid among between during without within than then there their they them he she his her
says said say new will would could should can may might not no yes up down out more most less least very also just how why what when
who whom which where while amid via per vs year years day days week weeks month months today yesterday tomorrow first last two three
one four five six seven eight nine ten amid set get gets got make makes made take takes took call calls called urges urged warns warned
amid report reports reported news live update updates latest video watch photos
does do did doing has have had having its our your onto off across including include includes near around again still now even back time times part way confirm confirms confirmed
thousand thousands hundred hundreds dozen dozens million billion percent since until being`.split(/\s+/));

const words = title =>
  title
    .replace(/[’']/g, "")
    .replace(/[^A-Za-z0-9\u00c0-\u024f\s-]/g, " ")
    .split(/[\s-]+/)
    .filter(Boolean)
    .map(w => (/^[A-Z]{2}$/.test(w) ? w.toLowerCase() + "_" : w.toLowerCase()))  // keep acronyms like UK, EU, AI
    .filter(w => (w.length >= 3 || w.endsWith("_")) && !STOP.has(w) && !/^\d+$/.test(w))
    .map(w => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));

const SOFT = /\/(opinion|lifestyle|sports?|video|entertainment|culture|travel|food|podcasts?)\//i;

// Stock news phrasing ("death toll rises", "killed in attack", "dozens injured") says nothing about WHICH story it is,
// so these words never count towards grouping two headlines together.
const GENERIC = new Set(`death toll rise rising kill killed killing dead die dies died injure injured injuring wounded attack strike airstrike
hit people civilian child children arrest arrested detained fire blast explosion clash protest protester crisis deal talk government
minister president official force security police court sentence sentenced charge charged rule ruling plan warn
condemn claim deny denies demand vow seek seeks back push face faces amid set`.split(/\s+/).filter(Boolean));

// Words written with a capital inside a headline (not as its first word) are places, people and groups.
// Two headlines must share at least one of these to be the same story.
const capWords = title => words(title.split(/\s+/).slice(1).filter(w => /^[^A-Za-zÀ-ɏ]*[A-Z]/.test(w)).join(" "));

const overlap = (a, b) => {
  const shared = [];
  for (const w of a) if (b.has(w)) shared.push(w);
  return { n: shared.length, shared, ratio: shared.length / Math.max(1, Math.min(a.size, b.size)) };
};

export function rank(items, { now = Date.now(), leads = 6 } = {}) {
  const scored = items.map(it => {
    const ageH = Math.max(0, (now - new Date(it.published)) / 36e5);
    const position = 1 / (1 + it.feedPos * 0.35);
    const recency = Math.exp(-ageH / 18);
    const section = SOFT.test(it.link) ? 0.4 : 1;   // opinion, lifestyle, sport and video count for less
    return { ...it, tokens: new Set(words(it.title)), score: position * recency * section };
  }).sort((a, b) => b.score - a.score);

  // Names seen with a capital anywhere mid-headline in this edition (so "Bahrain says…" still counts Bahrain as a name).
  const NAMES = new Set();
  scored.forEach(it => capWords(it.title).forEach(w => NAMES.add(w)));

  // Greedy clustering: join the first cluster that shares enough distinctive key words, at least one of them a name.
  const clusters = [];
  for (const it of scored) {
    const keys = new Set([...it.tokens].filter(w => !GENERIC.has(w)));
    let home = null;
    for (const c of clusters) {
      const { n, shared, ratio } = overlap(keys, c.keys);
      if ((n >= 3 || (n >= 2 && ratio >= 0.6)) && shared.some(w => NAMES.has(w))) { home = c; break; }
    }
    if (!home) { home = { id: clusters.length, items: [], keys: new Set() }; clusters.push(home); }
    home.items.push(it);
    it.cluster = home.id;   // lets the page show one story from several desks as a thread
    keys.forEach(w => home.keys.add(w));
  }

  for (const c of clusters) {
    const bestByOutlet = new Map();
    c.items.forEach(it => { if (!bestByOutlet.has(it.code) || bestByOutlet.get(it.code).score < it.score) bestByOutlet.set(it.code, it); });
    const outlets = [...bestByOutlet.values()];
    const regions = new Set(outlets.map(o => o.region));
    const base = outlets.reduce((s, o) => s + o.score, 0);
    const extra = c.items.length - outlets.length;   // one outlet filing several pieces = emphasis
    c.score = base * (1 + 0.6 * (outlets.length - 1)) * (1 + 0.3 * (regions.size - 1)) * (1 + 0.2 * Math.min(extra, 3));
    c.lead = c.items.slice().sort((a, b) => b.score - a.score)[0];
    c.coverage = outlets.sort((a, b) => b.score - a.score).map(o => ({ code: o.code, outlet: o.outlet, region: o.region, title: o.title, link: o.link }));
    c.regions = [...regions];
  }
  clusters.sort((a, b) => b.score - a.score);

  const strip = ({ tokens, score, ...rest }) => rest;
  // Under the radar: stories only ONE smaller desk is carrying, with unusual words in the headline.
  const df = new Map();
  scored.forEach(it => it.tokens.forEach(w => df.set(w, (df.get(w) || 0) + 1)));
  const N = scored.length || 1;
  const leadIds = new Set(clusters.slice(0, leads).flatMap(c => c.items.map(i => i.id)));
  const radarPool = clusters
    .filter(c => new Set(c.items.map(i => i.code)).size === 1)
    .map(c => c.lead)
    .filter(it => it.tier !== "major" && !SOFT.test(it.link) && !leadIds.has(it.id))
    .map(it => {
      const toks = [...it.tokens];
      const rarity = toks.length ? toks.reduce((s, w) => s + Math.log(N / (df.get(w) || 1)), 0) / toks.length / Math.log(N) : 0;
      const names = (it.title.match(/(?<!^)(?<![:.?!]\s)\b[A-Z][a-z\u00c0-\u024f]{2,}/g) || []).length;   // places, people, groups
      const ageH = Math.max(0, (now - new Date(it.published)) / 36e5);
      return { it, r: Math.exp(-ageH / 30) * (0.5 + rarity) * (1 + 0.15 * Math.min(names, 4)) };
    })
    .sort((a, b) => b.r - a.r);
  const radar = [], perDesk = new Map();
  for (const pass of [1, 2]) for (const { it } of radarPool) {
    if (radar.length >= 8) break;
    const n = perDesk.get(it.code) || 0;
    if (n >= pass || radar.includes(it)) continue;
    perDesk.set(it.code, n + 1); radar.push(it);
  }

  // Keep the front page varied: at most two leads from any one outlet.
  const perOutlet = new Map();
  const picked = clusters.filter(c => {
    const k = c.lead.code, n = perOutlet.get(k) || 0;
    if (n >= 2) return false;
    perOutlet.set(k, n + 1);
    return true;
  });

  return {
    leads: picked.slice(0, leads).map(c => ({
      score: +c.score.toFixed(3),
      lead: strip(c.lead),
      coverage: c.coverage,
      regions: c.regions,
    })),
    radar: radar.map(strip),
    ledger: scored.slice().sort((a, b) => new Date(b.published) - new Date(a.published)).map(strip),
  };
}

// Shared with history.js, so open files are matched by the same rules as threads.
export { words, GENERIC, capWords };
