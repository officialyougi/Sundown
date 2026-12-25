import { h, render, Fragment, type ComponentChildren as Kids } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Practice, DAY, parseMoney, ADDRESS, RuleError, type Change, type Entry, type Setup } from "./engine";
import { Sky } from "./sky"; import { Landing } from "./landing"; import type { Live } from "./live"; import { byEmail, enter, leave, returning, type Look } from "./signin/door";
declare const __RPC__: string;
const DOOR: Look = { chain: 97, rpc: __RPC__, color: "#d8341b", dark: false, email: true, title: "Let's get you in", line: "Pick one. It takes about a minute." };

const NAME = "Sundown";
const usd = (c: number) => "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const day = (t: number) => new Date(t).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const shortDay = (t: number) => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const clock = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const many = (n: number, w: string) => (n === 1 ? `1 ${w}` : `${n} ${w}s`);
const days = (n: number) => { const m = Math.round(n * 1440); return m >= 1440 && m % 1440 === 0 ? many(m / 1440, "day") : m >= 60 && m % 60 === 0 ? many(m / 60, "hour") : many(m, "minute"); };
const until = (ms: number) => { const m = Math.max(1, Math.ceil(ms / 60000)), d = Math.floor(m / 1440), hr = Math.floor((m % 1440) / 60); return d ? many(d, "day") + (hr ? ` ${hr} h` : "") : hr ? m % 60 ? `${hr} h ${m % 60} min` : many(hr, "hour") : `${m} min`; };
const cut = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);
const newAddr = () => "0x" + [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, "0")).join("");
const YOU = newAddr(), FRIEND = newAddr();

type Screen = "money" | "start" | "setup" | "home" | "pay" | "sent" | "no" | "people" | "rules" | "account";
type Eyes = "you" | "friend" | "anyone";
let eng: Practice | Live = new Practice(Date.now());
const live = () => ("live" in eng ? eng : null);
const FRIEND_LINK = /^#friend=(0x[0-9a-f]{40})(?:&new=(0x[0-9a-f]{40}))?$/i;
const linkFor = (payee = "") => { const l = live(); return l ? `${location.origin}${location.pathname}#friend=${l.me}${payee ? `&new=${payee}` : ""}` : ""; };

const EXAMPLE = (): Setup => ({ limit: 10000, deposit: 50000, payeeWait: 2, changeWait: 3, friend: "Maya", note: "You said this was the last month. Close the phone, drink some water, go to bed.", payees: [{ name: "My balance", addr: YOU, own: true }, { name: "Rent", addr: newAddr() }, { name: "Groceries", addr: newAddr() }] });
/** A lock already in use: set four days ago, two ordinary payments, one new person whose wait is over. */
function example() {
  const real = Date.now(), eng2 = new Practice(real - 4 * DAY); eng = eng2; eng2.start(EXAMPLE());
  eng2.addPayee("Lucky Spin", newAddr());
  eng2.now = real - 2 * DAY - 3 * 3600000; eng2.pay("3", 2400);
  eng2.now = real - DAY - 5 * 3600000; eng2.pay("1", 1200); eng2.now = real;
}

function App() {
  const [screen, setScreen] = useState<Screen>("start");
  const [eyes, setEyes] = useState<Eyes>("you");
  const [last, setLast] = useState<Entry | null>(null);
  const [toast, setToast] = useState("");
  const [, bump] = useState(0);
  const redraw = () => bump((n) => n + 1);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), location.search.includes("why") ? 600000 : Math.max(4200, toast.length * 90)); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true }); scrollTo(0, 0); }, [screen, eyes]);
  const go = (s: Screen) => { setScreen(s); setEyes("you"); };
  const [step, setStep] = useState(""), entering = useRef(false);
  /** Run a rule change. Refused actions explain themselves in plain words. Live ones wait for the wallet and the chain. */
  const act: Ctx["act"] = async (f, done) => {
    if (step) return false;
    try { const r = f(); if (r instanceof Promise) { setStep((s) => s || "One moment"); await r; } setStep(""); if (done) setToast(done); redraw(); return true; }
    catch (e) { setStep(""); const l = live(); if (l) { const m = (await import("./live")).explain(e); if (!(e instanceof RuleError)) console.warn("Sundown:", (e as any)?.shortMessage ?? (e as any)?.message ?? e); setToast(m); redraw(); return false; } if (!(e instanceof RuleError)) { setToast("Something went wrong. Nothing moved."); return false; } setToast(e.message); redraw(); return false; } };
  const connect = async (then?: () => void) => { if (step || entering.current) return; entering.current = true; let eth; try { eth = await enter(DOOR); } catch (e: any) { entering.current = false; if (!e?.closed) setToast((await import("./live")).explain(e)); return; } entering.current = false; setStep(byEmail() ? "Opening Sundown" : "Waiting for your wallet"); try { const m = await import("./live"); try { const l = await m.Live.connect(eth); l.say = setStep; l.refresh = redraw; eng = l; if (then) { then(); return; } await l.open(); const poor = !l.free && !l.wallet && l.gas < 30n * 10n ** 13n; setScreen(l.hasPlan ? "home" : poor ? "money" : "setup"); if (!l.hasPlan && l.free) l.fund().catch(() => { /* asked again when they lock */ }); setEyes("you"); eth.on?.("accountsChanged", () => location.reload()); } catch (e) { setToast(m.explain(e)); } } catch { setToast("The app didn't finish loading. Check your connection and try again."); } finally { setStep(""); redraw(); } };
  useEffect(() => { const t = setInterval(() => live() && redraw(), 5000); if (returning && !FRIEND_LINK.test(location.hash)) connect(); return () => clearInterval(t); }, []);
  const bye = () => { if (live()) leave(DOOR); eng = new Practice(Date.now()); go("start"); redraw(); };
  const x: Ctx = { go, act, setLast, last, connect };
  const link = FRIEND_LINK.exec(location.hash);
  if (link) return <><FriendLive {...x} owner={link[1]} fresh={link[2]} />{step && <Working step={step} />}<div role="status" aria-live="polite">{toast && <div class="toast" key={toast}>{toast}</div>}</div></>;
  const open = !!eng.plan;
  const body = !open ? (screen === "setup" ? <SetupFlow {...x} out={bye} /> : screen === "money" ? <TestMoney {...x} /> : <Start {...x} />)
    : eyes === "friend" ? <FriendEyes {...x} /> : eyes === "anyone" ? <AnyoneEyes />
    : screen === "pay" ? <Pay {...x} /> : screen === "sent" ? <Sent {...x} /> : screen === "no" ? <No {...x} /> : screen === "people" ? <People {...x} /> : screen === "rules" ? <Rules {...x} /> : screen === "account" && live() ? <Account {...x} see={() => setEyes("anyone")} out={bye} /> : <Home {...x} />;
  return <>
    {body}
    {(live() ? !open && screen === "money" || eyes === "anyone" : open || screen === "setup") && <aside class="practice" aria-label={live() ? "Your wallet" : "Example controls"}>
      <span class="word soft">{live() ? open ? "You're looking at your account the way a stranger does" : <>Signed in as {live()!.who || <span class="num">{cut(live()!.me)}</span>}</> : <>Example lock, no wallet connected{open && `. ${shortDay(eng.now)}, ${clock(eng.now)}`}</>}</span>
      <div class="tools">{open && <>
        {live() ? <button class="btn" onClick={() => setEyes("you")}>Back to my view</button> : <Picks name="eyes" label="See it as" value={eyes} set={(v) => setEyes(v as Eyes)} options={[["you", "You"], ["friend", eng.plan!.friend || "A friend"], ["anyone", "Anyone"]]} hideLabel />}
        {!live() && <><button class="btn line" onClick={() => act(() => { (eng as Practice).now += DAY; })}>Skip a day</button>
        <button class="btn line" onClick={() => act(() => { const d = new Date(eng.now); d.setHours(2, 0, 0, 0); if (d.getTime() <= eng.now) d.setDate(d.getDate() + 1); (eng as Practice).now = d.getTime(); })}>Skip to 2am</button></>}
      </>}
      {!(live() && open) && <button class="btn line" onClick={bye}>{live() ? byEmail() ? "Sign out" : "Leave" : "Start over"}</button>}</div>
    </aside>}
    {step && <Working step={step} />}
    <div role="status" aria-live="polite">{toast && <div class="toast" key={toast}>{toast}</div>}</div>
  </>;
}
interface Ctx { connect: (then?: () => void) => void; go: (s: Screen) => void; act: (f: () => unknown, done?: string) => Promise<boolean>; setLast: (e: Entry) => void; last: Entry | null }

function Frame(p: { level: number; night?: boolean; live?: boolean; short?: boolean; label: string; said: Kids; children: Kids }) {
  return <div class={"app" + (p.night ? " night" : "")}>
    <div class={"scene" + (p.short ? " short" : "")}><Sky level={p.level} night={p.night} live={p.live} label={p.label} /><div class={"said" + (p.level < 0.1 ? " pale" : "")}><div class="brand">{NAME}</div>{p.said}</div></div>
    <main class="panel"><div class="in">{p.children}</div></main>
  </div>;
}
const H = (p: { children: Kids }) => <h1 tabIndex={-1}>{p.children}</h1>;
const Big = (p: { n: Kids; under: Kids }) => <><span class="big">{p.n}</span><span class="under">{p.under}</span></>;
const Sealed = () => <span class="sealed" role="img" aria-label="Sealed" />;

function Picks(p: { name: string; label: string; value: string; set: (v: string) => void; options: [string, string][]; hideLabel?: boolean }) {
  return <div role="radiogroup" aria-label={p.label}>{!p.hideLabel && <span class="lab" style="margin-bottom:10px">{p.label}</span>}
    <div class="picks">{p.options.map(([v, t]) => <label key={v}><input type="radio" name={p.name} value={v} checked={p.value === v} onChange={() => p.set(v)} /><span>{t}</span></label>)}</div></div>;
}
function Money(p: { id: string; label: string; value: string; set: (v: string) => void; error?: string; focus?: boolean }) {
  const r = useRef<HTMLInputElement>(null);
  useEffect(() => { if (p.focus && matchMedia("(pointer:fine)").matches) r.current?.focus(); }, []);
  return <div><label for={p.id} class="soft">{p.label}</label><div class="money" aria-invalid={!!p.error}><span aria-hidden="true">$</span><input ref={r} id={p.id} inputMode="decimal" autocomplete="off" placeholder="0" value={p.value} maxLength={12} aria-invalid={!!p.error} aria-describedby={p.error ? p.id + "-e" : undefined} onInput={(e) => p.set(e.currentTarget.value)} /></div>{p.error && <p class="err" id={p.id + "-e"}>{p.error}</p>}</div>;
}
function Field(p: { id: string; label: string; value: string; set: (v: string) => void; error?: string; hint?: string; area?: boolean; max?: number }) {
  const a = { id: p.id, value: p.value, maxLength: p.max ?? 60, autocomplete: "off", spellcheck: !!p.area, "aria-invalid": !!p.error, "aria-describedby": p.error || p.hint ? p.id + "-h" : undefined, onInput: (e: any) => p.set(e.currentTarget.value) };
  return <div class="field"><label for={p.id}>{p.label}</label>{p.area ? <textarea {...a as any} /> : <input {...a as any} />}{p.error ? <p class="err" id={p.id + "-h"}>{p.error}</p> : p.hint && <p class="soft small" id={p.id + "-h"} style="margin-top:6px">{p.hint}</p>}</div>;
}

// ---------------------------------------------------------------- start
const Working = ({ step }: { step: string }) => <div class="working" role="alertdialog" aria-modal="true" aria-label="Working"><div><i class="sun" aria-hidden="true" /><p role="status">{step}</p><p class="small soft">Usually under a minute. Keep this page open.</p></div></div>;
/** Only for people who bring their own empty wallet. Email wallets never see this. */
function TestMoney({ act, go }: Ctx) {
  const l = live()!;
  return <Frame level={0.6} short label="The sun is halfway up" said={<Big n="Almost" under="one thing first" />}><div class="stack wide"><H>Your wallet needs a drop of BNB</H>
    <p class="soft">BNB Chain charges a tiny fee. Copy your address, paste it on the next page, and come back. Or sign out and use your email. Then we cover it.</p><p class="t num" style="overflow-wrap:anywhere">{l.me}</p><div class="row"><a class="btn" href="https://faucet.zalalena.com/bsc" target="_blank" rel="noreferrer">Get BNB for fees</a><button class="btn line" onClick={async () => { await act(() => l.read()); if (l.gas >= 30n * 10n ** 13n) go("setup"); }}>I have it now</button></div></div></Frame>;
}

const Start = ({ go, act, connect }: Ctx) => <Landing connect={() => connect()} look={() => { act(example); go("home"); }} />;

// ---------------------------------------------------------------- setup
function SetupFlow({ go, act, out }: Ctx & { out: () => void }) {
  const l = live(), mine = l?.me ?? YOU, have = eng.wallet || 100000;
  const [limit, setLimit] = useState("100"), [dep, setDep] = useState(String(Math.min(500, Math.floor(have / 100)))), [wait, setWait] = useState("3"), [err, setErr] = useState<{ l?: string; d?: string; f?: string; p?: string }>({});
  const [people, setPeople] = useState<Setup["payees"]>([{ name: "My balance", addr: mine, own: true }]), [friend, setFriend] = useState(""), [fa, setFa] = useState(""), [note, setNote] = useState("");
  const L = parseMoney(limit), D = parseMoney(dep), low = fa.trim().toLowerCase();
  const lock = (e: Event) => { e.preventDefault();
    const bad = { l: !L ? "Enter an amount above zero, like 100." : undefined, d: !D ? "Enter an amount above zero, like 500." : D > have ? `Your balance is ${usd(have)}.` : undefined, p: !people.length ? "Keep at least one person, or there's nobody you can pay." : undefined, f: !l ? undefined : (friend.trim() || low) && (!friend.trim() || !ADDRESS.test(low)) ? "Add both a name and a full wallet address, or leave both empty." : low && low === mine ? "Your friend needs their own wallet." : undefined };
    setErr(bad); if (Object.values(bad).some(Boolean)) return;
    act(() => eng.start({ limit: L!, deposit: D!, payeeWait: +wait, changeWait: +wait, friend, note, payees: people, friendAddr: fa.trim() } as any), "Locked. Good job, morning you").then((ok) => { if (ok || eng.plan) go("home"); else if (l && !l.free && !l.wallet && l.gas < 30n * 10n ** 13n) go("money"); }); };
  const waits: [string, string][] = [["0.25", "6 hours"], ["1", "1 day"], ["3", "3 days"], ["7", "7 days"]];
  return <Frame level={1} short label="The sun is high over a calm sea" said={<Big n={L ? usd(L) : "$0"} under="a week, and not a cent more" />}>
    <form class="stack wide" style="gap:30px" onSubmit={lock} noValidate><H>Set your lock</H>
      <div><Money id="dep" label="Lock away" value={dep} set={setDep} error={err.d} /><p class="small soft" style="margin-top:8px">Balance: {usd(have)}</p></div>
      <Money id="limit" label="Let me spend, each week" value={limit} set={setLimit} error={err.l} />
      <Picks name="wait" label="If I change my mind, make me wait" value={wait} set={setWait} options={waits} />
      <details class="more" open={!!(err.f || err.p) || undefined}><summary>Add people, a friend or a note. Or don't.</summary><div class="extras">
        <details open={!!err.p || undefined}><summary>People I always pay</summary><div class="stack wide"><p class="soft">Rent. Mum. Add them now and you can pay them right away. Anyone you add later has to wait.</p>
          <ul class="list">{people.map((p) => <li key={p.addr}><div class="grow"><div class="t">{p.name}</div><div class="soft small num">{cut(p.addr)}</div></div><button type="button" class="link" aria-label={`Remove ${p.name}`} onClick={() => setPeople(people.filter((q) => q !== p))}>Remove</button></li>)}</ul>{err.p && <p class="err">{err.p}</p>}
          {people.length < 5 && <AddPerson key={people.length} label="Add to list" add={(name, addr) => { if (people.some((p) => p.addr.toLowerCase() === addr.toLowerCase())) return "That address is already on your list."; setPeople([...people, { name, addr }]); }} />}</div></details>
        <details open={!!err.f || undefined}><summary>A friend who'll say no with me</summary><div class="stack wide"><p class="soft">They can block a higher limit or someone new. They can't see your money, touch it or keep it from you.</p><Field id="friend" label="Their name" value={friend} set={setFriend} max={30} />{l && <Field id="friendaddr" label="Their wallet address" value={fa} set={setFa} max={42} />}{err.f && <p class="err">{err.f}</p>}</div></details>
        <details><summary>A note to 2am me</summary><div class="stack wide"><Field id="note" label="What does 2am you need to hear?" value={note} set={setNote} area max={180} hint="You'll see it when the answer is no. It stays on this device." /></div></details></div></details>
      <div class="stack"><div class="row"><button class="btn">Lock it</button>{!l && <button type="button" class="link" style="padding-inline:12px" onClick={() => go("start")}>Back</button>}</div>{l && <p class="small soft">On BNB Testnet. Signed in as {l.who || cut(l.me)}. <button type="button" class="link small" onClick={out}>Sign out</button></p>}</div></form>
  </Frame>;
}
function AddPerson({ add, label }: { add: (n: string, a: string) => string | void; label: string }) {
  const [name, setName] = useState(""), [addr, setAddr] = useState(""), [e, setE] = useState<{ n?: string; a?: string }>({});
  const submit = () => { const n = name.trim() ? undefined : "Give them a name you'll recognise.", a = ADDRESS.test(addr.trim()) ? undefined : "That address isn't complete. It starts with 0x and has 42 characters."; if (n || a) return setE({ n, a }); const r = add(name.trim(), addr.trim()); setE(r ? { a: r } : {}); };
  return <div class="stack wide" onKeyDown={(k) => { if (k.key === "Enter") { k.preventDefault(); submit(); } }}><Field id="pname" label="Name" value={name} set={setName} error={e.n} max={30} hint="Only you see names." /><div><Field id="paddr" label="Wallet address" value={addr} set={setAddr} error={e.a} max={42} />{!live() && <button type="button" class="link small" onClick={() => setAddr(newAddr())}>Use an example address</button>}</div><div><button type="button" class="btn line small" onClick={submit}>{label}</button></div></div>;
}

// ---------------------------------------------------------------- home
const Nav = ({ at, go }: { at: Screen; go: Ctx["go"] }) => <nav aria-label="Main">{([["home", "This week"], ["people", "People"], ["rules", "Rules"], ...(live() ? [["account", "Account"]] : [])] as [Screen, string][]).map(([s, t]) => <button aria-current={at === s ? "page" : undefined} onClick={() => go(s)}>{t}</button>)}</nav>;
const lv = () => { const l = eng.plan!.limit; return l ? eng.left() / l : 0; };
const Left = () => <Big n={usd(eng.left())} under={`left this week, of ${usd(eng.plan!.limit)}`} />;
const TITLE: Record<Change, string> = { limit: "Higher weekly limit", waits: "Shorter waits", friend: "Change of friend", close: "Take everything out" };

function Waiting({ act }: Ctx) {
  const p = eng.plan!, cs = (Object.keys(p.pending) as Change[]);
  if (!cs.length) return null;
  return <section class="stack">{cs.map((c) => { const q = p.pending[c]!, st = eng.state(c); return <div class="wait stack" key={c}>
    <h2>{c === "limit" ? `Raise limit to ${usd(q.limit!)}` : TITLE[c]}</h2>
    {st === "waiting" ? <><div class="bar"><i style={{ width: Math.min(100, (100 * (eng.now - q.since)) / (q.at - q.since)) + "%" }} /></div><p class="small">{until(q.at - eng.now)} to go. Ready {shortDay(q.at)} at {clock(q.at)}.{q.extended ? ` ${p.friend} asked for more time.` : ""}</p></>
      : st === "ready" ? <p class="small">Wait's over. Still want it? You have 2 days to decide.</p> : <p class="small">You didn't use it, so it's gone. Maybe that's a good sign.</p>}
    <div class="row">{st === "ready" && <button class="btn small" onClick={() => act(() => eng.apply(c), c === "close" ? "It's all back in your balance" : "Rule changed")}>{c === "close" ? "Take everything out" : "Make this change"}</button>}<button class="btn line small" onClick={() => act(() => eng.cancel(c), "Forgotten. Good call")}>{st === "expired" ? "Clear" : "Never mind"}</button></div></div>; })}</section>;
}
function Home(x: Ctx) {
  const p = eng.plan!, r = eng.nextReturn(), [adding, setAdding] = useState(false), [amt, setAmt] = useState(""), [err, setErr] = useState("");
  return <Frame level={lv()} label={`The sun shows ${usd(eng.left())} left of ${usd(p.limit)}`} said={<Left />}>
    <Nav at="home" go={x.go} />
    <div class="stack wide"><H>{usd(p.balance)} locked</H><p class="soft">You can take out {usd(eng.left())} right now.{r ? ` ${usd(r.amount)} more on ${day(r.at)}.` : ""}</p>
      <div class="row"><button class="btn" onClick={() => x.go("pay")}>Take money out</button><button class="btn line" aria-expanded={adding} onClick={() => setAdding(!adding)}>Lock more</button></div>
      {adding && <form class="wait stack wide" noValidate onSubmit={(e) => { e.preventDefault(); const n = parseMoney(amt); if (!n) return setErr("Enter an amount above zero, like 50."); if (n > eng.wallet) return setErr(`Your balance is ${usd(eng.wallet)}.`); x.act(() => eng.deposit(n), `${usd(n)} locked`).then((ok) => { if (ok) { setAdding(false); setAmt(""); } }); setErr(""); }}><Money id="add" label="Lock away" value={amt} set={setAmt} error={err} focus /><div class="row"><button class="btn small">Lock it</button><span class="small soft">Balance: {usd(eng.wallet)}</span></div></form>}</div>
    {live() && !p.history.length && !r && p.balance > 0 && <div class="wait stack"><h2>Does it really say no?</h2><p class="small">Your limit is {usd(p.limit)} a week. Ask for {usd(p.limit * 2)} and find out.</p><div><button class="btn line small" onClick={() => { dare = String(p.limit * 2 / 100); x.go("pay"); }}>Ask for {usd(p.limit * 2)}</button></div></div>}
    <Waiting {...x} />
    <section><h2>Recent</h2>{p.history.length ? <ul class="list">{p.history.slice(0, 8).map((e) => <li><div class="grow"><div class="t">{e.name}</div><div class="soft small">{shortDay(e.at)}, {clock(e.at)}</div></div>{e.sent ? <span class="t num">{usd(e.sent)}</span> : <span class="t no">Refused{e.asked ? ` ${usd(e.asked)}` : ""}</span>}</li>)}</ul> : <p class="soft" style="margin-top:8px">{eng.nextReturn() ? "The details stay on the device you used." : "Nothing yet. What you take out shows up here, and only you see how much."}</p>}</section>
  </Frame>;
}

let dare = ""; // the amount the first test fills in
// ---------------------------------------------------------------- pay
function Pay({ go, setLast, act }: Ctx) {
  const p = eng.plan!, ready = p.payees.filter((q) => q.readyAt <= eng.now), waiting = p.payees.filter((q) => q.readyAt > eng.now);
  const [who, setWho] = useState(ready[0]?.id ?? ""), [amt, setAmt] = useState(() => { const d = dare; dare = ""; return d; }), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const n = parseMoney(amt) ?? 0, left = eng.left(), after = left - n, over = after < 0, mine = !!ready.find((q) => q.id === who)?.own;
  const send = (e: Event) => { e.preventDefault(); if (busy) return; if (!who) return setErr("Choose where it goes."); if (!n) return setErr("Enter an amount, like 20."); setErr("");
    if (live()) { let e2: Entry | undefined; act(async () => { e2 = await live()!.pay(who, n); }).then((ok) => { if (ok && e2) { setLast(e2); go(e2.sent ? "sent" : "no"); } }); return; }
    setBusy(true);
    setTimeout(() => { try { const r = (eng as Practice).pay(who, n); setLast(r); go(r.sent ? "sent" : "no"); } catch (x) { setBusy(false); setErr(x instanceof RuleError ? x.message : "Something went wrong. Nothing moved."); } }, 900); };
  return <Frame level={Math.max(0, after) / p.limit} live label={over ? "The sun is touching the sea" : `The sun shows ${usd(after)} would be left`} said={<Big n={over ? "$0" : usd(after)} under={over ? `${usd(-after)} more than you've got` : n ? "would be left this week" : "left this week"} />}>
    <H>Take money out</H>
    {ready.length ? <form class="stack wide" style="gap:30px" onSubmit={send} noValidate>
      <Money id="amt" label="Amount" value={amt} set={(v) => { setAmt(v); setErr(""); }} error={err} focus />
      <Picks name="who" label="Where to" value={who} set={setWho} options={ready.map((q) => [q.id, q.name])} />
      {waiting.length > 0 && <p class="soft small">{waiting.map((q) => `${q.name} can be paid in ${until(q.readyAt - eng.now)}`).join(". ")}.</p>}
      <div class="row"><button class="btn" aria-disabled={busy}>{busy ? "Asking morning you…" : over ? `Try to take ${usd(n)}` : n ? `${mine ? "Take" : "Send"} ${usd(n)}` : mine ? "Take it out" : "Send"}</button><button type="button" class="link" style="padding-inline:12px" onClick={() => go("home")}>Cancel</button></div>
    </form> : <div class="stack wide"><p class="soft">{waiting.length ? `${waiting[0].name} can be paid in ${until(waiting[0].readyAt - eng.now)}.` : "There is nobody on your list yet."}</p><div class="row"><button class="btn" onClick={() => go("people")}>Go to people</button><button class="link" style="padding-inline:12px" onClick={() => go("home")}>Back</button></div></div>}
  </Frame>;
}
function Sent({ go, last }: Ctx) {
  return <Frame level={lv()} label={`The sun shows ${usd(eng.left())} left`} said={<Left />}><div class="stack wide reveal"><H>{last ? last.name === "My balance" ? `${usd(last.sent)} is back in your balance` : `${usd(last.sent)} sent to ${last.name}` : "Done"}</H><p class="soft">Easy. You're inside your limit. Nobody else can see how much.</p><div class="row"><button class="btn" onClick={() => go("home")}>Done</button></div></div></Frame>;
}
function No({ go, last }: Ctx) {
  const p = eng.plan!, r = eng.nextReturn(), short = last && last.asked > p.balance && last.asked <= eng.allowance();
  return <Frame level={0} night label="The sun has set and the moon is over the sea" said={<Big n="No." under="Nothing moved." />}>
    <div class="stack wide reveal" style="gap:30px">
      <H>{short ? `You asked for ${usd(last!.asked)}, but there's only ${usd(p.balance)} in here.` : `Nice try. You asked for ${usd(last?.asked ?? 0)} and you have ${usd(eng.left())} left.`}</H>
      <div class="stack"><p class="soft">{p.note ? `A note from you, ${day(p.setAt)}, ${clock(p.setAt)}:` : `You set this limit on ${day(p.setAt)}, at ${clock(p.setAt)}. You knew this moment would come.`}</p>{p.note && <blockquote class="note" style="margin:0">{p.note}</blockquote>}</div>
      <div class="row"><button class="btn" onClick={() => go("home")}>Fine. Goodnight</button><button class="link" style="padding-inline:12px" onClick={() => go("rules")}>Ask for a higher limit</button></div>
      <p class="small soft">A higher limit takes {days(p.changeWait)}.{r ? ` ${usd(r.amount)} is yours to spend again on ${day(r.at)}.` : ""} {last && last.name !== "My balance" ? `${last.name} can see they got nothing.` : ""} To everyone else, this looks like any other payment.</p>
    </div></Frame>;
}

// ---------------------------------------------------------------- people, rules
const CopyLink = ({ x, payee, wide }: { x: Ctx; payee?: string; wide?: boolean }) => <button type="button" class={wide ? "btn line small" : "link"} onClick={() => x.act(() => navigator.clipboard.writeText(linkFor(payee)), "Copied. Now send it to them")}>{wide ? "Copy their link" : "Tell my friend"}</button>;
function People(x: Ctx) {
  const p = eng.plan!, [k, setK] = useState(0);
  return <Frame level={lv()} short label="The sun shows what is left this week" said={<Left />}><Nav at="people" go={x.go} />
    <div class="stack"><H>People you can pay</H><ul class="list">{p.payees.map((q) => <li key={q.id}><div class="grow"><div class="t">{q.name}</div><div class="soft small">{q.readyAt > eng.now ? `Can be paid in ${until(q.readyAt - eng.now)}` : q.own ? "Your own money, not locked" : <span class="num">{cut(q.addr)}</span>}</div></div>{live() && p.friend && q.readyAt > eng.now && <CopyLink x={x} payee={q.addr} />}<button class="link" aria-label={`Remove ${q.name}`} onClick={() => x.act(() => eng.removePayee(q.id), `${q.name} removed. Adding them back will take ${days(p.payeeWait)}.`)}>Remove</button></li>)}</ul>{!p.payees.length && <p class="soft">Nobody yet. Add someone below, or your own wallet.</p>}</div>
    <section class="stack wide"><div><h2>Add someone</h2><p class="soft" style="margin-top:6px">New people wait {days(p.payeeWait)}.{p.friend ? ` ${p.friend} can block them until then.` : ""}</p>{live() && p.payees.length < 2 && <p class="soft small">On a new phone or browser? Add someone you already had and they're back right away. No wait.</p>}</div>
      <AddPerson key={k} label={`Add and wait ${days(p.payeeWait)}`} add={(n, a) => { if (live()) { x.act(() => eng.addPayee(n, a), `${n} added. You can pay them in ${days(p.payeeWait)}.`).then((ok) => { if (ok) setK((q) => q + 1); }); return; } try { eng.addPayee(n, a); } catch (e) { if (e instanceof RuleError) return e.message; throw e; } x.act(() => {}, `${n} added. You can pay them in ${days(p.payeeWait)}.`); setK(k + 1); }} /></section></Frame>;
}
function Rules(x: Ctx) {
  const p = eng.plan!, [lim, setLim] = useState(""), [err, setErr] = useState(""), [pw, setPw] = useState(String(p.payeeWait)), [cw, setCw] = useState(String(p.changeWait));
  const n = parseMoney(lim), looser = +pw < p.payeeWait || +cw < p.changeWait, same = +pw === p.payeeWait && +cw === p.changeWait;
  const opts = (cur: number): [string, string][] => [...new Set([0.25, 1, 3, 7, cur])].sort((a, b) => a - b).map((d) => [String(d), days(d)]);
  return <Frame level={lv()} short label="The sun shows what is left this week" said={<Left />}><Nav at="rules" go={x.go} />
    <div class="stack"><H>Your rules</H><p class="soft">Making them stricter is instant. Making them looser takes {days(p.changeWait)}.</p></div>
    <Waiting {...x} />
    <form class="stack wide" noValidate onSubmit={(e) => { e.preventDefault(); if (!n) return setErr("Enter an amount above zero, like 80."); setErr(""); const now = n <= p.limit, w = days(p.changeWait); x.act(() => eng.setLimit(n), now ? `Your limit is now ${usd(n)}` : `Asked. ${usd(n)} can start in ${w}.`).then((ok) => { if (ok) setLim(""); }); }}>
      <Money id="newlim" label={`Weekly limit, now ${usd(p.limit)}`} value={lim} set={setLim} error={err} /><div><button class="btn small">{n && n > p.limit ? `Ask, then wait ${days(p.changeWait)}` : n && n < p.limit ? "Lower it now" : "Change my limit"}</button></div></form>
    <section class="stack wide"><Picks name="rpw" label="Wait before paying someone new" value={pw} set={setPw} options={opts(p.payeeWait)} /><Picks name="rcw" label="Wait before loosening a rule" value={cw} set={setCw} options={opts(p.changeWait)} />{!same && <div><button class="btn small" onClick={() => x.act(() => eng.setWaits(+pw, +cw), looser ? `Asked. This can start in ${days(p.changeWait)}.` : "New waits are on")}>{looser ? `Ask, then wait ${days(p.changeWait)}` : "Make waits longer now"}</button></div>}</section>
    <section class="stack"><h2>{p.friend ? `${p.friend} says no with you` : "You're doing this solo"}</h2>{p.friend ? <><p class="soft">They can block new people and higher limits. They can't see or touch your money.</p>{live() && <><p class="soft">Asked for a change? Send them this link so they know.</p><div><CopyLink x={x} wide /></div></>}{!p.pending.friend && <div><button class="link" onClick={() => x.act(() => eng.setFriend(""), `Asked. ${p.friend} can refuse this for ${days(p.changeWait)}.`)}>Remove {p.friend}</button></div>}</> : <FriendForm {...x} />}</section>
    {!p.pending.close && <section class="stack"><h2>Take everything out</h2><p class="soft">Your {usd(p.balance)} is all yours, in {days(p.changeWait)}.{p.friend ? ` ${p.friend} can make you wait once more, but can't stop you.` : ""}</p><div><button class="btn line small" onClick={() => x.act(() => eng.requestClose(), `Asked. Your money can come back in ${days(p.changeWait)}.`)}>Ask to take everything out</button></div></section>}
  </Frame>;
}
function Account(x: Ctx & { see: () => void; out: () => void }) {
  const l = live()!, p = eng.plan!;
  return <Frame level={lv()} short label="The sun shows what is left this week" said={<Left />}><Nav at="account" go={x.go} />
    <div class="stack"><H>{l.who || "Your account"}</H><p class="soft">{l.who ? "Signed in with your email. No password to lose." : "Signed in with your own wallet."}</p></div>
    <section class="stack"><h2>Your money</h2><dl class="dl"><div><dt>Locked away</dt><dd>{usd(p.balance)}</dd></div><div><dt>Balance, not locked</dt><dd>{usd(l.wallet)}</dd></div><div><dt>You can spend this week</dt><dd>{usd(eng.left())}</dd></div></dl>
      <p class="small soft">Test dollars, on BNB Testnet. Not even we can open your lock early.</p>
      {l.wallet < 10000 && <div><button class="btn line small" onClick={() => x.act(() => l.testMoney(), "$1,000 added to your balance")}>Top up $1,000</button></div>}</section>
    <section class="stack"><h2>Your lock</h2><dl class="dl"><div><dt>Weekly limit</dt><dd>{usd(p.limit)}</dd></div><div><dt>Wait to change a rule</dt><dd>{days(p.changeWait)}</dd></div><div><dt>Wait to pay someone new</dt><dd>{days(p.payeeWait)}</dd></div><div><dt>Friend who can say no</dt><dd>{p.friend || "Nobody yet"}</dd></div></dl><div><button class="btn line small" onClick={() => x.go("rules")}>Change my rules</button></div></section>
    <section class="stack"><h2>Your wallet address</h2><p class="num" style="overflow-wrap:anywhere">{l.me}</p><div class="row"><button class="btn line small" onClick={() => x.act(() => navigator.clipboard.writeText(l.me), "Copied")}>Copy</button><a class="btn line small" href={`https://testnet.bscscan.com/address/${l.me}`} target="_blank" rel="noreferrer">See it on BNB Chain</a></div></section>
    <section class="stack"><h2>What strangers see</h2><p class="soft">Your amounts are sealed. Take a look for yourself.</p><div><button class="btn line small" onClick={x.see}>Look as a stranger</button></div></section>
    <div><button class="btn line" onClick={x.out}>{byEmail() ? "Sign out" : "Leave"}</button></div></Frame>;
}
function FriendForm(x: Ctx) {
  const [f, set] = useState(""), [a, setA] = useState(""), [err, setErr] = useState(""), l = live();
  return <form class="stack wide" noValidate onSubmit={(e) => { e.preventDefault(); if (!f.trim()) return setErr("Give them a name you'll recognise."); if (l && (!ADDRESS.test(a.trim()) || a.trim().toLowerCase() === l.me)) return setErr("Enter their full wallet address. It can't be your own."); setErr(""); x.act(() => (l ? l.setFriend(f, a.trim()) : eng.setFriend(f)), `${f.trim()} can now say no with you`); }}><Field id="nf" label="Their name" value={f} set={set} max={30} />{l && <Field id="nfa" label="Their wallet address" value={a} set={setA} max={42} />}{err && <p class="err" role="alert">{err}</p>}<div><button class="btn small">Add friend</button></div></form>;
}
/** The friend opens this from a link. They connect their own wallet and never see an amount. */
function FriendLive(x: Ctx & { owner: string; fresh?: string }) {
  type V = Awaited<ReturnType<Live["forOwner"]>>; const [v, set] = useState<V | null>(null), l = live(), o = x.owner as `0x${string}`, n = x.fresh as `0x${string}` | undefined;
  const look = async () => { const m = live(); if (m) set(await m.forOwner(o, n)); }, now = l?.now ?? Date.now();
  const T: Record<Change, string> = { limit: "A new weekly limit", waits: "Shorter waits", friend: "A different friend, or none", close: "Taking everything out" };
  const said = <SealedBig under="You can't see amounts" />, L = "A calm sea. The amounts are sealed.";
  if (!l || !v) return <Frame level={0.8} label={L} said={said}><div class="stack wide"><H>Somebody trusts you to say no</H><p class="soft">They put money away and picked you to help them keep it there. You can block new people and higher limits. You won't see how much they have, and it can't cost you anything but a small network fee.</p><p class="soft">Their wallet: <span class="num">{cut(o)}</span></p><div class="row"><button class="btn" onClick={() => x.connect(() => { x.act(look); })}>Connect wallet</button></div></div></Frame>;
  if (!v.mine) return <Frame level={0.8} label={L} said={said}><div class="stack wide"><H>Hmm, wrong wallet</H><p class="soft">You're connected as <span class="num">{cut(l.me)}</span>. Switch to the wallet you gave them. If the lock was closed, there's nothing left to do.</p></div></Frame>;
  const cs = (Object.keys(v.at) as Change[]).filter((c) => v.at[c] && now < v.at[c] + 2 * DAY && (c !== "close" || now < v.at[c])), who = n && v.payeeAt > now ? n : null, then = (f: () => Promise<unknown>, d: string) => x.act(async () => { await f(); await look(); }, d);
  return <Frame level={0.8} label={L} said={said}><div class="stack"><H>{cs.length || who ? "Psst. They're trying something" : "All quiet. They're behaving"}</H><p class="soft">Say no, or do nothing and it goes through when the wait ends.</p></div>
    <ul class="list">{who && <li><div class="grow"><div class="t">Someone new to pay</div><div class="soft small num">{cut(who)}, in {until(v.payeeAt - now)}</div></div><button class="btn line small" onClick={() => then(() => l.refusePayeeFor(o, who), "Blocked. Good friend")}>Say no</button></li>}
      {cs.map((c) => <li key={c}><div class="grow"><div class="t">{T[c]}</div><div class="soft small">{v.at[c] > now ? `In ${until(v.at[c] - now)}` : "Can be used now"}{c === "limit" ? ". It could be higher or lower" : ""}</div></div>{c === "close" ? (v.extended ? <span class="small soft">More time asked</span> : <button class="btn line small" onClick={() => then(() => l.moreTimeFor(o), `Added ${days(v.changeWait)}`)}>Ask for more time</button>) : <button class="btn line small" onClick={() => then(() => l.refuseFor(o, c), "Blocked. Good friend")}>Say no</button>}</li>)}</ul>
    <div><button class="link" onClick={() => x.act(look)}>Check again</button></div></Frame>;
}

// ---------------------------------------------------------------- other people's eyes
const SealedBig = ({ under }: { under: string }) => <Big n={<Sealed />} under={under} />;
function FriendEyes({ act }: Ctx) {
  const p = eng.plan!, fresh = p.payees.filter((q) => q.readyAt > eng.now), cs = (Object.keys(p.pending) as Change[]).filter((c) => eng.state(c) === "waiting" || (c !== "close" && eng.state(c) === "ready"));
  const T: Record<Change, string> = { limit: "A new weekly limit", waits: "Shorter waits", friend: "A different friend, or none", close: "Taking everything out" };
  if (!p.friend) return <Frame level={0.8} label="A calm sea" said={<SealedBig under="is all anyone else sees" />}><H>No friend here yet</H><p class="soft">Switch back to You and add one under Rules to see this side.</p></Frame>;
  return <Frame level={0.8} label="A calm sea. The amounts are sealed." said={<SealedBig under="You can't see amounts" />}>
    <div class="stack"><H>{fresh.length + cs.length ? "Psst. They're trying something" : "All quiet. They're behaving"}</H><p class="soft">This is what {p.friend} sees. Say no, or do nothing and it goes through when the wait ends.</p></div>
    <ul class="list">{fresh.map((q) => <li key={q.id}><div class="grow"><div class="t">Someone new to pay</div><div class="soft small num">{cut(q.addr)}, in {until(q.readyAt - eng.now)}</div></div><button class="btn line small" onClick={() => act(() => (eng as Practice).friendRefusePayee(q.id), "Blocked. Good friend")}>Say no</button></li>)}
      {cs.map((c) => { const q = p.pending[c]!; return <li key={c}><div class="grow"><div class="t">{T[c]}</div><div class="soft small">{q.at > eng.now ? `In ${until(q.at - eng.now)}` : "Can be used now"}{c === "limit" ? ". You can't see the number" : ""}</div></div>{c === "close" ? (q.extended ? <span class="small soft">More time asked</span> : <button class="btn line small" onClick={() => act(() => (eng as Practice).friendMoreTime(), `Added ${days(p.changeWait)}`)}>Ask for more time</button>) : <button class="btn line small" onClick={() => act(() => (eng as Practice).friendRefuse(c), "Blocked. Good friend")}>Say no</button>}</li>; })}</ul>
  </Frame>;
}
function AnyoneEyes() {
  const p = eng.plan!, name = (id: string) => p.payees.find((q) => q.id === id)?.addr;
  return <Frame level={0.8} label="A calm sea. The amounts are sealed." said={<SealedBig under="is all anyone else sees" />}>
    <div class="stack"><H>What everyone else can see</H><p class="soft">{p.refusals ? `${p.refusals === 1 ? "One payment" : p.refusals + " payments"} below ${p.refusals === 1 ? "was" : "were"} refused. The record doesn't show which.` : "Who and when are public. How much stays sealed, even from us."}</p></div>
    <dl class="dl"><div><dt>Wallet</dt><dd class="num">{cut(live()?.me ?? YOU)}</dd></div><div><dt>Put away</dt><dd><Sealed /></dd></div><div><dt>Weekly limit</dt><dd><Sealed /></dd></div><div><dt>Wait for someone new</dt><dd>{days(p.payeeWait)}</dd></div><div><dt>Wait to loosen a rule</dt><dd>{days(p.changeWait)}</dd></div>{p.friend && <div><dt>Friend</dt><dd class="num">{cut(live()?.friendAddr || FRIEND)}</dd></div>}</dl>
    <section><h2>Payments</h2>{p.history.length ? <ul class="list">{p.history.slice(0, 8).map((e) => <li><div class="grow"><div class="t num">{name(e.payeeId) ? cut(name(e.payeeId)!) : "Removed address"}</div><div class="soft small">{shortDay(e.at)}, {clock(e.at)}</div></div><Sealed /></li>)}</ul> : <p class="soft" style="margin-top:8px">No payments yet.</p>}</section>
  </Frame>;
}

render(<App />, document.getElementById("root")!);
