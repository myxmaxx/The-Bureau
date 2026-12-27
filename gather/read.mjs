// Turns a feed (RSS, Atom, a Telegram preview page or Substack Notes) into plain items: { title, link, date, desc }.
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…",
  laquo: "«", raquo: "»", iexcl: "¡", iquest: "¿", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü", ccedil: "ç", egrave: "è", agrave: "à", ecirc: "ê", ocirc: "ô",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ" };
const point = (n, whole) => { try { return String.fromCodePoint(n); } catch { return whole; } };
export const unescape = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === "#" ? point(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1), m) : NAMED[e] ?? m);
const noTags = s => s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/p>/gi, " ").replace(/<[^>]*>/g, "");
const tidy = s => s.replace(/[\u200b\u200e\u200f\ufeff]/g, "").replace(/\s+/g, " ").trim();
// The text of an XML element: CDATA is taken as it is, anything else is unescaped first; then tags go, then what is left is unescaped.
const plain = raw => {
  const cdata = /<!\[CDATA\[([\s\S]*?)\]\]>/.test(raw);
  const s = cdata ? raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1") : unescape(raw);
  return tidy(unescape(noTags(s)));
};
export const cut = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";

const tag = (xml, ...names) => {
  for (const n of names) { const m = new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, "i").exec(xml); if (m && m[1].trim()) return m[1]; }
  return "";
};
const linkOf = x => {
  const atom = [...x.matchAll(/<link\b([^>]*)\/?>/gi)].map(m => m[1]).filter(a => /href=/i.test(a));
  const best = atom.find(a => /rel=["']alternate/i.test(a)) || atom.find(a => !/rel=/i.test(a)) || null;
  const text = plain(tag(x, "link"));
  if (/^https?:/.test(text)) return text;
  if (best) return unescape(/href=["']([^"']+)/i.exec(best)[1]);
  const id = plain(tag(x, "guid", "id"));
  return /^https?:/.test(id) ? id : "";
};
export function readFeed(xml, { max = 8, only = null } = {}) {
  let blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  if (!blocks.length) throw new Error(`no items: got ${/<(rss|feed|rdf:RDF|html|\?xml)\b/i.exec(xml)?.[1] || "something else"}, ${xml.length} characters`);
  if (only) blocks = blocks.filter(b => plain(tag(b, "dc:creator", "author", "name")).includes(only));
  return blocks.slice(0, max).map(b => {
    const desc = plain(tag(b, "description", "summary", "content:encoded", "content"));
    return { title: plain(tag(b, "title")) || cut(desc, 140), link: linkOf(b), date: plain(tag(b, "pubDate", "published", "dc:date", "updated")), desc: cut(desc, 120) };
  }).filter(i => i.title && i.link);
}

// t.me/s/<channel>: newest first. A post with no words of its own takes the title of the link it shares, or is left out.
export function readTelegram(html, { max = 8 } = {}) {
  const posts = html.split(/<div class="tgme_widget_message_wrap/).slice(1);
  if (!posts.length) throw new Error("no posts in the preview");
  return posts.reverse().map(p => {
    const id = /data-post="([^"]+)"/.exec(p)?.[1];
    const part = re => tidy(unescape(noTags(re.exec(p)?.[1] || "")));
    const said = part(/<div class="[^"]*js-message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    const text = said.replace(/https?:\/\/\S+/g, "").trim() ? said : part(/class="link_preview_title"[^>]*>([\s\S]*?)<\/div>/);
    const date = [...p.matchAll(/<time[^>]*datetime="([^"]+)"/g)].at(-1)?.[1] || "";
    return { title: cut(text, 140), link: id ? `https://t.me/${id}` : "", date };
  }).filter(i => i.link && i.title.replace(/^[-\s]*YouTube$/, "")).slice(0, max);      // "- YouTube" is a live video with no title yet
}

export function readNotes(text, handle, { max = 5 } = {}) {
  return (JSON.parse(text).items || []).map(i => i.comment).filter(c => c && c.body && c.id && (!c.handle || c.handle === handle))
    .slice(0, max).map(c => ({ title: cut(tidy(c.body), 140), link: `https://substack.com/@${handle}/note/c-${c.id}`, date: c.date || "" }));
}
