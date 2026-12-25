import { h, render, Fragment } from "preact";
import { useEffect, useState } from "preact/hooks";
import { Sky } from "./sky";
type Hex = `0x${string}`;
declare const __BYTECODE__: Hex, __OWNER__: string, __RPC__: string;
// Fixed on purpose: this page can do exactly one thing, on one network, from one wallet.
const TOKEN = "0xbD875FBC6048461f703691793049Da082CeF9e78", MIN_WAIT = 60, OWNER = __OWNER__, EXPLORER = "https://testnet.bscscan.com";
const word = (hex: string) => hex.replace("0x", "").toLowerCase().padStart(64, "0"), same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
// The compiled contract, then its two settings: which token it holds, and the shortest wait allowed.
const data = (__BYTECODE__ + word(TOKEN) + word(MIN_WAIT.toString(16))) as Hex;
/** Reads go straight to the public test network, never through the wallet. No outside code is loaded. */
async function rpc(method: string, params: unknown[]): Promise<any> {
  const r = await fetch(__RPC__, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
}
async function receipt(hash: Hex) {
  for (let i = 0; i < 90; i++) { const r = await rpc("eth_getTransactionReceipt", [hash]).catch(() => null); if (r) return r; await new Promise((ok) => setTimeout(ok, 2000)); }
  throw new Error("timeout");
}
const tbnb = (wei: bigint, places: number) => (Number(wei / 10n ** 10n) / 1e8).toFixed(places);
type Eth = { request(a: { method: string; params?: unknown[] }): Promise<any>; on?(e: string, f: () => void): void };
const eth = () => (window as any).ethereum as Eth | undefined;
const words = (e: any) => e?.code === 4001 || /reject|denied/i.test(e?.message ?? "") ? "You said no in your wallet. Nothing was sent." : /insufficient funds/i.test(e?.message ?? "") ? "MetaMask asked for more than this wallet has. In MetaMask, set the gas price to 0.11 and try again." : "That didn't finish. If a transaction link shows below, check it before trying again.";

function Launch() {
  const [who, setWho] = useState<string>(), [chain, setChain] = useState<number>(), [bal, setBal] = useState<bigint>(), [fee, setFee] = useState<bigint>(), [gas, setGas] = useState<{ gas: Hex; gasPrice: Hex }>();
  const [busy, setBusy] = useState(""), [err, setErr] = useState(""), [tx, setTx] = useState<Hex>(), [done, setDone] = useState<string>();
  const read = async () => { const e = eth(); if (!e) return; const [a] = await e.request({ method: "eth_accounts" }); setWho(a); setChain(Number(await e.request({ method: "eth_chainId" }))); if (a) { const [v, g, p] = await Promise.all([rpc("eth_getBalance", [a, "latest"]), rpc("eth_estimateGas", [{ from: a, data }]), rpc("eth_gasPrice", [])]); setBal(BigInt(v)); const lim = BigInt(g) * 11n / 10n, price = BigInt(p) * 11n / 10n; setGas({ gas: `0x${lim.toString(16)}`, gasPrice: `0x${price.toString(16)}` }); setFee(lim * price); } };
  useEffect(() => { read().catch(() => {}); eth()?.on?.("accountsChanged", () => location.reload()); eth()?.on?.("chainChanged", () => location.reload()); }, []);
  const go = (label: string, f: () => Promise<void>) => async () => { if (busy) return; setErr(""); setBusy(label); try { await f(); } catch (e) { setErr(words(e)); } setBusy(""); };
  const connect = go("Waiting for your wallet…", async () => { await eth()!.request({ method: "eth_requestAccounts" }); await read(); });
  const swap = go("Waiting for your wallet…", async () => { const e = eth()!; try { await e.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x61" }] }); } catch (x: any) { if (x?.code !== 4902) throw x; await e.request({ method: "wallet_addEthereumChain", params: [{ chainId: "0x61", chainName: "BNB Smart Chain Testnet", nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 }, rpcUrls: [__RPC__], blockExplorerUrls: [EXPLORER] }] }); } await read(); });
  const launch = go("Launching…", async () => {
    if (Number(await eth()!.request({ method: "eth_chainId" })) !== 97) { await read(); throw new Error("wrong network"); }
    const hash: Hex = await eth()!.request({ method: "eth_sendTransaction", params: [{ from: who, data, value: "0x0", type: "0x0", ...gas }] }); setTx(hash);
    const r = await receipt(hash); if (r.status !== "0x1" || !r.contractAddress) throw new Error("reverted");
    // Read both settings back before calling it a success. The two codes are token() and minWait().
    const at = (sel: string) => rpc("eth_call", [{ to: r.contractAddress, data: sel }, "latest"]), [t, m] = await Promise.all([at("0xfc0c546a"), at("0x7deb9aeb")]);
    if (!same(word(t), word(TOKEN)) || Number(m) !== MIN_WAIT) throw new Error("mismatch"); setDone(r.contractAddress);
  });
  const wrong = who && !same(who, OWNER), poor = bal !== undefined && fee !== undefined && bal < fee;
  const E = err && <p class="err" role="alert">{err}</p>;
  return <div class="app"><div class="scene"><Sky level={done ? 1 : 0.42} label="A sun over the sea" /><div class="said"><div class="brand">Sundown</div><span class="under" style="font-size:26px;margin-top:24px">{done ? "It's up." : "Before sunrise"}</span></div></div>
    <main class="panel"><div class="in">
      {done ? <><h1>Sundown is on the test network</h1><p class="soft">This is the public contract address. It is safe to share.</p><p class="t" style="font-weight:600;font-size:19px;overflow-wrap:anywhere" id="addr">{done}</p><div class="row"><button class="btn" onClick={() => navigator.clipboard.writeText(done).then(() => setErr(""), () => setErr("Copying was blocked. Select the address and copy it."))}>Copy address</button><a class="link" href={`${EXPLORER}/address/${done}`} target="_blank" rel="noreferrer">See it on BscScan</a></div>{E}</>
      : <><h1>Launch the contract</h1><p class="soft">One approval in MetaMask. It puts the Sundown contract on BNB's test network. It can't move any coins; you only pay the network fee in free test BNB.</p>
        {!eth() ? <p class="err">MetaMask isn't in this browser. Open this page in your Hackathon Chrome profile on your laptop.</p>
        : !who ? <><div class="row"><button class="btn" onClick={connect}>{busy || "Connect MetaMask"}</button></div>{E}</>
        : wrong ? <p class="err">This is {who.slice(0, 6)}…{who.slice(-4)}. Switch MetaMask to your hackathon account, {OWNER.slice(0, 6)}…{OWNER.slice(-4)}.</p>
        : chain !== 97 ? <><p>MetaMask is on a different network.</p><div class="row"><button class="btn" onClick={swap}>{busy || "Switch to BNB test network"}</button></div>{E}</>
        : <><dl class="dl"><div><dt>Wallet</dt><dd>{who.slice(0, 6)}…{who.slice(-4)}</dd></div><div><dt>Network</dt><dd>BNB test network</dd></div><div><dt>Coins sent</dt><dd>0</dd></div><div><dt>Fee, at most</dt><dd>{fee === undefined ? "Checking…" : `${tbnb(fee, 5)} tBNB`}</dd></div><div><dt>You have</dt><dd>{bal === undefined ? "Checking…" : `${tbnb(bal, 4)} tBNB`}</dd></div></dl>
          {poor ? <><p class="err">You need a little more tBNB first. 0.01 is plenty.</p><div class="row"><button class="btn line" onClick={go("Checking…", read)}>{busy || "Check again"}</button></div></> : <div class="row"><button class="btn" aria-disabled={!!busy || fee === undefined} onClick={launch}>{busy || "Launch Sundown"}</button></div>}
          {tx && !err && <p class="soft small">Sent. Waiting for the network to confirm. Keep this page open.</p>}{tx && err && <a class="link" href={`${EXPLORER}/tx/${tx}`} target="_blank" rel="noreferrer">Check the transaction</a>}{E}</>}</>}
    </div></main></div>;
}
render(<Launch />, document.getElementById("root")!);
