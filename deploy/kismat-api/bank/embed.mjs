// Embeds every question and phrasing in intents.tsv with Workers AI and writes ../src/intents.gen.json
// (ids, dims, and the vectors as int8, base64). Run: node bank/embed.mjs   (needs cf signed in)
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const rows = readFileSync(join(here, "intents.tsv"), "utf8").trim().split("\n").slice(1).map((l) => l.split("\t"));
const items = [];
for (const [id, , q, alts] of rows) for (const t of [q, ...alts.split(";").map((x) => x.trim()).filter(Boolean)]) items.push([id, t]);
const tmp = mkdtempSync(join(tmpdir(), "kb-"));
const ids = [], bytes = [];
let dims = 0;
for (let i = 0; i < items.length; i += 50) {
  const part = items.slice(i, i + 50), f = join(tmp, "b.json");
  writeFileSync(f, JSON.stringify({ text: part.map((x) => x[1]) }));
  const out = execFileSync("cf", ["ai", "run", "@cf/baai/bge-m3", "--body", "@" + f], { cwd: tmp, encoding: "utf8", maxBuffer: 64e6 });
  const d = JSON.parse(out), data = (d.result || d).data;
  if (!data || data.length !== part.length) throw new Error("embed failed at " + i + ": " + out.slice(0, 200));
  data.forEach((v, j) => { dims = v.length; const n = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1; ids.push(part[j][0]); for (const x of v) bytes.push(Math.max(-127, Math.min(127, Math.round((x / n) * 127 * 4)))); });
  process.stderr.write(".");
}
const buf = Buffer.from(Int8Array.from(bytes).buffer);
writeFileSync(join(here, "../src/intents.gen.json"), JSON.stringify({ dims, ids, b64: buf.toString("base64") }));
console.log("\n" + ids.length + " vectors, " + dims + " dims, " + Math.round(buf.length / 1024) + " KB");
