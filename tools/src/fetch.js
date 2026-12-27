// Reads every desk's RSS feed and turns it into plain, comparable items.
import Parser from "rss-parser";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const MAX_AGE_HOURS = 72;      // older items are ignored (some feeds go stale)
const PER_FEED = 25;           // how many items to keep from each feed
const TIMEOUT_MS = 15000;

const parser = new Parser({
  timeout: TIMEOUT_MS,
  headers: { "User-Agent": "TheBureau/1.0 (+personal news reader)" },
});

const stripHtml = (s = "") =>
  s.replace(/<[^>]*>/g, " ")
   .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
   .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
   .replace(/\s+/g, " ").trim();

const clip = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);

// Strip tracking parameters so the same article from two sources compares equal.
const cleanLink = (u = "") => {
  try {
    const url = new URL(u);
    [...url.searchParams.keys()].forEach(k => { if (/^utm_|^traffic_source$/i.test(k)) url.searchParams.delete(k); });
    return url.toString();
  } catch { return u; }
};

function normalise(feed, raw, now) {
  const items = [];
  (raw.items || []).slice(0, PER_FEED).forEach((it, pos) => {
    const title = stripHtml(it.title || "");
    if (!title) return;
    const published = new Date(it.isoDate || it.pubDate || now);
    const undated = !(it.isoDate || it.pubDate) || isNaN(published);   // e.g. Telegram posts: the build stamps a first-seen time
    const date = undated ? new Date(now) : published;
    const ageHours = (now - date) / 36e5;
    if (ageHours > MAX_AGE_HOURS) return;
    items.push({
      id: `${feed.code}-${pos}-${date.getTime()}`,
      code: feed.code,
      outlet: feed.name,
      region: feed.region,
      tier: feed.tier || "",
      shelf: feed.shelf || "",
      origin: feed.origin,
      title,
      summary: clip(stripHtml(it.contentSnippet || it.summary || it.content || ""), 260),
      link: cleanLink(it.link || ""),
      published: date.toISOString(),
      feedPos: pos,
      ...(undated ? { undated: true } : {}),
      // Desks read in their own language (feeds.json "lang"): the English is a literal translation; the original is kept.
      ...(it.orig ? { orig: stripHtml(it.orig), lang: feed.lang || null } : {}),
    });
  });
  return items;
}

export async function fetchAll(feeds, { fixturesDir = null, now = Date.now() } = {}) {
  const status = [];
  const results = await Promise.all(feeds.map(async feed => {
    try {
      let raw;
      if (fixturesDir) {
        const xml = await readFile(path.join(fixturesDir, `${feed.code}.xml`), "utf8").catch(() => null);
        if (xml) raw = await parser.parseString(xml);
        else {
          // <CODE>.jsonl: one item per line — {"title","link","date","desc"} — as copied out of a feed by hand or by Claude
          const lines = await readFile(path.join(fixturesDir, `${feed.code}.jsonl`), "utf8").catch(() => null);
          if (!lines) throw new Error("not fetched");
          raw = { items: lines.split("\n").map(l => l.trim()).filter(Boolean).map(l => JSON.parse(l))
            .map(o => ({ title: o.title, link: o.link, pubDate: o.date, contentSnippet: o.desc || "", orig: o.orig || null })) };
        }
      } else {
        raw = await parser.parseURL(feed.url);
      }
      const items = normalise(feed, raw, now);
      status.push({ code: feed.code, name: feed.name, ok: true, count: items.length });
      return items;
    } catch (err) {
      status.push({ code: feed.code, name: feed.name, ok: false, error: String(err.message || err).slice(0, 120) });
      return [];
    }
  }));
  status.sort((a, b) => feeds.findIndex(f => f.code === a.code) - feeds.findIndex(f => f.code === b.code));
  return { items: results.flat(), status };
}

export async function listFixtures(dir) {
  try { return (await readdir(dir)).filter(f => f.endsWith(".xml")); } catch { return []; }
}
