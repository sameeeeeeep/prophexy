# kismat-api

Small backend for kismat (https://kismat.chat and https://thelastprompt.ai/kismat/): sign-in by emailed code, profile sync, and a daily Web Push with no payload.

- Base URL: `https://api.kismat.chat`
- Worker: `kismat-api` (TypeScript, no runtime deps, WebCrypto only), cron every 15 minutes
- D1: `kismat-db` (schema in `schema.sql`)
- CORS: `https://kismat.chat`, `https://www.kismat.chat`, `https://thelastprompt.ai`, `http://localhost:8765`. Auth is `Authorization: Bearer <token>`; no cookies.

## Endpoints

All bodies are JSON. Errors are `{"error": "<code>"}`.

| Method & path | Request | Response |
|---|---|---|
| `GET /health` | | `{ok:true}` |
| `POST /auth/start` | `{email}` | `{ok:true}`. 400 `bad-email`, 429 `rate-limited` (5 codes per email per hour), 503 `email-not-ready` if the email could not be sent |
| `POST /auth/verify` | `{email, code}` | `{token, email}`. 400 `invalid-code` / `code-expired`, 429 `too-many-tries` (5 per code) |
| `POST /auth/logout` | Bearer | `{ok:true}` |
| `GET /me` | Bearer | `{email, profile: object or null, updated: number or null}`. 401 `unauthorized` |
| `PUT /me` | Bearer, `{profile, updated?}` | `{updated}`. Last write wins; profile JSON max 512 KB (413 `too-large`) |
| `GET /push/key` | | `{key}`: VAPID public key, base64url uncompressed P-256 point (use as `applicationServerKey`) |
| `POST /push/subscribe` | optional Bearer, `{subscription, tzOffset, hour}` | `{ok:true}`. `subscription` is `PushSubscription.toJSON()`, `tzOffset` is `new Date().getTimezoneOffset()`, `hour` is 0-23 local (default 8). Upserts by endpoint |
| `POST /push/unsubscribe` | `{endpoint}` | `{ok:true}` |
| `GET /memory?since=ms` | Bearer | `{items, events, now}`: everything changed after `since` (0 = all). Pass the returned `now` as the next `since` |
| `POST /memory` | Bearer, `{items?, events?}` (500 each max) | `{items, events, now}` counts kept. Items merge (see below); events are append-only, deduped by id |
| `POST /memory/wipe` | Bearer | `{ok:true}`: deletes every memory and event of this person |

Codes are 6 digits, valid 10 minutes, stored only as SHA-256(code + email). Session tokens are 32 random bytes (base64url), stored only as SHA-256.

## Daily push

Every 15 minutes the Worker finds subscriptions whose local hour (UTC now minus `tz_offset` minutes) equals `hour` and that were not sent today (local date), then sends a Web Push with no payload (TTL 43200, Urgency normal, VAPID ES256 JWT with `sub: mailto:hello@kismat.chat`). The service worker on the phone writes the notification text itself, so no birth data reaches the server. 404/410 from the push service deletes the subscription; 429/5xx are retried on the next run in the same hour.

## Deploy

Needs Node 22 and the `cf` CLI (signed in). No Wrangler config.

```sh
cd deploy/kismat-api
npm install
npm run deploy            # cf deploy --secrets-file .secrets.json (builds with Vite + @cloudflare/vite-plugin)
npm run schema            # applies schema.sql to the remote D1 (idempotent)
npm test                  # local checks: VAPID JWT signing/verification and the due-hour rule
```

`.secrets.json` (gitignored) holds `VAPID_PRIVATE_JWK`. It was made by `node gen-vapid.mjs`, which prints the public key that goes in `cloudflare.config.ts` as `VAPID_PUBLIC_KEY`. Do not regenerate it unless you mean to: a new key pair invalidates every existing push subscription. If the file is lost, run `node gen-vapid.mjs`, update `VAPID_PUBLIC_KEY`, redeploy, and the app must re-subscribe.

## Manual step left: enable Email Sending for kismat.chat

`/auth/start` returns 503 `email-not-ready` until the domain is onboarded. In the Cloudflare dashboard, go to Email Service > Email Sending, add `kismat.chat`, and approve the DNS records it proposes (SPF/DKIM/DMARC). Sender is `Kismat <hello@kismat.chat>`; the binding only allows that sender. Before onboarding, sends fail with `E_RECIPIENT_NOT_ALLOWED: destination address is not a verified address`.

## Memory

What kismat has learned about a person, synced between their devices (`src/memory.ts`, tests in `test/memory.test.mjs`).

- **Items** (`memories` table) have an id `kind:key`, where kind is `topic`, `person`, `feel`, `goal`, `pref` or `fact` (for example `topic:love`, `person:Priya`), a JSON value up to 4 KB, a count `n`, `first`/`last` seen and `updated`. Merging two versions keeps the larger count, widens first/last, and takes the value of the newer edit. Forgetting writes a tombstone (`deleted` = time); it beats every write older than it, so a device that syncs late cannot bring a forgotten thing back, but learning it again afterwards does. Max 2000 items per person.
- **Events** (`events` table) are `ask`, `pred` (a prediction kismat made, with a due date), `out` (what actually happened) and `note`. They never change once written. The newest 5000 per person are kept.

## Answers (`POST /answer`)

Who writes an answer in kismat: the written bank first, then Workers AI. Only our own pages may call it (Origin check).

- **The bank** (`bank/`): `intents.tsv` lists 250 question types with two extra phrasings each. `bank/out/<id>.tsv` holds 60 written answers per type, one for every combination of lean (`y` yes, `m` mixed, `n` no), temperament (`f` fire, `e` earth, `a` air, `w` water) and kind of year (`1` begin, `2` build, `3` bond, `4` change, `5` close): 15,000 in all. `BRIEF.md` is the writing brief. `node bank/check.mjs` checks every file (60 lines, all combinations, length, banned words, no sentence used twice anywhere). `node bank/load.mjs` loads them into the D1 table `bank`. `node bank/embed.mjs` embeds the question types with `@cf/baai/bge-m3` into `src/intents.gen.json`, which ships inside the Worker; run it and redeploy after editing `intents.tsv`.
- **Request**: `{q, lean, el, phase, verdict, timing, facts, prev?}`. The phone computes lean, element, phase, verdict and timing from the chart (`PXOracle.hosted` in `oracle.js`); `prev` is `{q, a}` of the answer right above when this is a follow-up. No name, birth date or account is sent.
- **What happens**: the question is embedded and matched to the closest question type. A first question that matches closely (0.85 or more) gets the written answer as it is, with no model run. A looser match (0.7 or more), a follow-up, or a question not in English goes to `@cf/google/gemma-4-26b-a4b-it` (spare: Mistral Small 3.1), which starts from the written answer and fits it to the exact words and the chart facts. With nothing close, the model is first asked in one word whether this is a question about the person's life; if not, a fixed line is returned (`by: "none"`).
- **Guards**: questions about cheating, a baby's sex, pregnancy, illness and lifespan, lottery, court cases and curses get an explicit instruction that the chart cannot show that, the verdict and timing are withheld, and a model answer that states it anyway is dropped for the written answer (or 502 `unsafe`, and the app falls back to the chart text). Self-harm wording returns a fixed message with a helpline and runs no model.
- **Limits**: 60 answers a day per network and 6,000 a day in all (`asks` table); answers are cached for the month by a hash of the inputs (`answers` table), so the same asking gets the same words. Questions the bank had nothing for are logged without identity in `misses`: read it to see what to write next.
- **Response**: `{text, intent, sim, by?}`. Errors: 400 `bad-question`, 403 `forbidden`, 429 `rate-limited`, 503 `busy`, 502 `ai-failed` / `unsafe`.
