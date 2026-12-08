// kismat.chat: the static kismat app, served as an assets-only Worker on its own domain.
import { defineConfig } from "cf/config";

export default defineConfig({
  accountId: "fd689e10e4af1074e33fdc69327b3b18",
  worker: {
    name: "kismat",
    compatibilityDate: "2026-12-01",
    domains: ["kismat.chat", "www.kismat.chat"],
    assets: { htmlHandling: "auto-trailing-slash", notFoundHandling: "404-page" },
  },
});
