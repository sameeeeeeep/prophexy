// kismat-api: sign-in by emailed code, profile sync, and a daily payload-less Web Push.
import { b64url, importVapidKey, isDue, sendPush, vapidJwt } from "./push.ts";
import { getMemory, putMemory, wipeMemory } from "./memory.ts";
import { answer } from "./answer.ts";

interface Env {
  DB: D1Database;
  AI: { run(model: string, input: Record<string, unknown>): Promise<any> };
  EMAIL: { send(msg: Record<string, unknown>): Promise<{ messageId: string }> };
  VAPID_PRIVATE_JWK: string;
  IP_SALT: string;
  VAPID_PUBLIC_KEY: string;
}

const ORIGINS = new Set(["https://kismat.chat", "https://www.kismat.chat", "https://thelastprompt.ai", "http://localhost:8765"]);
const CODE_TTL = 10 * 60_000;
const CODES_PER_HOUR = 5;
const TRIES_PER_CODE = 5;
// only the browsers' own push services: we never send requests to an address someone made up
const PUSH_HOST = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|wns2-[a-z0-9]+\.notify\.windows\.com)$/;
const MAX_SUBS = 50_000;
const SUBS_PER_IP_DAY = 5;
const MAX_PROFILE = 512 * 1024;
const enc = new TextEncoder();

class HttpError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin");
  const h: Record<string, string> = { Vary: "Origin" };
  if (origin && ORIGINS.has(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Methods"] = "GET, POST, PUT, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}

async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function sixDigits(): string {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

function normEmail(v: unknown): string {
  if (typeof v !== "string") throw new HttpError(400, "bad-email");
  const e = v.trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, "bad-email");
  return e;
}

async function body(req: Request, max = MAX_PROFILE + 4096): Promise<any> {
  const len = Number(req.headers.get("Content-Length") || 0);
  if (len > max) throw new HttpError(413, "too-large");
  const text = await req.text();
  if (text.length > max) throw new HttpError(413, "too-large");
  try { return JSON.parse(text || "{}"); } catch { throw new HttpError(400, "bad-json"); }
}

function bearer(req: Request): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") || "");
  return m ? m[1] : null;
}

async function sessionUser(req: Request, env: Env, required: true): Promise<{ id: string; email: string }>;
async function sessionUser(req: Request, env: Env, required: false): Promise<{ id: string; email: string } | null>;
async function sessionUser(req: Request, env: Env, required: boolean) {
  const t = bearer(req);
  if (!t) { if (required) throw new HttpError(401, "unauthorized"); return null; }
  const row = await env.DB.prepare("SELECT u.id, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?")
    .bind(await sha256Hex(t)).first<{ id: string; email: string }>();
  if (!row && required) throw new HttpError(401, "unauthorized");
  return row ?? null;
}

function emailBodies(code: string) {
  const line = "Enter this in kismat to save your chart. It works for 10 minutes.";
  const text = `Your kismat code: ${code}\n\n${line}\n`;
  const html = `<!doctype html><html><body style="margin:0;padding:32px 24px;background:#ffffff;color:#000000;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif">
<p style="margin:0 0 16px;font-size:40px;font-weight:600;letter-spacing:6px;color:#000000">${code}</p>
<p style="margin:0;font-size:16px;line-height:1.5;color:#000000">${line}</p>
</body></html>`;
  return { text, html };
}

async function authStart(req: Request, env: Env): Promise<Response> {
  const email = normEmail((await body(req, 4096)).email);
  const now = Date.now();
  const row = await env.DB.prepare("SELECT sent_count, window_start FROM codes WHERE email = ?").bind(email).first<{ sent_count: number; window_start: number }>();
  let sent = row?.sent_count ?? 0;
  let windowStart = row?.window_start ?? now;
  if (now - windowStart >= 3600_000) { sent = 0; windowStart = now; }
  if (sent >= CODES_PER_HOUR) throw new HttpError(429, "rate-limited");

  const code = sixDigits();
  await env.DB.prepare(
    "INSERT INTO codes (email, code_hash, expires, tries, sent_count, window_start) VALUES (?1, ?2, ?3, 0, ?4, ?5) " +
    "ON CONFLICT(email) DO UPDATE SET code_hash = ?2, expires = ?3, tries = 0, sent_count = ?4, window_start = ?5",
  ).bind(email, await sha256Hex(code + email), now + CODE_TTL, sent + 1, windowStart).run();

  try {
    await env.EMAIL.send({
      to: email,
      from: { email: "hello@kismat.chat", name: "Kismat" },
      subject: `Your kismat code: ${code}`,
      ...emailBodies(code),
    });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    console.error("email send failed", err?.code, err?.message);
    await env.DB.prepare("UPDATE codes SET code_hash = NULL WHERE email = ?").bind(email).run();
    return json({ error: "email-not-ready" }, 503);
  }
  return json({ ok: true });
}

async function authVerify(req: Request, env: Env): Promise<Response> {
  const b = await body(req, 4096);
  const email = normEmail(b.email);
  const code = typeof b.code === "string" || typeof b.code === "number" ? String(b.code).trim() : "";
  const now = Date.now();
  // take a try atomically: parallel guesses can't share one, and a spent or expired code gives none
  const row = await env.DB.prepare(
    "UPDATE codes SET tries = tries + 1 WHERE email = ?1 AND code_hash IS NOT NULL AND expires >= ?2 AND tries < ?3 RETURNING code_hash, tries",
  ).bind(email, now, TRIES_PER_CODE).first<{ code_hash: string; tries: number }>();
  if (!row) {
    const why = await env.DB.prepare("SELECT code_hash, expires, tries FROM codes WHERE email = ?").bind(email)
      .first<{ code_hash: string | null; expires: number; tries: number }>();
    if (why?.code_hash && why.expires < now) throw new HttpError(400, "code-expired");
    if (why?.code_hash && why.tries >= TRIES_PER_CODE) {
      await env.DB.prepare("UPDATE codes SET code_hash = NULL WHERE email = ?").bind(email).run();
      throw new HttpError(429, "too-many-tries");
    }
    throw new HttpError(400, "invalid-code");
  }
  if (!/^\d{6}$/.test(code) || !safeEqual(await sha256Hex(code + email), row.code_hash)) {
    if (row.tries >= TRIES_PER_CODE) await env.DB.prepare("UPDATE codes SET code_hash = NULL WHERE email = ?").bind(email).run();
    throw new HttpError(400, "invalid-code");
  }
  // spend the code; only one request can win it
  const spent = await env.DB.prepare("UPDATE codes SET code_hash = NULL WHERE email = ?1 AND code_hash = ?2 RETURNING email")
    .bind(email, row.code_hash).first();
  if (!spent) throw new HttpError(400, "invalid-code");
  await env.DB.prepare("INSERT INTO users (id, email, created) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING").bind(crypto.randomUUID(), email, now).run();
  const user = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first<{ id: string }>();
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created) VALUES (?, ?, ?)").bind(await sha256Hex(token), user!.id, now).run();
  return json({ token, email });
}

async function getMe(req: Request, env: Env): Promise<Response> {
  const u = await sessionUser(req, env, true);
  const p = await env.DB.prepare("SELECT data, updated FROM profiles WHERE user_id = ?").bind(u.id).first<{ data: string; updated: number }>();
  return json({ email: u.email, profile: p ? JSON.parse(p.data) : null, updated: p?.updated ?? null });
}

async function putMe(req: Request, env: Env): Promise<Response> {
  const u = await sessionUser(req, env, true);
  const b = await body(req);
  if (b.profile === undefined) throw new HttpError(400, "missing-profile");
  const data = JSON.stringify(b.profile);
  if (enc.encode(data).length > MAX_PROFILE) throw new HttpError(413, "too-large");
  const updated = Number.isFinite(b.updated) ? Math.floor(b.updated) : Date.now();
  await env.DB.prepare("INSERT INTO profiles (user_id, data, updated) VALUES (?1, ?2, ?3) ON CONFLICT(user_id) DO UPDATE SET data = ?2, updated = ?3")
    .bind(u.id, data, updated).run();
  return json({ updated });
}

async function logout(req: Request, env: Env): Promise<Response> {
  const t = bearer(req);
  if (t) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256Hex(t)).run();
  return json({ ok: true });
}

async function subscribe(req: Request, env: Env): Promise<Response> {
  const b = await body(req, 8192);
  const sub = b.subscription;
  let endpoint: URL;
  try { endpoint = new URL(sub?.endpoint); } catch { throw new HttpError(400, "bad-subscription"); }
  if (endpoint.protocol !== "https:" || !PUSH_HOST.test(endpoint.hostname)) throw new HttpError(400, "bad-subscription");
  const tz = Number.isInteger(b.tzOffset) && Math.abs(b.tzOffset) <= 840 ? b.tzOffset : 0;
  const hour = b.hour === undefined ? 8 : Number(b.hour);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new HttpError(400, "bad-hour");
  // new subscriptions: a few a day from any one network; past the cap, none
  const ipHash = await ipKey(req, env);
  const known = await env.DB.prepare("SELECT 1 FROM subs WHERE endpoint = ?").bind(endpoint.href).first();
  if (!known) {
    const mine = await env.DB.prepare("SELECT COUNT(*) AS n FROM subs WHERE ip = ? AND created > ?").bind(ipHash, Date.now() - 864e5).first<{ n: number }>();
    if ((mine?.n ?? 0) >= SUBS_PER_IP_DAY) throw new HttpError(429, "rate-limited");
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM subs").first<{ n: number }>();
    if ((n?.n ?? 0) >= MAX_SUBS) throw new HttpError(503, "full");
  }
  const user = await sessionUser(req, env, false);
  await env.DB.prepare(
    "INSERT INTO subs (endpoint, user_id, sub, tz_offset, hour, last_sent, created, ip) VALUES (?1, ?2, ?3, ?4, ?5, NULL, ?6, ?7) " +
    "ON CONFLICT(endpoint) DO UPDATE SET user_id = COALESCE(?2, subs.user_id), sub = ?3, tz_offset = ?4, hour = ?5",
  ).bind(endpoint.href, user?.id ?? null, JSON.stringify(sub), tz, hour, Date.now(), ipHash).run();
  return json({ ok: true });
}

async function unsubscribe(req: Request, env: Env): Promise<Response> {
  const b = await body(req, 8192);
  if (typeof b.endpoint !== "string") throw new HttpError(400, "bad-endpoint");
  let href = b.endpoint;
  try { href = new URL(b.endpoint).href; } catch { /* keep raw */ }
  await env.DB.prepare("DELETE FROM subs WHERE endpoint = ?").bind(href).run();
  return json({ ok: true });
}

async function route(req: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(req.url);
  const m = req.method;
  if (pathname === "/health" && m === "GET") return json({ ok: true });
  if (pathname === "/push/key" && m === "GET") return json({ key: env.VAPID_PUBLIC_KEY });
  if (pathname === "/auth/start" && m === "POST") return authStart(req, env);
  if (pathname === "/auth/verify" && m === "POST") return authVerify(req, env);
  if (pathname === "/auth/logout" && m === "POST") return logout(req, env);
  if (pathname === "/me" && m === "GET") return getMe(req, env);
  if (pathname === "/me" && m === "PUT") return putMe(req, env);
  if (pathname === "/memory" && m === "GET") { const u = await sessionUser(req, env, true); const since = Number(new URL(req.url).searchParams.get("since")) || 0; return json({ ...(await getMemory(env.DB, u.id, since)), now: Date.now() }); }
  if (pathname === "/memory" && m === "POST") { const u = await sessionUser(req, env, true); return json(await putMemory(env.DB, u.id, await body(req, 1024 * 1024), Date.now())); }
  if (pathname === "/memory/wipe" && m === "POST") { const u = await sessionUser(req, env, true); await wipeMemory(env.DB, u.id); return json({ ok: true }); }
  if (pathname === "/answer" && m === "POST") {
    // only our own pages may spend the model: a missing or foreign Origin is turned away
    if (!ORIGINS.has(req.headers.get("Origin") || "")) throw new HttpError(403, "forbidden");
    try { return json(await answer(env, await body(req, 4096), "a:" + await ipKey(req, env), new Date().toISOString().slice(0, 10))); }
    catch (e: any) { if (e?.status && e?.code) throw new HttpError(e.status, e.code); console.error("answer", e?.message || e); throw new HttpError(502, "ai-failed"); }
  }
  if (pathname === "/push/subscribe" && m === "POST") return subscribe(req, env);
  if (pathname === "/push/unsubscribe" && m === "POST") return unsubscribe(req, env);
  return json({ error: "not-found" }, 404);
}

// who is asking, for rate limits only: the network (IPv6 /56, IPv4 /24), HMAC-keyed with a secret of its own,
// so the stored value can't be turned back into an address; the scheduled run clears it after a day
function netOf(ip: string): string {
  if (!ip.includes(":")) return ip.split(".").slice(0, 3).join(".");
  let s = ip.toLowerCase().split("%")[0];
  const v4 = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) return v4[1].split(".").slice(0, 3).join("."); // IPv4 written as IPv6: same bucket as the plain address
  const [head, tail] = s.split("::");
  const h = head ? head.split(":") : [], t = tail !== undefined && tail ? tail.split(":") : [];
  const full = tail !== undefined ? [...h, ...Array(8 - h.length - t.length).fill("0"), ...t] : h;
  const hx = full.slice(0, 4).map((x) => parseInt(x || "0", 16) || 0);
  hx[3] = hx[3] & 0xff00; // /56
  return hx.map((x) => x.toString(16)).join(":");
}
async function ipKey(req: Request, env: Env): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.IP_SALT), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(netOf(req.headers.get("CF-Connecting-IP") || "")));
  return [...new Uint8Array(mac)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function runPushes(env: Env, nowMs = Date.now()): Promise<{ due: number; sent: number; removed: number; failed: number }> {
  await env.DB.prepare("UPDATE subs SET ip = NULL WHERE ip IS NOT NULL AND created < ?").bind(nowMs - 864e5).run();
  await env.DB.prepare("DELETE FROM asks WHERE day < ?").bind(new Date(nowMs - 2 * 864e5).toISOString().slice(0, 10)).run().catch(() => {});
  await env.DB.prepare("DELETE FROM answers WHERE day < ?").bind(new Date(nowMs - 45 * 864e5).toISOString().slice(0, 10)).run().catch(() => {});
  await env.DB.prepare("DELETE FROM misses WHERE day < ?").bind(new Date(nowMs - 30 * 864e5).toISOString().slice(0, 10)).run().catch(() => {});
  const { results } = await env.DB.prepare("SELECT endpoint, tz_offset, hour, last_sent FROM subs")
    .all<{ endpoint: string; tz_offset: number; hour: number; last_sent: string | null }>();
  const stats = { due: 0, sent: 0, removed: 0, failed: 0 };
  const due = results.map((s) => ({ s, date: isDue(nowMs, s) })).filter((x) => x.date) as { s: (typeof results)[number]; date: string }[];
  if (!due.length) return stats;
  stats.due = due.length;
  const key = await importVapidKey(env.VAPID_PRIVATE_JWK);
  const jwts = new Map<string, string>();
  for (const { s, date } of due) {
    try {
      const origin = new URL(s.endpoint).origin;
      let jwt = jwts.get(origin);
      if (!jwt) { jwt = await vapidJwt(key, s.endpoint); jwts.set(origin, jwt); }
      const status = await sendPush(s.endpoint, jwt, env.VAPID_PUBLIC_KEY);
      if (status === 404 || status === 410) {
        await env.DB.prepare("DELETE FROM subs WHERE endpoint = ?").bind(s.endpoint).run();
        stats.removed++;
      } else if (status >= 200 && status < 300) {
        await env.DB.prepare("UPDATE subs SET last_sent = ? WHERE endpoint = ?").bind(date, s.endpoint).run();
        stats.sent++;
      } else {
        // 429/5xx: leave last_sent so the next 15-minute run in the same hour retries.
        // Other 4xx would fail every time; mark the day done to avoid hammering.
        if (status !== 429 && status < 500) await env.DB.prepare("UPDATE subs SET last_sent = ? WHERE endpoint = ?").bind(date, s.endpoint).run();
        console.error("push failed", status, new URL(s.endpoint).host);
        stats.failed++;
      }
    } catch (e) {
      console.error("push error", (e as Error).message);
      stats.failed++;
    }
  }
  return stats;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const ch = cors(req);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: ch });
    let res: Response;
    try {
      res = await route(req, env);
    } catch (e) {
      if (e instanceof HttpError) res = json({ error: e.code }, e.status);
      else { console.error("unhandled", (e as Error)?.stack || e); res = json({ error: "server-error" }, 500); }
    }
    for (const [k, v] of Object.entries(ch)) res.headers.set(k, v);
    return res;
  },
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runPushes(env).then((s) => console.log("push run", JSON.stringify(s))));
  },
} satisfies ExportedHandler<Env>;
