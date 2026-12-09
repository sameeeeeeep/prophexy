// kismat memory: what kismat has learned about a person (topics, people, feelings, goals) and the
// predictions it made, synced between their devices. Items merge, they never overwrite: counts keep the
// larger side, first/last widen, the newer edit wins the value, and a forget (tombstone) beats any write
// older than it. Events (predictions, outcomes, asks) are append-only and deduplicated by id.

export const KINDS = new Set(["topic", "person", "feel", "goal", "pref", "fact"]);
export const EVENT_KINDS = new Set(["ask", "pred", "out", "note"]);
export const MAX_ITEMS = 2000;        // per person
export const MAX_EVENTS = 5000;       // per person; the oldest go first
export const MAX_BATCH = 500;         // per request, items and events each
const MAX_V = 4096;                   // bytes of JSON in one value
const ID = /^[a-z]{2,8}:[\p{L}\p{N} ._'-]{1,80}$/u;

export interface Item { id: string; kind: string; v: unknown; n: number; first: number; last: number; updated: number; deleted: number }
export interface Event { id: string; kind: string; at: number; data: unknown }

const int = (x: unknown, d = 0) => (Number.isFinite(x) ? Math.max(0, Math.floor(x as number)) : d);
const vsize = (v: unknown) => new TextEncoder().encode(JSON.stringify(v ?? null)).length;

// a client item, checked and normalised; null when it is not something we keep
export function cleanItem(x: any, now: number): Item | null {
  if (!x || typeof x.id !== "string" || !ID.test(x.id)) return null;
  const kind = x.id.slice(0, x.id.indexOf(":"));
  if (!KINDS.has(kind)) return null;
  if (vsize(x.v) > MAX_V) return null;
  const updated = Math.min(int(x.updated, now), now + 60_000);
  const first = int(x.first, updated), last = Math.max(int(x.last, updated), first);
  return { id: x.id, kind, v: x.v ?? null, n: Math.min(int(x.n, 1), 1e6), first, last, updated, deleted: x.deleted ? updated : 0 };
}

export function cleanEvent(x: any, now: number): Event | null {
  if (!x || typeof x.id !== "string" || !/^[A-Za-z0-9_-]{6,64}$/.test(x.id)) return null;
  if (!EVENT_KINDS.has(x.kind)) return null;
  if (vsize(x.data) > MAX_V) return null;
  return { id: x.id, kind: x.kind, at: Math.min(int(x.at, now), now + 60_000), data: x.data ?? null };
}

// two versions of the same item -> one
export function merge(a: Item | null, b: Item): Item {
  if (!a) return b;
  const del = Math.max(a.deleted, b.deleted);
  const newer = b.updated >= a.updated ? b : a;
  const m: Item = {
    id: b.id, kind: b.kind,
    v: newer.v,
    n: Math.max(a.n, b.n),
    first: Math.min(a.first, b.first),
    last: Math.max(a.last, b.last),
    updated: Math.max(a.updated, b.updated),
    deleted: 0,
  };
  // forgotten stays forgotten unless something was learned again after the forget
  if (del && del >= Math.max(a.deleted ? 0 : a.updated, b.deleted ? 0 : b.updated)) { m.deleted = del; m.v = null; m.n = 0; }
  return m;
}

interface DB { prepare(q: string): any; batch(s: any[]): Promise<any> }

export async function getMemory(db: DB, user: string, since: number) {
  const items = await db.prepare("SELECT id, kind, v, n, first, last, updated, deleted FROM memories WHERE user_id = ?1 AND updated > ?2 ORDER BY updated LIMIT 5000")
    .bind(user, since).all();
  const events = await db.prepare("SELECT id, kind, at, data FROM events WHERE user_id = ?1 AND at > ?2 ORDER BY at LIMIT 5000")
    .bind(user, since).all();
  return {
    items: (items.results || []).map((r: any) => ({ ...r, v: r.v == null ? null : JSON.parse(r.v) })),
    events: (events.results || []).map((r: any) => ({ ...r, data: r.data == null ? null : JSON.parse(r.data) })),
  };
}

export async function putMemory(db: DB, user: string, body: any, now: number) {
  const inItems = Array.isArray(body?.items) ? body.items.slice(0, MAX_BATCH) : [];
  const inEvents = Array.isArray(body?.events) ? body.events.slice(0, MAX_BATCH) : [];
  const items = inItems.map((x: any) => cleanItem(x, now)).filter(Boolean) as Item[];
  const events = inEvents.map((x: any) => cleanEvent(x, now)).filter(Boolean) as Event[];
  let kept = 0;
  if (items.length) {
    const ids = items.map((i) => i.id);
    const have = new Map<string, Item>();
    for (let i = 0; i < ids.length; i += 90) {
      const part = ids.slice(i, i + 90);
      const rows = await db.prepare(`SELECT id, kind, v, n, first, last, updated, deleted FROM memories WHERE user_id = ?1 AND id IN (${part.map((_, k) => "?" + (k + 2)).join(",")})`)
        .bind(user, ...part).all();
      for (const r of rows.results || []) have.set(r.id, { ...r, v: r.v == null ? null : JSON.parse(r.v) });
    }
    const count = (await db.prepare("SELECT COUNT(*) AS c FROM memories WHERE user_id = ?").bind(user).first())?.c ?? 0;
    let room = MAX_ITEMS - count;
    const st: any[] = [];
    for (const it of items) {
      const old = have.get(it.id) ?? null;
      if (!old && room <= 0) continue;
      if (!old) room--;
      const m = merge(old, it);
      st.push(db.prepare("INSERT INTO memories (user_id, id, kind, v, n, first, last, updated, deleted) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9) " +
        "ON CONFLICT(user_id, id) DO UPDATE SET v=?4, n=?5, first=?6, last=?7, updated=?8, deleted=?9")
        .bind(user, m.id, m.kind, m.v == null ? null : JSON.stringify(m.v), m.n, m.first, m.last, m.updated, m.deleted));
      kept++;
    }
    if (st.length) await db.batch(st);
  }
  if (events.length) {
    await db.batch(events.map((e) => db.prepare("INSERT OR IGNORE INTO events (user_id, id, kind, at, data) VALUES (?1,?2,?3,?4,?5)")
      .bind(user, e.id, e.kind, e.at, e.data == null ? null : JSON.stringify(e.data))));
    await db.prepare("DELETE FROM events WHERE user_id = ?1 AND id IN (SELECT id FROM events WHERE user_id = ?1 ORDER BY at DESC LIMIT -1 OFFSET ?2)")
      .bind(user, MAX_EVENTS).run();
  }
  return { items: kept, events: events.length, now };
}

// forget everything: the person asked for it
export async function wipeMemory(db: DB, user: string) {
  await db.batch([db.prepare("DELETE FROM memories WHERE user_id = ?").bind(user), db.prepare("DELETE FROM events WHERE user_id = ?").bind(user)]);
}
