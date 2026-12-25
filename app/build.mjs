import { build } from "esbuild"; import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const RPC = process.env.RPC || "https://bsc-testnet-rpc.publicnode.com", OWNER = "0xCe67f86B1e51DB9415d00b8bA287bCd57081295A", OUT = process.env.OUT || "../docs";
const code = JSON.parse(readFileSync("../out/MoneyLock.sol/MoneyLock.json")).bytecode.object;
const bundle = async (entry) => (await build({ entryPoints: [entry], define: { __BYTECODE__: JSON.stringify(code), __OWNER__: JSON.stringify(OWNER), __RPC__: JSON.stringify(RPC) }, bundle: true, write: false, format: "iife", target: "es2022", jsxFactory: "h", jsxFragment: "Fragment", legalComments: "none", minifySyntax: true, minifyWhitespace: true })).outputFiles[0].text;
const font = readFileSync("node_modules/@fontsource-variable/radio-canada-big/files/radio-canada-big-latin-wght-normal.woff2").toString("base64");
const css = `@font-face{font-family:"Radio Canada Big Variable";font-weight:400 700;font-display:swap;src:url(data:font/woff2;base64,${font}) format("woff2")}\n` + readFileSync("src/style.css", "utf8");
const ABOUT = "A private money lock. Set a weekly spending limit while you are calm, and be held to it later.";
// Only this site's own files may run. The launch page may also reach one address: the public test network.
const page = (title, js, connect, extra = "") => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src data:; connect-src ${connect}; base-uri 'none'; form-action 'none'"><title>${title}</title><meta name="description" content="${ABOUT}"><meta name="referrer" content="no-referrer">${extra}<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="style.css"></head>
<body><div id="root"></div><script src="${js}"></script></body></html>
`;
const app = await bundle("src/main.tsx"), launch = await bundle("src/launch.tsx");
mkdirSync(OUT, { recursive: true });
const files = { "index.html": page("Sundown", "app.js", "'none'"), "launch.html": page("Launch Sundown", "launch.js", RPC, '<meta name="robots" content="noindex">'), "app.js": app, "launch.js": launch, "style.css": css };
for (const [name, text] of Object.entries(files)) { writeFileSync(`${OUT}/${name}`, text); console.log(name, Math.ceil(text.length / 1024) + " KB"); }
