// Step 1 of a run. Makes this run's keys and prints the text of gather/request.json to push; pushing it starts the gathering.
//   node app/gather/ask.mjs --voices=MARANDI,SAREE,BUTUSOV,STANOVAYA     or --voices=all on Sundays
import { writeFile } from "node:fs/promises";
import { newKeys } from "./lock.mjs";

const arg = process.argv.find(a => a.startsWith("--voices="))?.slice(9) || "";
const voices = arg === "all" ? "all" : arg.split(",").filter(Boolean);
const { key, mine } = newKeys(), asked = new Date().toISOString();
await writeFile("gather-run.json", JSON.stringify({ asked, mine, voices }), { mode: 0o600 });
console.log(JSON.stringify({ asked, key, voices }, null, 2));
