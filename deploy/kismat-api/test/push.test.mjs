// Local checks for the push logic: VAPID JWT signing (verified with the public key) and the due-time rule.
// Run: node test/push.test.mjs   (Node 22.18+ strips TypeScript types natively)
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { b64url, b64urlDecode, importVapidKey, isDue, localTime, vapidJwt } from "../src/push.ts";

const subtle = globalThis.crypto.subtle;

async function verifyJwt(jwt, publicKeyB64url) {
  const pub = await subtle.importKey("raw", b64urlDecode(publicKeyB64url), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const [h, c, s] = jwt.split(".");
  const sig = b64urlDecode(s);
  assert.equal(sig.length, 64, "ES256 signature is raw r||s (64 bytes)");
  return subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, sig, new TextEncoder().encode(`${h}.${c}`));
}

const endpoint = "https://fcm.googleapis.com/fcm/send/abc123";

// 1. Fresh key pair round trip.
{
  const kp = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await subtle.exportKey("jwk", kp.privateKey);
  const pub = b64url(await subtle.exportKey("raw", kp.publicKey));
  const key = await importVapidKey(JSON.stringify(jwk));
  const now = 1_800_000_000;
  const jwt = await vapidJwt(key, endpoint, now);
  const [h, c] = jwt.split(".").slice(0, 2).map((p) => JSON.parse(new TextDecoder().decode(b64urlDecode(p))));
  assert.deepEqual(h, { typ: "JWT", alg: "ES256" });
  assert.deepEqual(c, { aud: "https://fcm.googleapis.com", exp: now + 43200, sub: "mailto:hello@kismat.chat" });
  assert.ok(await verifyJwt(jwt, pub), "signature verifies with the public key");
  const tampered = jwt.replace(/\.[^.]+\./, "." + b64url(new TextEncoder().encode(JSON.stringify({ ...c, exp: now + 99999 }))) + ".");
  assert.equal(await verifyJwt(tampered, pub), false, "tampered claims fail");
  console.log("ok  JWT ES256 sign + verify (fresh key)");
}

// 2. The deployed key pair: secret in .secrets.json matches the public key in cloudflare.config.ts.
if (existsSync(new URL("../.secrets.json", import.meta.url))) {
  const secret = JSON.parse(readFileSync(new URL("../.secrets.json", import.meta.url), "utf8")).VAPID_PRIVATE_JWK;
  const pub = /VAPID_PUBLIC_KEY: bindings\.text\("([^"]+)"\)/.exec(readFileSync(new URL("../cloudflare.config.ts", import.meta.url), "utf8"))[1];
  assert.equal(b64urlDecode(pub).length, 65, "public key is an uncompressed P-256 point");
  assert.equal(b64urlDecode(pub)[0], 4);
  const jwt = await vapidJwt(await importVapidKey(secret), endpoint);
  assert.ok(await verifyJwt(jwt, pub), "deployed secret matches configured public key");
  console.log("ok  .secrets.json private key matches VAPID_PUBLIC_KEY");
}

// 3. Due rule. tzOffset is JS getTimezoneOffset: IST (UTC+5:30) = -330, New York winter = 300.
{
  const t = Date.UTC(2026, 11, 9, 2, 40); // 02:40 UTC = 08:10 IST, 21:40 NY (Dec 8)
  assert.deepEqual(localTime(t, -330), { date: "2026-12-09", hour: 8 });
  assert.deepEqual(localTime(t, 300), { date: "2026-12-08", hour: 21 });
  assert.equal(isDue(t, { tz_offset: -330, hour: 8, last_sent: null }), "2026-12-09");
  assert.equal(isDue(t, { tz_offset: -330, hour: 8, last_sent: "2026-12-08" }), "2026-12-09");
  assert.equal(isDue(t, { tz_offset: -330, hour: 8, last_sent: "2026-12-09" }), null, "already sent today");
  assert.equal(isDue(t, { tz_offset: -330, hour: 9, last_sent: null }), null, "wrong hour");
  assert.equal(isDue(t, { tz_offset: 300, hour: 21, last_sent: null }), "2026-12-08");
  // Every 15-minute tick in a day fires exactly once per sub.
  let fired = 0, last = null;
  for (let m = 0; m < 24 * 60; m += 15) {
    const d = isDue(Date.UTC(2026, 11, 9, 0, 0) + m * 60_000, { tz_offset: -330, hour: 8, last_sent: last });
    if (d) { fired++; last = d; }
  }
  assert.equal(fired, 1);
  console.log("ok  due-hour rule (fires once per local day)");
}
console.log("all push tests passed");
