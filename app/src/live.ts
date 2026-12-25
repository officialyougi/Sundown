// The real thing: talks to the Sundown contract on BNB's test network. It has the same shape as the practice engine,
// so every screen works with either. Rules live in the contract; nothing here can loosen them.
import { createPublicClient, createWalletClient, custom, decodeErrorResult, encodeFunctionData, http, parseAbi, parseAbiItem, zeroAddress, type Address, type Hex } from "viem";
import { bscTestnet } from "viem/chains";
import { ZamaSDK, memoryStorage } from "@zama-fhe/sdk"; import { web } from "@zama-fhe/sdk/web"; import { createConfig } from "@zama-fhe/sdk/viem"; import { bscTestnet as fhe } from "@zama-fhe/sdk/chains";
import { DAY, RuleError, USE_WITHIN, type Change, type Entry, type Payee, type Pending, type Plan, type Setup } from "./engine"; import { LOCK_ABI } from "./abi"; import { DOORWORDS } from "./signin/door";

declare const __RPC__: string, __FAKE__: boolean;
export const LOCK = "0x986dE86a32faC8D8B2B96a908f6935D986BfaF07".toLowerCase() as Address, TOKEN = "0xbD875FBC6048461f703691793049Da082CeF9e78" as Address, OPEN = "0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc" as Address;
const T = parseAbi(["function mint(address,uint256)", "function approve(address,uint256) returns (bool)", "function allowance(address,address) view returns (uint256)", "function balanceOf(address) view returns (uint256)", "function wrap(address,uint256) returns (bytes32)", "function setOperator(address,uint48)", "function isOperator(address,address) view returns (bool)", "function confidentialBalanceOf(address) view returns (bytes32)"]);
const UNIT = 10_000n, ZERO = "0x" + "0".repeat(64), KIND: Record<Change, number> = { limit: 0, waits: 1, friend: 2, close: 3 }, WINDOW = 7;
const OP = "0x49628fd1471006c1482da88028e9ce4dbb080b815c9b0344d39e5a8e6ec1419f"; // UserOperationEvent
const MINE = -1, ADDED = parseAbiItem("event PayeeAdded(address indexed owner, address indexed payee, uint64 readyAt)");
/** What an email user reads while they wait. Wallet users get the exact step, because they have to approve it. */
const PLAIN: [RegExp, string][] = [[/turn on your rules/, "Turning on your rules"], [/take your deposit|put the money in/, "Locking your money"], [/get your dollars|seal them/, "Bringing in your money"], [/ask to pay/, "Asking your lock"], [/add someone new/, "Adding them"], [/remove them/, "Removing them"], [/^Sealing/, "Hiding the amount from everyone else"], [/^Checking/, "Checking your rules"], [/^Waiting for BNB/, "Almost there"], [/^Getting your money/, "Getting the lock ready"], [/^Opening/, "Updating your numbers"], [/Approve in your wallet/, "Saving your change"]];
const MOST = 10_000_000n * UNIT; // $100,000, the most a new lock can ask for
type Eth = { request(a: { method: string; params?: unknown[] }): Promise<any>; on?(e: string, f: () => void): void; pay?(to: string, data: string, gas: string): Promise<string>; who?: string };
const secs = (d: number) => Math.round(d * 86400), low = (a: string) => a.toLowerCase(), low0 = (a: string) => low(a) === zeroAddress;
/** Names, the note and the list of people stay on this device. Amounts are never stored. */
type Notes = { names: Record<string, string>; people: string[]; note: string; friend: string; setAt: number; plan: number; history: { at: number; to: string; sealed: Hex }[] };
const blank = (): Notes => ({ names: {}, people: [], note: "", friend: "", setAt: 0, plan: 0, history: [] });

const WORDS: Record<string, string> = {
  PlanAlreadyActive: "Your lock is already running.", NoActivePlan: "There is no lock on this wallet.", WaitOutOfRange: "Waits can be 6 hours to 30 days.", InvalidAddress: "That address can't be used here.", TooManyPayees: "Start with up to five people.",
  PayeeAlreadyAdded: "That address is already on your list.", PayeeNotFound: "Add this person first.", PayeeNotReady: "This person is still waiting.", PayeeAlreadyReady: "Too late to refuse. The wait is over.", NothingPending: "Nothing is waiting.", StillWaiting: "The wait is not over yet.",
  ChangeExpired: "This approval expired. Ask again.", AlreadyExtended: "You already asked for more time.", TooLate: "Too late. The wait is over.", CloseCannotBeRefused: "You can ask for more time, not refuse.", NotTheFriend: "This wallet isn't the friend on that lock.", UntrustedHandle: "The token gave an unexpected answer. Nothing moved." };
const findData = (e: any): Hex | undefined => { for (let x = e, i = 0; x && i < 8; x = x.cause, i++) { const d = typeof x.data === "string" ? x.data : x.data?.data; if (typeof d === "string" && /^0x[0-9a-f]{8}/i.test(d)) return d as Hex; } };
export function explain(e: any): string {
  if (new URLSearchParams(location.search).has("why")) { const m: string[] = []; for (let x = e, i = 0; x && i < 6; x = x.cause, i++) m.push(`${x.name ?? ""} ${x.code ?? ""} ${String(x.message ?? x).slice(0, 500)}`); return m.join(" < "); }
  if (e instanceof RuleError) return e.message; if (e?.signin) return DOORWORDS;
  const text = [e?.message, e?.shortMessage, e?.details, e?.cause?.message, e?.cause?.cause?.message].join(" ");
  for (let x = e, i = 0; x && i < 8; x = x.cause, i++) if (x.code === 4001) return "You said no in your wallet. Nothing happened.";
  if (/user rejected|user denied|rejected the request/i.test(text)) return "You said no in your wallet. Nothing happened.";
  const d = findData(e); if (d) { try { const n = decodeErrorResult({ abi: LOCK_ABI, data: d }).errorName; if (WORDS[n]) return WORDS[n]; } catch { /* not one of ours */ } }
  if (/insufficient funds/i.test(text)) return "This wallet needs a little more tBNB for the network fee.";
  if (/relayer|decrypt|encrypt|key/i.test(text)) return "Zama's sealing service didn't answer. Wait a minute and try again.";
  return "That didn't go through. Check your connection and try again.";
}

export class Live {
  readonly live = true as const;
  plan: Plan | null = null; wallet = 0; gas = 0n; free = false; who = ""; opened = false; refresh: () => void = () => {}; say: (s: string) => void = () => {};
  /** Email wallets never show a second window, so don't tell people to look for one. */
  private quiet = false; private preparing: Promise<void> | null = null;
  private step(s: string) { if (!this.quiet) this.say(this.free ? PLAIN.find(([k]) => k.test(s))?.[1] ?? s : s); }
  private pub = createPublicClient({ chain: bscTestnet, transport: http(__RPC__) }); private sdk!: ZamaSDK; private wal!: ReturnType<typeof createWalletClient>;
  private notes = blank(); private spentBy: { day: number; cents: number }[] = []; private asked = new Map<string, number>(); private seen = new Map<string, bigint>(); private shift = 0; private planLive = false;
  private constructor(readonly me: Address, private eth: Eth) { this.free = !!eth.pay; this.who = eth.who ?? ""; }
  get now() { return Date.now() + this.shift; }

  static async connect(eth: Eth): Promise<Live> {
    const [a] = await eth.request({ method: "eth_requestAccounts" }) as Address[]; if (!a) throw new RuleError("Your wallet didn't share an account.");
    const l = new Live(low(a) as Address, eth); await l.network();
    l.wal = createWalletClient({ account: l.me, chain: bscTestnet, transport: custom(eth as any) });
    l.sdk = new ZamaSDK(createConfig({ chains: [{ ...fhe, network: __RPC__ }], publicClient: l.pub as any, walletClient: l.wal as any, ethereum: eth as any, relayers: { [fhe.id]: web() }, storage: memoryStorage, transportKeyPairTTL: 86400, permitTTL: 1 } as any));
    l.load(); await l.read(); return l;
  }
  private async network() {
    if (Number(await this.eth.request({ method: "eth_chainId" })) === 97) return;
    try { await this.eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x61" }] }); }
    catch (e: any) { if (e?.code === 4001) throw e; await this.eth.request({ method: "wallet_addEthereumChain", params: [{ chainId: "0x61", chainName: "BNB Smart Chain Testnet", nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 }, rpcUrls: [__RPC__], blockExplorerUrls: ["https://testnet.bscscan.com"] }] }); }
    if (Number(await this.eth.request({ method: "eth_chainId" })) !== 97) throw new RuleError("Switch your wallet to BNB Smart Chain Testnet.");
  }
  private load() { try { const n = JSON.parse(localStorage.getItem("sundown:" + this.me) ?? "null"); if (n && Array.isArray(n.people) && Array.isArray(n.history) && typeof n.names === "object") this.notes = { ...blank(), ...n }; } catch { /* start fresh */ } }
  private keep() { try { localStorage.setItem("sundown:" + this.me, JSON.stringify(this.notes)); } catch { /* private window: names last until the tab closes */ } }
  nameOf(a: string) { const k = low(a); return k === this.me ? "My balance" : (this.notes.names[k] ?? a.slice(0, 6) + "…" + a.slice(-4)); }

  // ---- reading
  private view(fn: string, args: unknown[]): Promise<any> { return this.pub.readContract({ address: LOCK, abi: LOCK_ABI, functionName: fn, args } as any); }
  private pv: any; private qv: any; private dv: any[] = []; private wv: Hex = ZERO as Hex; private ready: Record<string, number> = {};
  /** Everything public, plus sealed values we can't read yet. */
  async read() {
    const [p, q, d, w, g, b] = await Promise.all([this.view("planOf", [this.me]), this.view("pendingOf", [this.me]), this.view("daysOf", [this.me]), this.pub.readContract({ address: TOKEN, abi: T, functionName: "confidentialBalanceOf", args: [this.me] }), this.pub.getBalance({ address: this.me }), this.pub.getBlock()]);
    this.pv = p; this.qv = q; this.dv = [...d]; this.wv = w; this.gas = g; this.shift = Number(b.timestamp) * 1000 - Date.now(); if (Math.abs(this.shift) < 15000) this.shift = 0;
    this.planLive = p.active; const id = Number(p.id);
    if (p.active && this.notes.plan !== id) { if (this.notes.plan !== MINE) { this.notes.people = await this.find(); this.notes.history = []; } this.notes.plan = id; this.notes.setAt ||= this.now; this.keep(); }
    if (p.active && !this.notes.people.includes(this.me)) this.notes.people = [this.me, ...this.notes.people]; // only shows if the contract agrees
    this.ready = {}; if (p.active) await Promise.all(this.notes.people.map(async (a) => { this.ready[a] = Number(await this.view("payeeReadyAt", [this.me, a])) * 1000; }));
    if (!this.opened || !this.sealed().length) this.build(); // otherwise keep the old numbers on screen until the new ones are open
  }
  /** On a new device: people added in the last day or so. Older ones come back when their address is typed in again. */
  private async find(): Promise<string[]> {
    try { const n = await this.pub.getBlockNumber(), l = (await Promise.all(Array.from({ length: 20 }, (_, i) => this.pub.getLogs({ address: LOCK, event: ADDED, args: { owner: this.me }, fromBlock: n - BigInt(i + 1) * 9000n + 1n, toBlock: n - BigInt(i) * 9000n }).catch(() => [])))).flat(); return [...new Set(l.map((x) => low(x.args.payee!)))]; } catch { return []; }
  }
  get hasPlan() { return this.planLive; }
  /** Sealed values this screen needs that haven't been opened. */
  private sealed(): { encryptedValue: Hex; contractAddress: Address }[] {
    const v: [Hex, Address][] = [[this.wv, TOKEN]]; if (this.planLive) { v.push([this.pv.limit, LOCK], [this.pv.balance, LOCK], [this.pv.refusals, LOCK]); for (const x of this.live7()) v.push([x.spent, LOCK]); if (this.qv.limitAt) v.push([this.qv.limit, LOCK]); for (const x of this.notes.history.slice(0, 8)) v.push([x.sealed, LOCK]); }
    const done = new Set<string>(); return v.filter(([x]) => x && x !== ZERO && !this.seen.has(x) && !done.has(x) && done.add(x)).map(([encryptedValue, contractAddress]) => ({ encryptedValue, contractAddress }));
  }
  private live7() { const t = Math.floor(this.now / DAY); return this.dv.filter((x) => x.spent !== ZERO && Number(x.number) + WINDOW > t); }
  /** Asks the wallet for one signature, then Zama's network opens the owner's own numbers, for this tab only. */
  async open() {
    const want = this.sealed();
    if (want.length) { this.step(this.opened || this.free ? "Opening your sealed numbers" : "Sign in your wallet to open your own numbers. It's free and moves nothing.");
      if (!this.opened && !__FAKE__) await this.sdk.permits.grantPermit([LOCK, TOKEN]);
      this.step("Opening your sealed numbers");
      let r: Record<string, unknown> = {};
      if (__FAKE__) r = Object.fromEntries(want.map((x) => [x.encryptedValue, (window as any).__clear(x.encryptedValue, this.pv, this.qv, this.wv)]));
      else for (let i = 0; ; i++) try { r = await this.sdk.decryption.decryptValues(want as any) as any; break; } catch (e) { if (i >= 5 || /reject|denied/i.test(String((e as any)?.message))) throw e; await new Promise((ok) => setTimeout(ok, 4000)); } // a fresh value takes a few seconds to reach Zama's network
      for (const x of want) { const k = Object.keys(r).find((y) => low(y) === low(x.encryptedValue)); const c = k ? r[k] : undefined; if (typeof c !== "bigint" && typeof c !== "number") throw new Error("decrypt: missing value"); this.seen.set(x.encryptedValue, BigInt(c)); } }
    this.opened = true; this.build();
  }
  private cents(x: Hex) { return x === ZERO || !x ? 0 : Number((this.seen.get(x) ?? 0n) / UNIT); }
  private build() {
    this.wallet = this.cents(this.wv); if (!this.planLive || !this.opened) { this.plan = null; return; }
    const p = this.pv, q = this.qv, n = this.notes, back = (at: bigint, w: number): { at: number; since: number } => ({ at: Number(at) * 1000, since: Number(at) * 1000 - w * DAY }), cw = Number(p.changeWait) / 86400, pending: Partial<Record<Change, Pending>> = {};
    if (q.limitAt) { const limit = this.cents(q.limit); if (limit > this.cents(p.limit)) pending.limit = { ...back(q.limitAt, cw), limit }; } // a lower limit already applied, so its leftover wait means nothing
    if (q.waitsAt) pending.waits = { ...back(q.waitsAt, cw), payeeWait: Number(q.payeeWait) / 86400, changeWait: Number(q.changeWait) / 86400 };
    if (q.friendAt) pending.friend = { ...back(q.friendAt, cw), friend: low0(q.friend) ? "" : this.nameOf(q.friend) };
    if (q.closeAt) pending.close = { ...back(q.closeAt, q.closeExtended ? cw * 2 : cw), extended: q.closeExtended };
    this.spentBy = this.live7().map((x) => ({ day: Number(x.number), cents: this.cents(x.spent) }));
    const payees: Payee[] = n.people.filter((a) => this.ready[a]).map((a) => ({ id: a, addr: a, name: this.nameOf(a), readyAt: this.ready[a], own: a === this.me }));
    this.plan = { limit: this.cents(p.limit), balance: this.cents(p.balance), payeeWait: Number(p.payeeWait) / 86400, changeWait: cw, friend: low0(p.friend) ? "" : (n.friend || this.nameOf(p.friend)), note: n.note, setAt: n.setAt, payees, pending, refusals: Number(this.seen.get(p.refusals) ?? 0n),
      history: n.history.map((x): Entry => ({ at: x.at, payeeId: x.to, name: this.nameOf(x.to), sent: this.cents(x.sealed), asked: this.asked.get(x.sealed) ?? this.cents(x.sealed) })) };
  }
  get friendAddr(): string { return this.pv && !low0(this.pv.friend) ? this.pv.friend : ""; }
  spent() { return this.spentBy.reduce((s, x) => s + x.cents, 0); }
  allowance() { return Math.max(0, this.plan!.limit - this.spent()); }
  left() { return Math.min(this.allowance(), this.plan!.balance); }
  nextReturn() { const v = this.spentBy.filter((x) => x.cents > 0).sort((a, b) => a.day - b.day)[0]; return v ? { at: (v.day + WINDOW) * DAY, amount: v.cents } : null; }
  state(c: Change): "none" | "waiting" | "ready" | "expired" { const q = this.plan?.pending[c]; return !q ? "none" : this.now < q.at ? "waiting" : this.now > q.at + USE_WITHIN ? "expired" : "ready"; }

  // ---- writing
  private async send(to: Address, abi: any, functionName: string, args: unknown[], why: string) {
    await this.network(); const [a] = await this.eth.request({ method: "eth_accounts" }) as string[]; if (!a || low(a) !== this.me) throw new RuleError("Your wallet switched accounts. Reload the page.");
    this.step("Checking the rules"); const data = encodeFunctionData({ abi, functionName, args } as any), gas = await this.pub.estimateGas({ account: this.me, to, data });
    if (this.free) return this.sent(await this.onUs(to, data, gas * 13n / 10n, why)); const price = await this.pub.getGasPrice(), gasPrice = price * 11n / 10n, limit = gas * 12n / 10n;
    if (await this.pub.getBalance({ address: this.me }) < limit * gasPrice) throw new Error("insufficient funds");
    this.step(why); const hash = await this.wal.sendTransaction({ account: this.me, chain: bscTestnet, to, data, gas: limit, gasPrice, type: "legacy" } as any); return this.sent(hash);
  }
  /** We pay the network fee. If that fails we never send it again by ourselves, because the first one might still arrive. */
  private async onUs(to: Address, data: Hex, gas: bigint, why: string): Promise<Hex> {
    this.step(why); let h = ""; try { h = await this.eth.pay!(to, data, "0x" + gas.toString(16)); } catch (e: any) { if (e?.code === 4001) throw e; console.warn("Sundown:", e?.message ?? e); }
    if (/^0x[0-9a-f]{64}$/i.test(h)) return h as Hex; this.free = false; await this.read().catch(() => {}); throw new RuleError("We couldn't cover the fee this time. Check your amounts, then try again.");
  }
  private async sent(hash: Hex) {
    this.step("Waiting for BNB Chain"); const r = await this.pub.waitForTransactionReceipt({ hash, timeout: 120_000 }); // When we pay, the outer transaction can succeed while the step inside it fails. This event says which.
    const inside = r.logs.find((l) => l.topics[0] === OP && low(l.topics[2] ?? "").endsWith(this.me.slice(2)));
    if (r.status !== "success" || (inside && BigInt("0x" + inside.data.slice(66, 130)) !== 1n)) throw new RuleError("BNB Chain refused this. Nothing moved.");
  }
  private lock(fn: string, args: unknown[], why: string) { return this.send(LOCK, LOCK_ABI, fn, args, why); }
  private async seal(c: number): Promise<[Hex, Hex]> {
    if (!Number.isSafeInteger(c) || c <= 0) throw new RuleError("Enter an amount above zero."); this.step("Sealing the amount on this device. The first time takes a little longer.");
    const e: any = await this.sdk.encrypt({ values: [{ value: BigInt(c) * UNIT, type: "euint64" }], contractAddress: LOCK, userAddress: this.me } as any); return [e.encryptedValues[0], e.inputProof];
  }
  private async after() { await this.read(); await this.open(); this.refresh(); }
  /** Brings in exactly what someone wants to lock, as test dollars. Picks up where it stopped if the page closed halfway. */
  private async bring(c: number) {
    const want = BigInt(c) * UNIT, get = (f: any, args: any): Promise<bigint> => this.pub.readContract({ address: OPEN, abi: T, functionName: f, args } as any) as any, have = await get("balanceOf", [this.me]);
    if (have < want) await this.send(OPEN, T, "mint", [this.me, want - have], "Approve in your wallet: get your dollars");
    if (await get("allowance", [this.me, TOKEN]) < want) await this.send(OPEN, T, "approve", [TOKEN, this.free ? MOST : want], "Approve in your wallet: let the token seal them");
    await this.send(TOKEN, T, "wrap", [this.me, want], "Approve in your wallet: seal them"); await this.read(); this.wallet += c;
  }
  /** Email wallets do the two plain permissions while the person is still choosing, so locking is quicker. No money moves here. */
  prepare(): Promise<void> {
    if (!this.free || this.planLive) return Promise.resolve(); if (this.preparing) return this.preparing; this.quiet = true;
    return this.preparing = (async () => {
      if (await this.pub.readContract({ address: OPEN, abi: T, functionName: "allowance", args: [this.me, TOKEN] }) < MOST / 2n) await this.send(OPEN, T, "approve", [TOKEN, MOST], "");
      await this.allow("");
    })().catch(() => { /* locking does these itself if they are missing */ }).finally(() => { this.quiet = false; this.preparing = null; });
  }
  private async allow(n: string) { if (!await this.pub.readContract({ address: TOKEN, abi: T, functionName: "isOperator", args: [this.me, LOCK] })) await this.send(TOKEN, T, "setOperator", [LOCK, Math.floor(this.now / 1000) + 3600], n + "Approve in your wallet: let Sundown take your deposit, for one hour"); }
  async start(s: Setup & { friendAddr?: string }) {
    if (this.preparing) { const job = this.preparing; this.quiet = false; this.step("Getting your money ready"); await job; }
    if (s.deposit > this.wallet) await this.bring(s.deposit - this.wallet);
    if (!this.planLive) { const [v, proof] = await this.seal(s.limit), people = s.payees.map((x) => low(x.addr)); if (new Set(people).size !== people.length) throw new RuleError("Two people have the same address.");
      const old = this.notes; this.notes = { ...blank(), names: { ...old.names, ...Object.fromEntries(s.payees.map((x) => [low(x.addr), x.name])) }, people, note: s.note.trim(), friend: s.friend.trim(), setAt: this.now, plan: MINE }; this.keep(); // saved first, so closing the page halfway loses nothing
      await this.lock("startPlan", [v, proof, secs(s.payeeWait), secs(s.changeWait), s.friendAddr || zeroAddress, people], "1 of 3. Approve in your wallet: turn on your rules");
      await this.read(); }
    await this.deposit(s.deposit, true);
  }
  async deposit(c: number, first = false) {
    if (c > this.wallet) await this.bring(c - this.wallet); const n = first ? ["2 of 3. ", "3 of 3. "] : ["", ""];
    await this.allow(n[0]);
    const before = this.plan?.balance ?? 0, [v, proof] = await this.seal(c); await this.lock("deposit", [v, proof], n[1] + "Approve in your wallet: put the money in"); await this.after();
    if (this.plan!.balance - before !== c) throw new RuleError("The deposit didn't arrive. Nothing moved.");
  }
  async pay(id: string, asked: number): Promise<Entry> {
    const [v, proof] = await this.seal(asked); await this.lock("pay", [id, v, proof], "Approve in your wallet: ask to pay"); await this.read();
    const sealed = this.pv.lastSent as Hex; this.asked.set(sealed, asked); this.notes.history = [{ at: this.now, to: id, sealed }, ...this.notes.history].slice(0, 30); this.keep(); await this.open(); this.refresh(); return this.plan!.history[0];
  }
  async addPayee(name: string, addr: string) {
    const a = low(addr) as Address; if (this.notes.people.includes(a) && this.ready[a]) throw new RuleError("That address is already on your list.");
    if (!Number(await this.view("payeeReadyAt", [this.me, a]))) await this.lock("addPayee", [a], "Approve in your wallet: add someone new");
    this.notes.names[a] = name.trim(); this.notes.people = [...new Set([...this.notes.people, a])]; this.keep(); await this.after();
  }
  async removePayee(id: string) { await this.lock("removePayee", [id], "Approve in your wallet: remove them"); this.notes.people = this.notes.people.filter((x) => x !== id); this.keep(); await this.after(); }
  async setLimit(c: number) { const now = c <= this.plan!.limit, [v, proof] = await this.seal(c); await this.lock("setLimit", [v, proof], "Approve in your wallet: change your limit"); await this.after(); return now; }
  async setWaits(p: number, c: number) { const now = p >= this.plan!.payeeWait && c >= this.plan!.changeWait; await this.lock("setWaits", [secs(p), secs(c)], "Approve in your wallet: change your waits"); await this.after(); return now; }
  async setFriend(name: string, addr = "") { const now = !this.plan!.friend; await this.lock("setFriend", [addr || zeroAddress], "Approve in your wallet: change your friend"); if (addr) { this.notes.names[low(addr)] = name.trim(); if (now) this.notes.friend = name.trim(); this.keep(); } await this.after(); return now; }
  async requestClose() { await this.lock("requestClose", [], "Approve in your wallet: ask to take everything out"); await this.after(); }
  async cancel(c: Change) { await this.lock("cancelChange", [KIND[c]], "Approve in your wallet: drop this change"); await this.after(); }
  async apply(c: Change) { await this.lock("applyChange", [KIND[c]], "Approve in your wallet: make this change"); if (c === "friend") { const f = low(this.qv.friend); this.notes.friend = low0(f) ? "" : this.nameOf(f); this.keep(); } await this.after(); }

  // ---- the friend's side, for someone else's lock
  async forOwner(owner: Address, payee?: Address) { const [p, q, r] = await Promise.all([this.view("planOf", [owner]), this.view("pendingOf", [owner]), payee ? this.view("payeeReadyAt", [owner, payee]) : 0n]); return { mine: p.active && low(p.friend) === this.me, changeWait: Number(p.changeWait) / 86400, at: { limit: Number(q.limitAt) * 1000, waits: Number(q.waitsAt) * 1000, friend: Number(q.friendAt) * 1000, close: Number(q.closeAt) * 1000 } as Record<Change, number>, extended: q.closeExtended as boolean, payeeAt: Number(r) * 1000 }; }
  refuseFor(owner: Address, c: Change) { return this.lock("refuseChange", [owner, KIND[c]], "Approve in your wallet: refuse"); }
  refusePayeeFor(owner: Address, payee: Address) { return this.lock("refusePayee", [owner, payee], "Approve in your wallet: refuse"); }
  moreTimeFor(owner: Address) { return this.lock("askForMoreTime", [owner], "Approve in your wallet: ask for more time"); }
}
