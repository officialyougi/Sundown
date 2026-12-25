import { build } from "esbuild"; import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, copyFileSync } from "node:fs"; import { createRequire } from "node:module"; import { FRAMES, CALLS, PICS, SCRIPTS } from "../signin/hosts.mjs";
const RPC = process.env.RPC || "https://bsc-testnet-rpc.publicnode.com", OWNER = "0xCe67f86B1e51DB9415d00b8bA287bCd57081295A", OUT = process.env.OUT || "../docs", FAKE = process.env.FAKE === "1";
if (FAKE && !process.env.OUT) throw new Error("A rehearsal build must never land in docs");
const art = JSON.parse(readFileSync("../out/MoneyLock.sol/MoneyLock.json")), code = art.bytecode.object, abi = art.abi.filter((x) => x.type !== "event" && x.type !== "constructor");
const define = { __BYTECODE__: JSON.stringify(code), __OWNER__: JSON.stringify(OWNER), __RPC__: JSON.stringify(RPC), __LOCK_ABI__: JSON.stringify(abi), __FAKE__: String(FAKE), "process.env.NODE_ENV": '"production"' };
const base = { define, bundle: true, target: "es2022", jsxFactory: "h", jsxFragment: "Fragment", legalComments: "none", logLevel: "warning" };
mkdirSync(OUT, { recursive: true }); for (const f of readdirSync(OUT)) if (/\.js$/.test(f)) rmSync(`${OUT}/${f}`);
// The wallet and sealing code is large, so it only loads when someone connects.
await build({ ...base, entryPoints: { app: "src/main.tsx" }, outdir: OUT, format: "esm", splitting: true, minify: true, chunkNames: "part-[hash]", platform: "browser", external: ["node:*", "module", "worker_threads", "fs", "path", "url", "os", "crypto"] });
await build({ ...base, entryPoints: ["src/launch.tsx"], outfile: `${OUT}/launch.js`, format: "iife", minifySyntax: true, minifyWhitespace: true });

copyFileSync(createRequire(import.meta.url).resolve("@zama-fhe/sdk/encrypt.worker.js"), `${OUT}/encrypt.worker.js`);
const font = readFileSync("node_modules/@fontsource-variable/radio-canada-big/files/radio-canada-big-latin-wght-normal.woff2").toString("base64");
const css = `@font-face{font-family:"Radio Canada Big Variable";font-weight:400 700;font-display:swap;src:url(data:font/woff2;base64,${font}) format("woff2")}\n` + readFileSync("src/style.css", "utf8");
const ABOUT = "Stop 2am you from spending it all. Pick a weekly limit while you are thinking straight.";
// Only this site's own code may run. It may reach BNB's test network, Zama's sealing service and the Privy sign-in, nothing else.
const ZAMA = "https://relayer.testnet.zama.org https://zama-mpc-testnet-public-efd88e2b.s3.eu-west-1.amazonaws.com https://ethereum-sepolia-rpc.publicnode.com";
const page = (title, script, policy, extra = "") => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; ${policy}; style-src 'self' 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'"><title>${title}</title><meta name="description" content="${ABOUT}"><meta name="referrer" content="strict-origin">${extra}<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="style.css"></head>
<body><div id="root"></div>${script}</body></html>
`;
const files = { "index.html": page("Sundown", '<script type="module" src="app.js"></script>', `script-src 'self' blob: 'wasm-unsafe-eval' ${SCRIPTS}; worker-src 'self' blob:; img-src ${PICS}; frame-src ${FRAMES}; child-src ${FRAMES}; connect-src 'self' blob: data: ${RPC} ${ZAMA} ${CALLS}`, '<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta property="og:type" content="website"><meta property="og:url" content="https://thesundown.vercel.app"><meta property="og:title" content="Sundown"><meta property="og:description" content="Stop 2am you from spending it all"><meta property="og:image" content="https://thesundown.vercel.app/share.png"><meta name="twitter:card" content="summary_large_image">'), "launch.html": page("Launch Sundown", '<script src="launch.js"></script>', `script-src 'self'; connect-src ${RPC}`, '<meta name="robots" content="noindex">'), "style.css": css,
  // Vercel sends these with every page.
  "vercel.json": JSON.stringify({ headers: [{ source: "/(.*)", headers: [["Cross-Origin-Opener-Policy", "same-origin-allow-popups"], ["X-Frame-Options", "DENY"], ["Content-Security-Policy", "frame-ancestors 'none'"], ["X-Content-Type-Options", "nosniff"], ["Referrer-Policy", "strict-origin"], ["Strict-Transport-Security", "max-age=63072000"], ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"]].map(([key, value]) => ({ key, value })) }] }, null, 2) + "\n" };
for (const x of ["favicon.ico", "favicon.svg", "apple-touch-icon.png", "icon-512.png", "share.png"]) copyFileSync("brand/" + x, `${OUT}/${x}`);
for (const [name, text] of Object.entries(files)) writeFileSync(`${OUT}/${name}`, text);
for (const f of readdirSync(OUT)) if (f !== "signin") console.log(f, Math.ceil(statSync(`${OUT}/${f}`).size / 1024) + " KB");
