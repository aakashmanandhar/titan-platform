import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Served at aakashmanandhar.tech/titan/ ; the API lives at /titan/api (proxied in dev).
export default defineConfig({
  base: "/titan/",
  plugins: [react()],
  server: {
    proxy: { "/titan/api": { target: "http://127.0.0.1:8000", rewrite: (p) => p.replace(/^\/titan\/api/, "") } },
  },
  build: { target: "es2020", sourcemap: false, chunkSizeWarningLimit: 600 },
  test: { environment: "node" },
});
