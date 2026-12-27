import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "sharp", "emojilib", "onnxruntime-node", "simple-icons", "@iconify-json/logos"],
  outputFileTracingIncludes: {
    "/r/[id]/card": ["./fonts/*", "./node_modules/@lobehub/fluent-emoji-3d/assets/*"],
    "/g/[id]/card": ["./fonts/*", "./node_modules/@lobehub/fluent-emoji-3d/assets/*"],
    "/api/[...path]": ["./models/*", "./node_modules/onnxruntime-node/bin/napi-v6/linux/**", "./node_modules/@iconify-json/logos/icons.json"],
    "/i/[id]": ["./node_modules/@iconify-json/logos/icons.json"],
    "/e/[emoji]": ["./node_modules/@lobehub/fluent-emoji-3d/assets/*"],
  },
  // The runtime ships for every system. Servers need one.
  outputFileTracingExcludes: { "/**": ["./node_modules/onnxruntime-node/bin/napi-v6/{darwin,win32}/**"] },
  poweredByHeader: false,
};
export default config;
