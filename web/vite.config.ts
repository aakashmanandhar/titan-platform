import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

// Served at aakashmanandhar.tech/titan/ ; the API lives at /titan/api (proxied in dev).
/** Writes the list of built files into sw.js so the service worker can precache the whole app on install. */
function precache(): Plugin {
  return {
    name: "titan-precache",
    apply: "build",
    closeBundle() {
      const dist = join(process.cwd(), "dist");
      const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
      const assets = walk(join(dist, "assets"))
        .map((f) => relative(dist, f).split("\\").join("/"))
        .filter((f) => !/archivo-(vietnamese|latin-ext)/.test(f)); // rarely needed subsets load on demand
      const data = existsSync(join(dist, "data"))
        ? readdirSync(join(dist, "data")).filter((f) => f.endsWith(".json")).map((f) => `data/${f}`)
        : [];
      const list = [...assets, ...data].sort();
      const version = "titan-" + createHash("sha256").update(list.join("|")).update(readFileSync(join(dist, "index.html"))).digest("hex").slice(0, 10);
      const sw = join(dist, "sw.js");
      writeFileSync(sw, `self.__TITAN_VERSION = ${JSON.stringify(version)};\nself.__TITAN_PRECACHE = ${JSON.stringify(list)};\n` + readFileSync(sw, "utf8"));
    },
  };
}

export default defineConfig({
  base: "/titan/",
  plugins: [react(), precache()],
  server: {
    proxy: { "/titan/api": { target: "http://127.0.0.1:8000", rewrite: (p) => p.replace(/^\/titan\/api/, "") } },
  },
  build: { target: "es2020", sourcemap: false, chunkSizeWarningLimit: 600 },
  test: { environment: "node" },
});
