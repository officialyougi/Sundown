// Builds the sign-in kit into the site. Run: npm ci && npm run build
import { build } from "esbuild"; import { rmSync } from "node:fs";
const out = process.argv[2] ?? "../docs/signin"; rmSync(out, { recursive: true, force: true });
await build({ entryPoints: { kit: "kit.ts" }, outdir: out, bundle: true, splitting: true, minify: true, format: "esm", target: "es2022", platform: "browser", legalComments: "none", logLevel: "error", chunkNames: "p-[hash]", define: { "process.env.NODE_ENV": '"production"', global: "globalThis" } });
