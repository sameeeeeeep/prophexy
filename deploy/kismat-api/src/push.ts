// Web Push helpers: VAPID JWT (RFC 8292, ES256) and the "is this sub due" check.
// Pure WebCrypto, so it runs in Workers and in Node 22 tests alike.

export const VAPID_SUBJECT = "mailto:hello@kismat.chat";

const enc = new TextEncoder();

export function b64url(bytes: Uint8Array | ArrayBuffer): string {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function importVapidKey(privateJwkJson: string): Promise<CryptoKey> {
  const jwk = JSON.parse(privateJwkJson) as JsonWebKey;
  return crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, d: jwk.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

/** Signs a VAPID JWT for the push service at `endpoint`. WebCrypto ECDSA returns raw r||s, which is exactly JWS ES256. */
export async function vapidJwt(key: CryptoKey, endpoint: string, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const aud = new URL(endpoint).origin;
  const header = b64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64url(enc.encode(JSON.stringify({ aud, exp: nowSec + 12 * 3600, sub: VAPID_SUBJECT })));
  const input = `${header}.${claims}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(input));
  return `${input}.${b64url(sig)}`;
}

/** Local date (YYYY-MM-DD) and hour for a JS getTimezoneOffset value (minutes, UTC minus local). */
export function localTime(nowMs: number, tzOffset: number): { date: string; hour: number } {
  const d = new Date(nowMs - tzOffset * 60_000);
  return { date: d.toISOString().slice(0, 10), hour: d.getUTCHours() };
}

export function isDue(nowMs: number, sub: { tz_offset: number; hour: number; last_sent: string | null }): string | null {
  const { date, hour } = localTime(nowMs, sub.tz_offset ?? 0);
  if (hour !== sub.hour || sub.last_sent === date) return null;
  return date;
}

/** Sends a payload-less push. Returns the push service's HTTP status. */
export async function sendPush(endpoint: string, jwt: string, publicKey: string): Promise<number> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${publicKey}`,
      TTL: "43200",
      Urgency: "normal",
      "Content-Length": "0",
    },
  });
  return res.status;
}
