// Practice engine: the same rules as contracts MoneyLock.sol, in memory, with a clock you can move.
// Amounts are whole cents. Nothing here talks to a blockchain.
export const DAY = 86_400_000;
const WINDOW = 7;
export const USE_WITHIN = 2 * DAY;
export const MAX_WAIT_DAYS = 30;
export type Change = "limit" | "waits" | "friend" | "close";
export interface Payee { id: string; name: string; addr: string; readyAt: number; own?: boolean }
export interface Pending { at: number; limit?: number; payeeWait?: number; changeWait?: number; friend?: string; extended?: boolean; since: number }
export interface Entry { at: number; payeeId: string; name: string; asked: number; sent: number }
export interface Plan {
  limit: number; balance: number; payeeWait: number; changeWait: number; friend: string; note: string; setAt: number;
  payees: Payee[]; pending: Partial<Record<Change, Pending>>; history: Entry[]; refusals: number;
}
export interface Setup { limit: number; deposit: number; payeeWait: number; changeWait: number; friend: string; note: string; payees: { name: string; addr: string; own?: boolean }[] }

export class RuleError extends Error {}
const need = (ok: unknown, msg: string) => { if (!ok) throw new RuleError(msg); };
const cents = (n: number) => need(Number.isSafeInteger(n) && n >= 0, "Enter a valid amount.");
const waitOk = (d: number) => need(Number.isInteger(d) && d >= 1 && d <= MAX_WAIT_DAYS, "Waits can be 1 to 30 days.");
export const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** Strict money parser: "12", "12.5", "1,200.50". Anything else is null. */
export function parseMoney(s: string): number | null {
  const t = s.trim().replace(/^\$/, "");
  if (!/^(\d{1,9}|\d{1,3}(,\d{3}){1,2})(\.\d{0,2})?$/.test(t)) return null;
  const [w, f = ""] = t.replace(/,/g, "").split(".");
  return Number(w) * 100 + Number(f.padEnd(2, "0"));
}

export class Practice {
  plan: Plan | null = null;
  wallet = 100_000;
  private days = new Map<number, number>();
  private nextId = 1;
  now: number;
  constructor(now: number) { this.now = now; }

  private get p(): Plan { need(this.plan, "There is no lock yet."); return this.plan!; }
  private today() { return Math.floor(this.now / DAY); }

  start(s: Setup) {
    need(!this.plan, "Your lock is already running. Change its rules instead.");
    cents(s.limit); cents(s.deposit); waitOk(s.payeeWait); waitOk(s.changeWait);
    need(s.limit > 0, "Set a weekly limit above zero.");
    need(s.deposit <= this.wallet, "Your wallet does not have that much.");
    need(s.payees.length <= 5, "Start with up to five people.");
    const seen = new Set<string>();
    for (const x of s.payees) {
      need(ADDRESS.test(x.addr), `Check the address for ${x.name}.`);
      need(!seen.has(x.addr.toLowerCase()), "Two people have the same address."); seen.add(x.addr.toLowerCase());
    }
    this.plan = {
      limit: s.limit, balance: s.deposit, payeeWait: s.payeeWait, changeWait: s.changeWait, friend: s.friend.trim(), note: s.note.trim(), setAt: this.now,
      payees: s.payees.map((x) => ({ ...x, id: String(this.nextId++), readyAt: this.now })), pending: {}, history: [], refusals: 0,
    };
    this.wallet -= s.deposit;
  }

  deposit(n: number) { cents(n); need(n > 0, "Enter an amount above zero."); need(n <= this.wallet, "Your wallet does not have that much."); this.wallet -= n; this.p.balance += n; }

  spent() { let s = 0; for (const [d, v] of this.days) if (d + WINDOW > this.today()) s += v; return s; }
  allowance() { return Math.max(0, this.p.limit - this.spent()); }
  left() { return Math.min(this.allowance(), this.p.balance); }
  /** When spent money next returns to the allowance. */
  nextReturn(): { at: number; amount: number } | null {
    const live = [...this.days].filter(([d, v]) => v > 0 && d + WINDOW > this.today()).sort((a, b) => a[0] - b[0]);
    return live.length ? { at: (live[0][0] + WINDOW) * DAY, amount: live[0][1] } : null;
  }

  pay(id: string, asked: number): Entry {
    cents(asked); need(asked > 0, "Enter an amount above zero.");
    const who = this.p.payees.find((x) => x.id === id);
    need(who, "Add this person first.");
    need(this.now >= who!.readyAt, `${who!.name} is still waiting.`);
    const ok = asked <= this.allowance() && asked <= this.p.balance;
    const sent = ok ? asked : 0;
    this.p.balance -= sent;
    if (who!.own) this.wallet += sent;
    this.days.set(this.today(), (this.days.get(this.today()) ?? 0) + sent);
    if (!ok) this.p.refusals++;
    const e = { at: this.now, payeeId: id, name: who!.name, asked, sent };
    this.p.history.unshift(e);
    return e;
  }

  addPayee(name: string, addr: string) {
    need(name.trim(), "Give them a name you will recognise.");
    need(ADDRESS.test(addr), "That address is not complete. It starts with 0x and has 42 characters.");
    need(!this.p.payees.some((x) => x.addr.toLowerCase() === addr.toLowerCase()), "That address is already on your list.");
    const x = { id: String(this.nextId++), name: name.trim(), addr, readyAt: this.now + this.p.payeeWait * DAY };
    this.p.payees.push(x); return x;
  }
  removePayee(id: string) { this.p.payees = this.p.payees.filter((x) => x.id !== id); }

  private wait(extra: Omit<Pending, "at" | "since">): Pending { return { ...extra, since: this.now, at: this.now + this.p.changeWait * DAY }; }
  /** Lower applies now, higher waits. Returns true if it applied in full. */
  setLimit(n: number) {
    cents(n); need(n > 0, "Set a weekly limit above zero.");
    if (n <= this.p.limit) { this.p.limit = n; delete this.p.pending.limit; return true; }
    this.p.pending.limit = this.wait({ limit: n }); return false;
  }
  setWaits(payeeWait: number, changeWait: number) {
    waitOk(payeeWait); waitOk(changeWait);
    if (payeeWait >= this.p.payeeWait && changeWait >= this.p.changeWait) { Object.assign(this.p, { payeeWait, changeWait }); delete this.p.pending.waits; return true; }
    this.p.pending.waits = this.wait({ payeeWait, changeWait }); return false;
  }
  setFriend(name: string) {
    if (!this.p.friend) { this.p.friend = name.trim(); return true; }
    this.p.pending.friend = this.wait({ friend: name.trim() }); return false;
  }
  requestClose() { this.p.pending.close = this.wait({}); }
  cancel(c: Change) { need(this.p.pending[c], "Nothing is waiting."); delete this.p.pending[c]; }
  state(c: Change): "none" | "waiting" | "ready" | "expired" {
    const q = this.p.pending[c]; if (!q) return "none";
    return this.now < q.at ? "waiting" : this.now > q.at + USE_WITHIN ? "expired" : "ready";
  }
  apply(c: Change) {
    const st = this.state(c);
    need(st !== "none", "Nothing is waiting."); need(st !== "waiting", "The wait is not over yet."); need(st !== "expired", "This approval expired. Ask again.");
    const q = this.p.pending[c]!; delete this.p.pending[c];
    if (c === "limit") this.p.limit = q.limit!;
    else if (c === "waits") Object.assign(this.p, { payeeWait: q.payeeWait, changeWait: q.changeWait });
    else if (c === "friend") this.p.friend = q.friend!;
    else { this.wallet += this.p.balance; this.plan = null; } // days are kept, as in the contract
  }

  friendRefusePayee(id: string) { need(this.p.friend, "No friend set."); const x = this.p.payees.find((y) => y.id === id); need(x && this.now < x.readyAt, "Too late to refuse. The wait is over."); this.removePayee(id); }
  friendRefuse(c: Change) { need(this.p.friend, "No friend set."); need(c !== "close", "You can ask for more time, not refuse."); this.cancel(c); }
  friendMoreTime() {
    const q = this.p.pending.close; need(this.p.friend && q, "Nothing is waiting."); need(this.now < q!.at, "Too late. The wait is over."); need(!q!.extended, "You already asked for more time.");
    q!.extended = true; q!.at += this.p.changeWait * DAY;
  }
}
