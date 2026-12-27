import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Builds what the browser gets, into dist/. Wrangler builds the Worker itself.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: { alias: { "@": import.meta.dirname } },
  // While developing, only changed files are written: Wrangler is serving this folder.
  build: mode === "dev" ? { emptyOutDir: false, copyPublicDir: false } : {},
}));
