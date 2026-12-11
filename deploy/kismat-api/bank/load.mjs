// Loads bank/out/*.tsv into the remote D1 table `bank` (replaces rows with the same intent and key).
// Run: node bank/load.mjs   (needs cf signed in). Only files that pass check.mjs line rules are loaded.
import { execFileSync } from "node:child_process";
import { bank } from "./check.mjs";
const DB = "9780ca10-4f30-40e5-9951-d5b91880ac93", q = (s) => "'" + s.replace(/'/g, "''") + "'";
let n = 0;
for (let i = 0; i < bank.length; i += 120) {
  const sql = "INSERT OR REPLACE INTO bank (intent, k, t) VALUES " + bank.slice(i, i + 120).map((r) => "(" + r.map(q).join(",") + ")").join(",") + ";";
  execFileSync("cf", ["d1", "raw", DB, "--sql", sql], { encoding: "utf8", maxBuffer: 16e6 });
  n += Math.min(120, bank.length - i); process.stderr.write("\r" + n + "/" + bank.length);
}
console.log("\nloaded " + n);
