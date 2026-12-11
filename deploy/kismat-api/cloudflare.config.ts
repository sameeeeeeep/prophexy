// api.kismat.chat: sign-in codes, profile sync, daily Web Push and the answer model for kismat.
import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  accountId: "fd689e10e4af1074e33fdc69327b3b18",
  worker: {
    name: "kismat-api",
    compatibilityDate: "2026-12-01",
    entrypoint,
    domains: ["api.kismat.chat"],
    env: {
      AI: bindings.ai({ dev: { remote: true } }),
      DB: bindings.d1({ name: "kismat-db", id: "9780ca10-4f30-40e5-9951-d5b91880ac93" }),
      EMAIL: bindings.sendEmail({ allowedSenderAddresses: ["hello@kismat.chat"] }),
      VAPID_PRIVATE_JWK: bindings.secret(),
      IP_SALT: bindings.secret(),
      VAPID_PUBLIC_KEY: bindings.text("BB0J6azkPEHDDW8yxr8YgjjnQZ4z_m3odiLPM8aD44LNwvmO8CGj2-2Dg3_9K_qLOcUcO1WwuhTKmOmq_0R76QE"),
    },
    observability: { enabled: true },
    triggers: [triggers.scheduled({ schedule: "*/15 * * * *" })],
  },
});
