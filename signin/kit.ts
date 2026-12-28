// Email, Google and phone wallets, through Privy. This is a big download, so it only loads when somebody asks for it.
// It hands back an ordinary wallet connection, so the rest of the app doesn't care how you got in.
import { createElement as e, useEffect } from "react"; import { createRoot } from "react-dom/client";
import { PrivyProvider, useConnectWallet, useCreateWallet, useLogin, usePrivy, useSendTransaction, useSignMessage, useSignTypedData, useWallets } from "@privy-io/react-auth";
export type Way = { chain: number; rpc: string; color: string; dark: boolean };
export type Eth = { request(a: { method: string; params?: unknown[] }): Promise<any>; on(): void; removeListener(): void; pay?(to: string, data: string, gas: string): Promise<string>; who?: string };
const APP = "cmy2jur6601h20il00q1vowf0"; // public: it only works on our own sites
const CHAINS: Record<number, [string, string, string]> = { 56: ["BNB Smart Chain", "BNB", "https://bscscan.com"], 97: ["BNB Smart Chain Testnet", "tBNB", "https://testnet.bscscan.com"] };
const now: Record<string, any> = {}; let started = false; const ears = new Set<() => void>(), tell = () => ears.forEach((f) => f());
const no = (m: string, code?: number) => Object.assign(new Error(m), { code });

function Bridge() {
  const { ready, authenticated, logout, user } = usePrivy(), { wallets } = useWallets(), { createWallet } = useCreateWallet(), { sendTransaction } = useSendTransaction(), { signTypedData } = useSignTypedData(), { signMessage } = useSignMessage();
  const { login } = useLogin({ onError: (c) => { now.fail?.(c); } }), { connectWallet } = useConnectWallet({ onSuccess: ({ wallet }) => { now.linked?.(wallet); }, onError: (c) => { now.fail?.(c); } });
  useEffect(() => { Object.assign(now, { user, ready, authenticated, logout, wallets, createWallet, login, connectWallet, sendTransaction, signTypedData, signMessage }); tell(); });
  return null;
}
function start(w: Way) {
  if (started) return; started = true; const [name, coin, look] = CHAINS[w.chain], at = document.createElement("div"); document.body.append(at);
  const chain: any = { id: w.chain, name, nativeCurrency: { name: coin, symbol: coin, decimals: 18 }, rpcUrls: { default: { http: [w.rpc] }, privyWalletOverride: { http: [w.rpc] } }, blockExplorers: { default: { name: "BscScan", url: look } } };
  createRoot(at).render(e(PrivyProvider, { appId: APP, config: { defaultChain: chain, supportedChains: [chain], appearance: { theme: w.dark ? "dark" : "light", accentColor: w.color as `#${string}`, walletList: ["detected_ethereum_wallets", "metamask", "binance", "okx_wallet", "bitget_wallet", "wallet_connect"], showWalletLoginFirst: false }, embeddedWallets: { ethereum: { createOnLogin: "all-users" }, showWalletUIs: false } } } as any, e(Bridge)));
}
const until = <T,>(f: () => T | undefined | false | null, ms: number, why: string) => new Promise<T>((ok, bad) => { const look = () => { const v = f(); if (v) { stop(); ok(v); } }, t = setTimeout(() => { stop(); bad(no(why)); }, ms), stop = () => { clearTimeout(t); ears.delete(look); }; ears.add(look); look(); });
const ready = async (w: Way) => { start(w); await until(() => now.ready, 25000, "signin: slow"); };
const gone = (c: string) => /exited|closed|rejected|cancel/i.test(String(c)) ? Object.assign(no("closed", 4001), { closed: true }) : no("signin: " + c);

// Simple questions go to a public node. Anything that signs or pays goes to the person's wallet.
const READS = new Set(["eth_call", "eth_getBalance", "eth_gasPrice", "eth_estimateGas", "eth_getTransactionReceipt", "eth_getTransactionByHash", "eth_getTransactionCount", "eth_blockNumber", "eth_getBlockByNumber", "eth_getCode"]);
const said = (x: any) => /exited|closed|reject|denied|cancel/i.test(String(x?.message ?? x) + String(x?.code)) ? no("User rejected the request.", 4001) : x;
async function wrap(wallet: any, w: Way): Promise<Eth> {
  await wallet.switchChain(w.chain); const own = await wallet.getEthereumProvider(), me = String(wallet.address).toLowerCase(), hex = "0x" + w.chain.toString(16); let id = 0;
  // New wallets are empty, so on the test network we pay the fee. The button they pressed in the app is the approval, so nothing pops up a second time.
  const ours = wallet.walletClientType === "privy", pay = ours && w.chain === 97 ? async (to: string, data: string, gas: string) => { try { return String((await now.sendTransaction({ to, data, chainId: w.chain, gasLimit: gas }, { sponsor: true, address: wallet.address, uiOptions: { showWalletUIs: false } })).hash); } catch (x: any) { throw said(x); } } : undefined;
  return { pay, on() { /* one wallet per sign-in, nothing to follow */ }, removeListener() { /* same */ }, async request({ method, params = [] }) {
    if (method === "eth_accounts" || method === "eth_requestAccounts") return [me];
    if (method === "wallet_switchEthereumChain") { await wallet.switchChain(Number((params[0] as any).chainId)); return null; }
    if (method === "eth_chainId" && wallet.walletClientType === "privy") return hex;
    if (READS.has(method)) { const r = await fetch(w.rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }), credentials: "omit", referrerPolicy: "no-referrer" }), j = await r.json(); if (j.error) throw Object.assign(no(String(j.error.message), j.error.code), { data: j.error.data }); return j.result; }
    // Email wallets live inside our page. The button pressed in the app is the approval, so no second window opens.
    if (ours && method === "personal_sign") { const b = Uint8Array.from(String(params[0]).slice(2).match(/../g) ?? [], (x) => parseInt(x, 16)); return (await now.signMessage({ message: new TextDecoder("utf-8", { fatal: true }).decode(b) }, { address: wallet.address, uiOptions: { showWalletUIs: false } })).signature; }
    if (ours && method === "eth_sendTransaction") { const t = params[0] as any; try { return String((await now.sendTransaction({ to: t.to, data: t.data ?? "0x", value: t.value ?? "0x0", chainId: w.chain, ...(t.gas ? { gasLimit: t.gas } : {}) }, { address: wallet.address, uiOptions: { showWalletUIs: false } })).hash); } catch (x: any) { throw said(x); } }
    if (ours && method === "eth_signTypedData_v4") { const d = typeof params[1] === "string" ? JSON.parse(params[1]) : params[1]; return (await now.signTypedData(d, { address: wallet.address, uiOptions: { showWalletUIs: false } })).signature; }
    try { return await own.request({ method, params }); } catch (x: any) { throw said(x); }
  } };
}
export async function email(w: Way, returning: boolean, open: () => void): Promise<Eth> {
  await ready(w);
  if (returning && !now.authenticated) await until(() => now.authenticated, 25000, "signin: google").catch(() => {});
  if (!now.authenticated) await new Promise<void>((ok, bad) => { const look = () => { if (now.authenticated) { ears.delete(look); now.fail = undefined; ok(); } }; now.fail = (c: string) => { ears.delete(look); now.fail = undefined; bad(gone(c)); }; ears.add(look); open(); now.login({ loginMethods: ["email", "google"] }); });
  const mine = () => now.wallets?.find((x: any) => x.walletClientType === "privy");
  const got = await until(mine, 12000, "none").catch(async () => { try { await now.createWallet(); } catch { /* it may already be on its way */ } return until(mine, 15000, "signin: no wallet"); });
  return Object.assign(await wrap(got, w), { who: now.user?.email?.address ?? now.user?.google?.email ?? "you" });
}
export async function phone(w: Way, open: () => void): Promise<Eth> {
  await ready(w);
  const got = await new Promise<any>((ok, bad) => { now.linked = (x: any) => { now.linked = now.fail = undefined; ok(x); }; now.fail = (c: string) => { now.linked = now.fail = undefined; bad(gone(c)); }; open(); now.connectWallet({ description: "Pick the one you already use. Yours not here? Search for it." }); });
  return wrap(got, w);
}
export async function out(w: Way) { await ready(w); if (now.authenticated) await now.logout(); }
