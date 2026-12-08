// Generates a VAPID (P-256) key pair for Web Push.
// Writes the private JWK to .secrets.json (gitignored) and prints only the public key.
// Usage: node gen-vapid.mjs [--force]
import { webcrypto as crypto } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("./.secrets.json", import.meta.url));
if (existsSync(out) && !process.argv.includes("--force")) {
  console.error(".secrets.json already exists; pass --force to replace it (this invalidates every push subscription).");
  process.exit(1);
}

const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
const raw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
const pub = Buffer.from(raw).toString("base64url");

writeFileSync(out, JSON.stringify({ VAPID_PRIVATE_JWK: JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }) }, null, 2) + "\n", { mode: 0o600 });
console.log("Wrote .secrets.json");
console.log("VAPID public key (put in cloudflare.config.ts as VAPID_PUBLIC_KEY):");
console.log(pub);
