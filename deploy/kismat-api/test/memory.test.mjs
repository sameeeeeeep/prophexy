// Local checks for memory sync: validation, the merge rules, forgetting, and a round trip through a tiny fake D1.
// Run: node test/memory.test.mjs
import assert from "node:assert/strict";
import { cleanEvent, cleanItem, getMemory, merge, putMemory, MAX_ITEMS } from "../src/memory.ts";

const now = 1_800_000_000_000;

// 1. validation
assert.equal(cleanItem({ id: "bad" }, now), null, "id needs kind:key");
assert.equal(cleanItem({ id: "zzz:love" }, now), null, "unknown kind");
assert.equal(cleanItem({ id: "topic:love", v: "x".repeat(5000) }, now), null, "value too big");
assert.ok(cleanItem({ id: "person:Priya", v: { rel: "partner" }, n: 3 }, now));
assert.ok(cleanItem({ id: "person:José María", n: 1 }, now), "accents and spaces in names");
assert.equal(cleanItem({ id: "topic:love", updated: now + 10 * 86400000 }, now).updated, now + 60_000, "no writes from the future");
assert.equal(cleanEvent({ id: "short", kind: "pred" }, now), null);
assert.equal(cleanEvent({ id: "abc123def", kind: "hack" }, now), null);
assert.ok(cleanEvent({ id: "abc123def", kind: "pred", data: { q: "Will I?" } }, now));

// 2. merge: counts keep the larger side, first/last widen, the newer value wins
{
  const a = { id: "topic:love", kind: "topic", v: { last: "a" }, n: 5, first: 100, last: 500, updated: 500, deleted: 0 };
  const b = { id: "topic:love", kind: "topic", v: { last: "b" }, n: 3, first: 50, last: 700, updated: 700, deleted: 0 };
  const m = merge(a, b);
  assert.deepEqual([m.n, m.first, m.last, m.updated, m.v.last, m.deleted], [5, 50, 700, 700, "b", 0]);
  assert.deepEqual(merge(b, a).v, { last: "b" }, "order does not matter for the value");
}
// 3. forget beats older writes, but learning again after the forget brings it back
{
  const live = { id: "person:Ex", kind: "person", v: { rel: "ex" }, n: 4, first: 1, last: 400, updated: 400, deleted: 0 };
  const gone = { id: "person:Ex", kind: "person", v: null, n: 0, first: 1, last: 400, updated: 600, deleted: 600 };
  const m1 = merge(live, gone);
  assert.equal(m1.deleted, 600); assert.equal(m1.v, null); assert.equal(m1.n, 0);
  assert.equal(merge(gone, live).deleted, 600, "an old device syncing late cannot undo a forget");
  const again = { id: "person:Ex", kind: "person", v: { rel: "ex" }, n: 1, first: 900, last: 900, updated: 900, deleted: 0 };
  assert.equal(merge(m1, again).deleted, 0, "asked about them again after forgetting");
}

// 4. round trip through a fake D1 that understands just the statements memory.ts uses
function fakeDb() {
  const mem = new Map(), ev = new Map();
  const key = (u, id) => u + "|" + id;
  const stmt = (q) => ({ args: [], bind(...a) { this.args = a; return this; },
    async all() {
      const [u, x] = this.args;
      if (q.startsWith("SELECT id, kind, v, n, first, last, updated, deleted FROM memories WHERE user_id = ?1 AND updated")) return { results: [...mem.values()].filter((r) => r.user_id === u && r.updated > x) };
      if (q.includes("FROM memories WHERE user_id = ?1 AND id IN")) { const ids = this.args.slice(1); return { results: [...mem.values()].filter((r) => r.user_id === u && ids.includes(r.id)) }; }
      if (q.startsWith("SELECT id, kind, at, data FROM events")) return { results: [...ev.values()].filter((r) => r.user_id === u && r.at > x).sort((p, q2) => p.at - q2.at) };
      throw new Error("unexpected all: " + q);
    },
    async first() { if (q.startsWith("SELECT COUNT(*)")) return { c: [...mem.values()].filter((r) => r.user_id === this.args[0]).length }; throw new Error(q); },
    async run() {
      const a = this.args;
      if (q.startsWith("INSERT INTO memories")) mem.set(key(a[0], a[1]), { user_id: a[0], id: a[1], kind: a[2], v: a[3], n: a[4], first: a[5], last: a[6], updated: a[7], deleted: a[8] });
      else if (q.startsWith("INSERT OR IGNORE INTO events")) { if (!ev.has(key(a[0], a[1]))) ev.set(key(a[0], a[1]), { user_id: a[0], id: a[1], kind: a[2], at: a[3], data: a[4] }); }
      else if (q.startsWith("DELETE FROM events WHERE user_id = ?1 AND id IN")) { const rows = [...ev.values()].filter((r) => r.user_id === a[0]).sort((p, q2) => q2.at - p.at).slice(a[1]); rows.forEach((r) => ev.delete(key(r.user_id, r.id))); }
      else throw new Error("unexpected run: " + q);
      return {};
    } });
  return { prepare: stmt, async batch(s) { for (const x of s) await x.run(); }, mem, ev };
}
{
  const db = fakeDb();
  // phone A learns love twice and a person; phone B, later, learns love once and forgets the person
  await putMemory(db, "u1", { items: [{ id: "topic:love", n: 2, first: 10, last: 20, updated: 20, v: { q: "Will I find love?" } }, { id: "person:Arjun", n: 1, updated: 20, v: { rel: "crush" } }],
    events: [{ id: "pred-0001", kind: "pred", at: 20, data: { q: "Will I find love?", head: "Yes", due: 1000 } }] }, now);
  await putMemory(db, "u1", { items: [{ id: "topic:love", n: 1, first: 30, last: 30, updated: 30, v: { q: "Does he like me?" } }, { id: "person:Arjun", deleted: 1, updated: 40 }],
    events: [{ id: "pred-0001", kind: "pred", at: 20, data: { changed: true } }, { id: "out-0001", kind: "out", at: 50, data: { pred: "pred-0001", said: "yes" } }] }, now);
  const got = await getMemory(db, "u1", 0);
  const love = got.items.find((i) => i.id === "topic:love"), arjun = got.items.find((i) => i.id === "person:Arjun");
  assert.deepEqual([love.n, love.first, love.last, love.v.q], [2, 10, 30, "Does he like me?"]);
  assert.equal(arjun.deleted, 40); assert.equal(arjun.v, null);
  assert.equal(got.events.length, 2, "events dedupe by id");
  assert.equal(got.events[0].data.q, "Will I find love?", "an event never changes once written");
  assert.equal((await getMemory(db, "u2", 0)).items.length, 0, "one person never sees another's memory");
  assert.equal((await getMemory(db, "u1", 35)).items.length, 1, "since returns only what changed");
  // the cap: a person cannot grow memory without bound
  const many = Array.from({ length: 500 }, (_, i) => ({ id: "fact:f" + i, n: 1, updated: 60 }));
  for (let k = 0; k < 5; k++) await putMemory(db, "u1", { items: many.map((x) => ({ ...x, id: x.id + "-" + k })) }, now);
  assert.ok([...db.mem.values()].filter((r) => r.user_id === "u1").length <= MAX_ITEMS, "item cap holds");
}
console.log("memory tests passed");
