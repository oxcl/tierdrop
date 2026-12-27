import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// The tests run inside Cloudflare's own runtime, with a real database, bucket and rooms that start out empty.
export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  plugins: [cloudflareTest(async () => ({
    wrangler: { configPath: "./wrangler.jsonc" },
    miniflare: { bindings: { ADSENSE_CLIENT: "pub-1234567890123456", ADSENSE_SLOT: "1234567890", ADMIN_TOKEN: "a-long-admin-token-for-tests", MIGRATIONS: await readD1Migrations("migrations") } },
  }))],
});
