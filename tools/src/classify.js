// Sorts every file into one of three drawers before ranking:
//   "geo"  — geopolitics: states, conflict, diplomacy, sanctions, trade and energy, elections and courts with political stakes
//   "misc" — everything else; the editor may lift a few of these into Marginalia (small stories that say a lot)
//   "drop" — lifestyle, sport, entertainment and promotional pieces (lists/filters.json)
// The editor (a person, or Claude in a scheduled run) can override any file in editor.json.

const GEO = new RegExp("\\b(" + [
  // states, leaders, institutions
  "president|prime minister|minister|ministry|government|parliament|senate|congress|cabinet|regime|junta|embassy|ambassador|diplomat\\w*|foreign polic\\w*",
  "un|united nations|security council|nato|asean|african union|au|brics|g7|g20|apec|eu|opec|imf|world bank|wto|icj|icc|iaea",
  // conflict and security
  "war|wars|warfare|military|army|navy|air force|troops|soldiers|militia\\w*|rebels?|insurgen\\w*|jihad\\w*|terror\\w*|ceasefire|truce|peace (?:deal|talks|process)",
  "strikes?|airstrikes?|drones?|missiles?|rockets?|shelling|bombing|attack\\w*|invasion|occupation|occupied|offensive|mobilis\\w*|escalat\\w*|intercept\\w*|blockade|siege",
  "coup|martial law|crackdown|sanctions?|embargo|nuclear|weapons?|arms|deterrence|espionage|spy|intelligence",
  // borders, migration, rights with state stakes
  "borders?|refugees?|deport\\w*|asylum|genocide|human rights|political prisoners?|dissident\\w*|activists?|protests?|opposition",
  // elections and courts with political stakes
  "elections?|electoral|vote|voters|referendum|polls?|primar(?:y|ies)|candidate\\w*|coalition|ruling party|impeach\\w*",
  // economy as statecraft
  "tariffs?|trade (?:deal|war|talks)|exports?|imports?|oil|gas|lng|pipeline|energy|shipping|vessels?|tankers?|strait|sea lanes?|ports?|supply chains?|chips?|semiconductors?|rare earths?|minerals?|mining|seabed|debt|central bank|currency|devaluation",
  // AI and tech as power
  "nvidia|tsmc|asml|huawei|smic|export controls?|chip curbs?|military ai|ai (?:rules|regulation|governance)|data centres?|cyber\\w*|surveillance|internet shutdown",
  // places that are almost always geopolitical
  "gaza|west bank|israel\\w*|palestin\\w*|hamas|hezbollah|houthis?|yemen|iran\\w*|tehran|irgc|hormuz|iraq\\w*|kurd\\w*|syria\\w*|lebanon|saudi|riyadh|qatar|uae|bahrain",
  "russia\\w*|kremlin|moscow|putin|ukrain\\w*|kyiv|belarus|georgia\\w*|armenia\\w*|azerbaijan\\w*|chechn\\w*|ingush\\w*",
  "taiwan|south china sea|beijing|xi|kim jong|pyongyang|myanmar|rohingya|sahel|sudan\\w*|darfur|somalia|ethiopia\\w*|tigray|congo|kashmir|afghan\\w*|taliban|venezuela\\w*|haiti|cuba"
].join("|") + ")\\b", "i");

// AI, chips and the companies that make them: geopolitics by other means.
export const TECH = /\b(nvidia|tsmc|asml|huawei|smic|samsung|sk hynix|intel|amd|arm|qualcomm|broadcom|micron|cambricon|t-head|openai|anthropic|claude|deepseek|qwen|alibaba|tencent|baidu|bytedance|doubao|hunyuan|kimi|moonshot|zhipu|mistral|deepmind|xai|chips?|chipmakers?|semiconductor\w*|foundr(?:y|ies)|wafers?|lithograph\w*|euv|gpus?|hbm|dram|nand|export (?:controls?|rules?|curbs?)|chip curbs?|data cent(?:re|er)s?|compute|ai models?|llms?|artificial intelligence|frontier (?:ai|labs?)|ipo)\b/i;

const PROMO_URL = /\/(sponsored|partner|partners|partner-content|brand-?studio|brandvoice|promoted|advertorial|paid-?post|press-?releases?|native)\//i;
const PROMO_TEXT = /\b(sponsored|in partnership with|advertorial|prnewswire|business wire|globe newswire)\b|\b(best|top \d+) .* (to buy|deals?)\b|\bwhere to buy\b|\b(unveils|launches) (new|its)\b|\bdiscount(s|ed)?\b|\bpromo code\b/i;

export function makeClassifier(filters) {
  const urlRe = (filters.url || []).map(p => new RegExp(p, "i"));
  const titleRe = (filters.title || []).map(p => new RegExp(p, "i"));
  return it => {
    const text = `${it.title} ${it.summary || ""}`;
    if (PROMO_URL.test(it.link) || /advertising partner/i.test(text)) return "drop";
    // The Tech shelf: keep its AI, chip and big-tech stories, set the gadgets aside.
    if (it.shelf === "tech") return TECH.test(text) ? "geo" : "misc";
    if (PROMO_TEXT.test(text)) return "drop";
    if (urlRe.some(r => r.test(it.link)) || titleRe.some(r => r.test(it.title))) return "drop";
    if (GEO.test(text) || GEO.test(it.link.replace(/[-_/]/g, " "))) return "geo";
    return "misc";
  };
}
