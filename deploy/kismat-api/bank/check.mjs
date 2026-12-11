// Checks the written bank in bank/out: every id has 60 answers, one per combination, the right length and shape,
// no banned words, and no sentence used twice anywhere. Run: node bank/check.mjs [--quiet]
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, "out");
const ids = readFileSync(join(here, "intents.tsv"), "utf8").trim().split("\n").slice(1).map((l) => l.split("\t")[0]);
const BAN = /\b(universe|journey|energy|energies|vibrations?|manifest\w*|embrace|align\w*|cosmic|destiny awaits|trust the process|the stars|soul's|divine timing|tapestry|navigate|unlock|realm|may|might|perhaps|it seems)\b|[—–;]|\?/i;
const seen = new Map(); let bad = 0, done = 0, rows = 0; const missing = [];
export const bank = [];
for (const id of ids) {
  const f = join(out, id + ".tsv");
  if (!existsSync(f)) { missing.push(id); continue; }
  const errs = [], combos = new Set();
  const lines = readFileSync(f, "utf8").split("\n").filter((l) => l.trim());
  if (lines.length !== 60) errs.push("lines " + lines.length);
  lines.forEach((l, n) => {
    const c = l.split("\t");
    if (c.length !== 4 || !/^[ymn]$/.test(c[0]) || !/^[feaw]$/.test(c[1]) || !/^[1-5]$/.test(c[2])) return errs.push("L" + (n + 1) + " fields");
    const k = c[0] + c[1] + c[2], t = c[3].trim(), w = t.split(/\s+/).length;
    if (combos.has(k)) errs.push("L" + (n + 1) + " repeat " + k); combos.add(k);
    if (w < 36 || w > 66) errs.push("L" + (n + 1) + " words " + w);
    if (!/ Do this: \S/.test(t)) errs.push("L" + (n + 1) + " no Do this");
    const b = BAN.exec(t); if (b) errs.push("L" + (n + 1) + " banned '" + b[0] + "'");
    for (const s of t.split(/(?<=[.!])\s+/)) { const key = s.toLowerCase().replace(/[^a-z ]/g, "").trim(); if (key.split(" ").length < 4) continue;
      if (seen.has(key)) errs.push("L" + (n + 1) + " sentence also in " + seen.get(key)); else seen.set(key, id + ":" + (n + 1)); }
    bank.push([id, k, t]); rows++;
  });
  if (combos.size !== 60) errs.push("combos " + combos.size);
  if (errs.length) { bad++; console.log(id + ": " + errs.slice(0, 8).join("; ") + (errs.length > 8 ? " (+" + (errs.length - 8) + ")" : "")); } else done++;
}
console.log(done + " clean, " + bad + " with problems, " + missing.length + " not written, " + rows + " answers");
if (!process.argv.includes("--quiet") && missing.length && missing.length < 40) console.log("missing: " + missing.join(" "));
