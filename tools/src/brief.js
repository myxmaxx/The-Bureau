// Optional: asks Claude to write a short morning briefing from the leading clusters.
// Runs only when ANTHROPIC_API_KEY is set. If anything goes wrong, the page is built without it.
import Anthropic from "@anthropic-ai/sdk";

const MODEL = process.env.BUREAU_MODEL || "claude-sonnet-5-5";

const REGION = { me: "West Asia", sa: "South Asia", ea: "East Asia", af: "Africa", la: "Latin America", gl: "Global" };

export async function brief(leads) {
  if (!process.env.ANTHROPIC_API_KEY || !leads.length) return null;
  const client = new Anthropic();

  const material = leads.map((c, i) => ({
    n: i + 1,
    coverage: c.coverage.map(x => `${x.outlet} (${REGION[x.region] || x.region}): ${x.title}`),
    summary: c.lead.summary,
  }));

  const prompt = `You are the night editor of "The Bureau", a world news digest read from non-Western desks.
Below are today's leading story clusters, each with the headlines different outlets gave it.

Rules:
- Use ONLY the facts in the material. Do not add facts, numbers, names or context that are not there.
- British spelling. Plain, calm, precise. No hype.
- "why" says in one sentence why the story matters, from the perspective of the region(s) covering it.
- "framing" is only for clusters covered by 2+ outlets: one sentence on how their headlines differ in emphasis. Otherwise null.
- "overview" is 2–3 sentences tying the day together.

Return JSON only, no prose, in exactly this shape:
{"overview": "...", "leads": [{"n": 1, "why": "...", "framing": "..." | null}]}

Material:
${JSON.stringify(material, null, 1)}`;

  try {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 1500,
      messages: [{ role: "user", content: prompt }],
    });
    const text = res.content.filter(b => b.type === "text").map(b => b.text).join("");
    const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    if (!json || !Array.isArray(json.leads)) throw new Error("unexpected shape");
    return { overview: String(json.overview || ""), leads: json.leads, model: MODEL };
  } catch (err) {
    console.warn(`[brief] skipped: ${err.message}`);
    return null;
  }
}
