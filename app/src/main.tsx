import { h, render, Fragment, type ComponentChildren as Kids } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Practice, DAY, parseMoney, ADDRESS, RuleError, type Change, type Entry, type Setup } from "./engine";
import { Sky } from "./sky";

const NAME = "Sundown";
const usd = (c: number) => "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
const day = (t: number) => new Date(t).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const shortDay = (t: number) => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const clock = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);
const until = (ms: number) => { const m = Math.max(1, Math.ceil(ms / 60000)), d = Math.floor(m / 1440), hr = Math.floor((m % 1440) / 60); return d ? days(d) + (hr ? ` ${hr} h` : "") : hr ? `${hr} h ${m % 60} min` : `${m} min`; };
const cut = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);
const newAddr = () => "0x" + [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, "0")).join("");
const YOU = newAddr(), FRIEND = newAddr();

type Screen = "start" | "setup" | "home" | "pay" | "sent" | "no" | "people" | "rules";
type Eyes = "you" | "friend" | "anyone";
let eng = new Practice(Date.now());

const EXAMPLE = (): Setup => ({ limit: 10000, deposit: 50000, payeeWait: 2, changeWait: 3, friend: "Maya", note: "You said this was the last month. Close the phone, drink some water, go to bed.", payees: [{ name: "My own wallet", addr: YOU, own: true }, { name: "Rent", addr: newAddr() }, { name: "Groceries", addr: newAddr() }] });
/** A lock already in use: set four days ago, two ordinary payments, one new person whose wait is over. */
function example() {
  const real = Date.now(); eng = new Practice(real - 4 * DAY); eng.start(EXAMPLE());
  eng.addPayee("Lucky Spin", newAddr());
  eng.now = real - 2 * DAY - 3 * 3600000; eng.pay("3", 2400);
  eng.now = real - DAY - 5 * 3600000; eng.pay("1", 1200); eng.now = real;
}

function App() {
  const [screen, setScreen] = useState<Screen>("start");
  const [eyes, setEyes] = useState<Eyes>("you");
  const [last, setLast] = useState<Entry | null>(null);
  const [toast, setToast] = useState("");
  const [, bump] = useState(0);
  const redraw = () => bump((n) => n + 1);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 4200); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true }); scrollTo(0, 0); }, [screen, eyes]);
  const go = (s: Screen) => { setScreen(s); setEyes("you"); };
  /** Run a rule change. Refused actions explain themselves in plain words. */
  const act = (f: () => void, done?: string) => { try { f(); if (done) setToast(done); redraw(); return true; } catch (e) { if (!(e instanceof RuleError)) throw e; setToast(e.message); redraw(); return false; } };
  const x: Ctx = { go, act, setLast, last };
  const open = !!eng.plan;
  const body = !open ? (screen === "setup" ? <SetupFlow {...x} /> : <Start {...x} />)
    : eyes === "friend" ? <FriendEyes {...x} /> : eyes === "anyone" ? <AnyoneEyes />
    : screen === "pay" ? <Pay {...x} /> : screen === "sent" ? <Sent {...x} /> : screen === "no" ? <No {...x} /> : screen === "people" ? <People {...x} /> : screen === "rules" ? <Rules {...x} /> : <Home {...x} />;
  return <>
    {body}
    {(open || screen === "setup") && <aside class="practice" aria-label="Practice controls">
      <span class="word soft">Practice money, not on a blockchain{open && `. ${shortDay(eng.now)}, ${clock(eng.now)}`}</span>
      <div class="tools">{open && <>
        <Picks name="eyes" label="See it as" value={eyes} set={(v) => setEyes(v as Eyes)} options={[["you", "You"], ["friend", eng.plan!.friend || "A friend"], ["anyone", "Anyone"]]} hideLabel />
        <button class="btn line" onClick={() => act(() => { eng.now += DAY; })}>Skip a day</button>
        <button class="btn line" onClick={() => act(() => { const d = new Date(eng.now); d.setHours(2, 0, 0, 0); if (d.getTime() <= eng.now) d.setDate(d.getDate() + 1); eng.now = d.getTime(); })}>Skip to 2am</button>
      </>}
      <button class="btn line" onClick={() => { eng = new Practice(Date.now()); go("start"); redraw(); }}>Start over</button></div>
    </aside>}
    <div role="status" aria-live="polite">{toast && <div class="toast" key={toast}>{toast}</div>}</div>
  </>;
}
interface Ctx { go: (s: Screen) => void; act: (f: () => void, done?: string) => boolean; setLast: (e: Entry) => void; last: Entry | null }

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
function Start({ go, act }: Ctx) {
  const [v, set] = useState(35), left = Math.max(0, 100 - v), no = v > 100;
  return <Frame level={left / 100} night={no} live label={no ? "The sun has set and the moon is up" : `The sun shows ${left} dollars left`} said={no ? <Big n="No" under="Nothing moves." /> : <Big n={"$" + left} under="left this week" />}>
    <div class="stack wide"><H>The spending limit you can't talk yourself out of</H>
      <p class="soft" style="font-size:19px">Put money away and set your rules while you're calm. If you try to break them later, the answer is no, and it comes from you.</p></div>
    <div><label for="try">Your limit is $100 a week. Try to spend <span class="num">${v}</span></label>
      <input id="try" type="range" min="0" max="160" step="5" value={v} onInput={(e) => set(+e.currentTarget.value)} aria-valuetext={`$${v}. ${no ? "Refused" : `$${left} left`}`} /></div>
    <div class="row"><button class="btn" onClick={() => go("setup")}>Set my rules</button><button class="btn line" onClick={() => { act(example); go("home"); }}>See a lock in use</button></div>
    <div class="facts" style="margin-top:8px"><div><h2>Sealed</h2><ul class="small soft" style="margin-top:6px"><li>How much you put away</li><li>Your weekly limit</li><li>Every amount you pay</li><li>Whether your limit went up or down</li></ul></div>
      <div><h2>Public</h2><ul class="small soft" style="margin-top:6px"><li>Wallet addresses</li><li>When you try to pay</li><li>How long your waits are</li><li>Money going in from an open token</li></ul></div></div>
    <p class="small soft">{NAME} only protects money you put inside it. This version uses practice money, and the contract behind it has not been audited.</p>
  </Frame>;
}

// ---------------------------------------------------------------- setup
function SetupFlow({ go, act }: Ctx) {
  const [step, setStep] = useState(0), [err, setErr] = useState("");
  const [limit, setLimit] = useState("100"), [dep, setDep] = useState("500");
  const [people, setPeople] = useState<Setup["payees"]>([{ name: "My own wallet", addr: YOU, own: true }]);
  const [pw, setPw] = useState("2"), [cw, setCw] = useState("3"), [friend, setFriend] = useState(""), [note, setNote] = useState("");
  useEffect(() => { document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true }); scrollTo(0, 0); }, [step]);
  const L = parseMoney(limit), D = parseMoney(dep);
  const next = (e: Event) => {
    e.preventDefault(); setErr("");
    if (step === 0 && !L) return setErr("Enter an amount above zero, like 100.");
    if (step === 1 && !D) return setErr("Enter an amount above zero, like 500.");
    if (step === 1 && D! > eng.wallet) return setErr(`Your practice wallet has ${usd(eng.wallet)}.`);
    if (step === 2 && !people.length) return setErr("Add at least one person, or your money can only leave by closing the lock.");
    if (step < 5) return setStep(step + 1);
    if (act(() => eng.start({ limit: L!, deposit: D!, payeeWait: +pw, changeWait: +cw, friend, note, payees: people }), "Your lock is on")) go("home");
  };
  const waits: [string, string][] = [["1", "1 day"], ["2", "2 days"], ["3", "3 days"], ["7", "7 days"]];
  const screens = [
    <><H>How much can you spend in a week?</H><Money id="limit" label="Weekly limit" value={limit} set={setLimit} error={err} focus /><p class="soft">Think of an ordinary week. You can lower this any time. Raising it will take a wait.</p></>,
    <><H>How much are you putting away?</H><Money id="dep" label="Money to lock" value={dep} set={setDep} error={err} focus /><p class="soft">You have {usd(eng.wallet)} of practice money. You can always get this back by closing the lock.</p></>,
    <><H>Who can you already pay?</H><p class="soft">These people can be paid from today. Anyone you add later has to wait first.</p>
      <ul class="list">{people.map((p) => <li key={p.addr}><div class="grow"><div class="t">{p.name}</div><div class="soft small num">{cut(p.addr)}</div></div><button type="button" class="link" aria-label={`Remove ${p.name}`} onClick={() => setPeople(people.filter((q) => q !== p))}>Remove</button></li>)}</ul>
      {people.length < 5 && <AddPerson key={people.length} label="Add to list" add={(name, addr) => { if (people.some((p) => p.addr.toLowerCase() === addr.toLowerCase())) return "That address is already on your list."; setPeople([...people, { name, addr }]); setErr(""); }} />}{err && <p class="err">{err}</p>}</>,
    <><H>How long should a change of mind take?</H><Picks name="pw" label="Before I can pay someone new" value={pw} set={setPw} options={waits} /><Picks name="cw" label="Before I can loosen a rule or take everything out" value={cw} set={setCw} options={waits} /><p class="soft">Long enough for the urge to pass. Short enough that you'd still accept it on a good day.</p></>,
    <><H>Is there someone who can say no with you?</H><Field id="friend" label="Their name" value={friend} set={setFriend} max={30} hint="Leave this empty if you'd rather do it alone." /><div class="facts"><div><h2>They can</h2><ul class="small soft" style="margin-top:6px"><li>Refuse someone new</li><li>Refuse a looser rule</li><li>Delay closing, once each time you ask</li></ul></div><div><h2>They can't</h2><ul class="small soft" style="margin-top:6px"><li>See any amount</li><li>Move your money</li><li>Keep you locked in</li></ul></div></div></>,
    <><H>Write to yourself at 2am</H><Field id="note" label="What will you need to hear?" value={note} set={setNote} area max={180} hint="You'll see this when the answer is no. It stays on this device." /></>,
  ];
  return <Frame level={1} short label="The sun is high over a calm sea" said={<Big n={L ? usd(L) : "$0"} under="a week" />}>
    <div class="steps" role="img" aria-label={`Step ${step + 1} of 6`}>{screens.map((_, i) => <i class={i <= step ? "on" : ""} />)}</div>
    <form class="stack wide" style="gap:28px" onSubmit={next} noValidate>{screens[step]}
      <div class="row"><button class="btn">{step === 5 ? "Turn on my lock" : "Continue"}</button><button type="button" class="link" style="padding-inline:12px" onClick={() => { setErr(""); step ? setStep(step - 1) : go("start"); }}>Back</button></div></form>
  </Frame>;
}
function AddPerson({ add, label }: { add: (n: string, a: string) => string | void; label: string }) {
  const [name, setName] = useState(""), [addr, setAddr] = useState(""), [e, setE] = useState<{ n?: string; a?: string }>({});
  const submit = () => { const n = name.trim() ? undefined : "Give them a name you'll recognise.", a = ADDRESS.test(addr.trim()) ? undefined : "That address isn't complete. It starts with 0x and has 42 characters."; if (n || a) return setE({ n, a }); const r = add(name.trim(), addr.trim()); setE(r ? { a: r } : {}); };
  return <div class="stack wide" onKeyDown={(k) => { if (k.key === "Enter") { k.preventDefault(); submit(); } }}><Field id="pname" label="Name" value={name} set={setName} error={e.n} max={30} hint="Only you see names." /><div><Field id="paddr" label="Wallet address" value={addr} set={setAddr} error={e.a} max={42} /><button type="button" class="link small" onClick={() => setAddr(newAddr())}>Use a practice address</button></div><div><button type="button" class="btn line small" onClick={submit}>{label}</button></div></div>;
}

// ---------------------------------------------------------------- home
const Nav = ({ at, go }: { at: Screen; go: Ctx["go"] }) => <nav aria-label="Main">{([["home", "This week"], ["people", "People"], ["rules", "Rules"]] as [Screen, string][]).map(([s, t]) => <button aria-current={at === s ? "page" : undefined} onClick={() => go(s)}>{t}</button>)}</nav>;
const lv = () => { const l = eng.plan!.limit; return l ? eng.left() / l : 0; };
const Left = () => <Big n={usd(eng.left())} under={`left this week, of ${usd(eng.plan!.limit)}`} />;
const TITLE: Record<Change, string> = { limit: "Higher weekly limit", waits: "Shorter waits", friend: "Change of friend", close: "Take everything out" };

function Waiting({ act }: Ctx) {
  const p = eng.plan!, cs = (Object.keys(p.pending) as Change[]);
  if (!cs.length) return null;
  return <section class="stack">{cs.map((c) => { const q = p.pending[c]!, st = eng.state(c); return <div class="wait stack" key={c}>
    <h2>{c === "limit" ? `Raise limit to ${usd(q.limit!)}` : TITLE[c]}</h2>
    {st === "waiting" ? <><div class="bar"><i style={{ width: Math.min(100, (100 * (eng.now - q.since)) / (q.at - q.since)) + "%" }} /></div><p class="small">{until(q.at - eng.now)} to go. Ready {shortDay(q.at)} at {clock(q.at)}.{q.extended ? ` ${p.friend} asked for more time.` : ""}</p></>
      : st === "ready" ? <p class="small">The wait is over. Use it within 2 days or it expires.</p> : <p class="small">This wasn't used in time, so it expired. You can ask again.</p>}
    <div class="row">{st === "ready" && <button class="btn small" onClick={() => act(() => eng.apply(c), c === "close" ? "Your money is back in your wallet" : "Rule changed")}>{c === "close" ? "Take everything out" : "Make this change"}</button>}<button class="btn line small" onClick={() => act(() => eng.cancel(c), "Change dropped")}>{st === "expired" ? "Clear" : "Drop this change"}</button></div></div>; })}</section>;
}
function Home(x: Ctx) {
  const p = eng.plan!, r = eng.nextReturn(), [adding, setAdding] = useState(false), [amt, setAmt] = useState(""), [err, setErr] = useState("");
  return <Frame level={lv()} label={`The sun shows ${usd(eng.left())} left of ${usd(p.limit)}`} said={<Left />}>
    <Nav at="home" go={x.go} />
    <div class="stack wide"><H>{usd(p.balance)} put away</H><p class="soft">{r ? `${usd(r.amount)} comes back to your week on ${day(r.at)}.` : "You haven't spent anything this week."}</p>
      <div class="row"><button class="btn" onClick={() => x.go("pay")}>Pay someone</button><button class="btn line" aria-expanded={adding} onClick={() => setAdding(!adding)}>Add money</button></div>
      {adding && <form class="wait stack wide" noValidate onSubmit={(e) => { e.preventDefault(); const n = parseMoney(amt); if (!n) return setErr("Enter an amount above zero, like 50."); if (n > eng.wallet) return setErr(`Your wallet has ${usd(eng.wallet)}.`); x.act(() => eng.deposit(n), `${usd(n)} added`); setAdding(false); setAmt(""); setErr(""); }}><Money id="add" label="Amount to add" value={amt} set={setAmt} error={err} focus /><div class="row"><button class="btn small">Add money</button><span class="small soft">Your wallet has {usd(eng.wallet)}</span></div></form>}</div>
    <Waiting {...x} />
    <section><h2>Recent</h2>{p.history.length ? <ul class="list">{p.history.slice(0, 8).map((e) => <li><div class="grow"><div class="t">{e.name}</div><div class="soft small">{shortDay(e.at)}, {clock(e.at)}</div></div>{e.sent ? <span class="t num">{usd(e.sent)}</span> : <span class="t no">Refused {usd(e.asked)}</span>}</li>)}</ul> : <p class="soft" style="margin-top:8px">Payments you make will show here. Only you can see the amounts.</p>}</section>
  </Frame>;
}

// ---------------------------------------------------------------- pay
function Pay({ go, setLast }: Ctx) {
  const p = eng.plan!, ready = p.payees.filter((q) => q.readyAt <= eng.now), waiting = p.payees.filter((q) => q.readyAt > eng.now);
  const [who, setWho] = useState(ready[0]?.id ?? ""), [amt, setAmt] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const n = parseMoney(amt) ?? 0, left = eng.left(), after = left - n, over = after < 0;
  const send = (e: Event) => { e.preventDefault(); if (busy) return; if (!who) return setErr("Choose who to pay."); if (!n) return setErr("Enter an amount, like 20."); setErr(""); setBusy(true);
    setTimeout(() => { try { const r = eng.pay(who, n); setLast(r); go(r.sent ? "sent" : "no"); } catch (x) { setBusy(false); setErr(x instanceof RuleError ? x.message : "Something went wrong. Nothing moved."); } }, 900); };
  return <Frame level={Math.max(0, after) / p.limit} live label={over ? "The sun is touching the sea" : `The sun shows ${usd(after)} would be left`} said={<Big n={over ? "$0" : usd(after)} under={over ? `${usd(-after)} more than you have left` : n ? "would be left this week" : "left this week"} />}>
    <H>Pay someone</H>
    {ready.length ? <form class="stack wide" style="gap:30px" onSubmit={send} noValidate>
      <Money id="amt" label="Amount" value={amt} set={(v) => { setAmt(v); setErr(""); }} error={err} focus />
      <Picks name="who" label="To" value={who} set={setWho} options={ready.map((q) => [q.id, q.name])} />
      {waiting.length > 0 && <p class="soft small">{waiting.map((q) => `${q.name} can be paid in ${until(q.readyAt - eng.now)}`).join(". ")}.</p>}
      <div class="row"><button class="btn" aria-disabled={busy}>{busy ? "Checking your rules…" : over ? `Try to pay ${usd(n)}` : n ? `Pay ${usd(n)}` : "Pay"}</button><button type="button" class="link" style="padding-inline:12px" onClick={() => go("home")}>Cancel</button></div>
    </form> : <div class="stack wide"><p class="soft">{waiting.length ? `${waiting[0].name} can be paid in ${until(waiting[0].readyAt - eng.now)}.` : "There is nobody on your list yet."}</p><div class="row"><button class="btn" onClick={() => go("people")}>Go to people</button><button class="link" style="padding-inline:12px" onClick={() => go("home")}>Back</button></div></div>}
  </Frame>;
}
function Sent({ go, last }: Ctx) {
  return <Frame level={lv()} label={`The sun shows ${usd(eng.left())} left`} said={<Left />}><div class="stack wide reveal"><H>{last ? `${usd(last.sent)} sent to ${last.name}` : "Sent"}</H><p class="soft">It was inside your rules. Others can see that you paid, but not how much.</p><div class="row"><button class="btn" onClick={() => go("home")}>Done</button></div></div></Frame>;
}
function No({ go, last }: Ctx) {
  const p = eng.plan!, r = eng.nextReturn(), short = last && last.asked > p.balance && last.asked <= eng.allowance();
  return <Frame level={0} night label="The sun has set and the moon is over the sea" said={<Big n="No" under="Nothing moved." />}>
    <div class="stack wide reveal" style="gap:30px">
      <H>{short ? `You asked for ${usd(last!.asked)}. Your lock holds ${usd(p.balance)}.` : `You asked for ${usd(last?.asked ?? 0)}. You have ${usd(eng.left())} left this week.`}</H>
      <div class="stack"><p class="soft">{p.note ? `You wrote this on ${day(p.setAt)}, at ${clock(p.setAt)}:` : `You chose this limit on ${day(p.setAt)}, at ${clock(p.setAt)}, for a moment like this.`}</p>{p.note && <blockquote class="note" style="margin:0">{p.note}</blockquote>}</div>
      <div class="row"><button class="btn" onClick={() => go("home")}>Leave it</button><button class="link" style="padding-inline:12px" onClick={() => go("rules")}>Ask for a higher limit</button></div>
      <p class="small soft">Asking takes {days(p.changeWait)}.{r ? ` ${usd(r.amount)} comes back on its own on ${day(r.at)}.` : ""} {last ? `${last.name} can see they received zero.` : ""} On the public record, this looks like any other payment.</p>
    </div></Frame>;
}

// ---------------------------------------------------------------- people, rules
function People(x: Ctx) {
  const p = eng.plan!, [k, setK] = useState(0);
  return <Frame level={lv()} short label="The sun shows what is left this week" said={<Left />}><Nav at="people" go={x.go} />
    <div class="stack"><H>People you can pay</H><ul class="list">{p.payees.map((q) => <li key={q.id}><div class="grow"><div class="t">{q.name}</div><div class="soft small">{q.readyAt > eng.now ? `Can be paid in ${until(q.readyAt - eng.now)}` : <span class="num">{cut(q.addr)}</span>}</div></div><button class="link" aria-label={`Remove ${q.name}`} onClick={() => x.act(() => eng.removePayee(q.id), `${q.name} removed. Adding them back will take ${days(p.payeeWait)}.`)}>Remove</button></li>)}</ul>{!p.payees.length && <p class="soft">Nobody yet. Add someone below, or your own wallet.</p>}</div>
    <section class="stack wide"><div><h2>Add someone</h2><p class="soft" style="margin-top:6px">You can pay them after {days(p.payeeWait)}.{p.friend ? ` ${p.friend} can refuse until then.` : ""}</p></div>
      <AddPerson key={k} label={`Add and wait ${days(p.payeeWait)}`} add={(n, a) => { try { eng.addPayee(n, a); } catch (e) { if (e instanceof RuleError) return e.message; throw e; } x.act(() => {}, `${n} added. You can pay them in ${days(p.payeeWait)}.`); setK(k + 1); }} /></section></Frame>;
}
function Rules(x: Ctx) {
  const p = eng.plan!, [lim, setLim] = useState(""), [err, setErr] = useState(""), [pw, setPw] = useState(String(p.payeeWait)), [cw, setCw] = useState(String(p.changeWait));
  const n = parseMoney(lim), looser = +pw < p.payeeWait || +cw < p.changeWait, same = +pw === p.payeeWait && +cw === p.changeWait;
  const opts = (cur: number): [string, string][] => [...new Set([1, 2, 3, 7, cur])].sort((a, b) => a - b).map((d) => [String(d), days(d)]);
  return <Frame level={lv()} short label="The sun shows what is left this week" said={<Left />}><Nav at="rules" go={x.go} />
    <div class="stack"><H>Tighter now, looser later</H><p class="soft">A stricter rule starts at once. A looser one starts after {days(p.changeWait)}.</p></div>
    <Waiting {...x} />
    <form class="stack wide" noValidate onSubmit={(e) => { e.preventDefault(); if (!n) return setErr("Enter an amount above zero, like 80."); setErr(""); let now = false; if (x.act(() => { now = eng.setLimit(n); })) { x.act(() => {}, now ? `Your limit is now ${usd(n)}` : `Asked. ${usd(n)} can start in ${days(p.changeWait)}.`); setLim(""); } }}>
      <Money id="newlim" label={`Weekly limit, now ${usd(p.limit)}`} value={lim} set={setLim} error={err} /><div><button class="btn small">{n && n > p.limit ? `Ask, then wait ${days(p.changeWait)}` : "Lower it now"}</button></div></form>
    <section class="stack wide"><Picks name="rpw" label="Wait before paying someone new" value={pw} set={setPw} options={opts(p.payeeWait)} /><Picks name="rcw" label="Wait before loosening a rule" value={cw} set={setCw} options={opts(p.changeWait)} />{!same && <div><button class="btn small" onClick={() => x.act(() => { eng.setWaits(+pw, +cw); }, looser ? `Asked. This can start in ${days(p.changeWait)}.` : "New waits are on")}>{looser ? `Ask, then wait ${days(p.changeWait)}` : "Make waits longer now"}</button></div>}</section>
    <section class="stack"><h2>{p.friend ? `${p.friend} says no with you` : "Nobody is helping you yet"}</h2>{p.friend ? <><p class="soft">They can refuse new people and looser rules. They never see amounts and can't move money.</p>{!p.pending.friend && <div><button class="link" onClick={() => x.act(() => { eng.setFriend(""); }, `Asked. ${p.friend} can refuse this for ${days(p.changeWait)}.`)}>Remove {p.friend}</button></div>}</> : <FriendForm {...x} />}</section>
    {!p.pending.close && <section class="stack"><h2>Take everything out</h2><p class="soft">Your {usd(p.balance)} comes back to your wallet after {days(p.changeWait)}.{p.friend ? ` ${p.friend} can add one more wait, never block it.` : ""}</p><div><button class="btn line small" onClick={() => x.act(() => eng.requestClose(), `Asked. Your money can come back in ${days(p.changeWait)}.`)}>Ask to take everything out</button></div></section>}
  </Frame>;
}
function FriendForm(x: Ctx) { const [f, set] = useState(""); return <form class="stack wide" onSubmit={(e) => { e.preventDefault(); if (f.trim()) x.act(() => { eng.setFriend(f); }, `${f.trim()} can now say no with you`); }}><Field id="nf" label="Their name" value={f} set={set} max={30} /><div><button class="btn small">Add friend</button></div></form>; }

// ---------------------------------------------------------------- other people's eyes
const SealedBig = ({ under }: { under: string }) => <Big n={<Sealed />} under={under} />;
function FriendEyes({ act }: Ctx) {
  const p = eng.plan!, fresh = p.payees.filter((q) => q.readyAt > eng.now), cs = (Object.keys(p.pending) as Change[]).filter((c) => eng.state(c) === "waiting" || (c !== "close" && eng.state(c) === "ready"));
  const T: Record<Change, string> = { limit: "A new weekly limit", waits: "Shorter waits", friend: "A different friend, or none", close: "Taking everything out" };
  if (!p.friend) return <Frame level={0.8} label="A calm sea" said={<SealedBig under="is all anyone else sees" />}><H>There's no friend on this lock</H><p class="soft">Switch back to You and add one under Rules to see this side.</p></Frame>;
  return <Frame level={0.8} label="A calm sea. The amounts are sealed." said={<SealedBig under="You can't see amounts" />}>
    <div class="stack"><H>{fresh.length + cs.length ? "They need you to look at this" : "Nothing needs you right now"}</H><p class="soft">This is what {p.friend} sees. You can refuse, or do nothing and let the wait run out.</p></div>
    <ul class="list">{fresh.map((q) => <li key={q.id}><div class="grow"><div class="t">Someone new to pay</div><div class="soft small num">{cut(q.addr)}, in {until(q.readyAt - eng.now)}</div></div><button class="btn line small" onClick={() => act(() => eng.friendRefusePayee(q.id), "Refused")}>Refuse</button></li>)}
      {cs.map((c) => { const q = p.pending[c]!; return <li key={c}><div class="grow"><div class="t">{T[c]}</div><div class="soft small">{q.at > eng.now ? `In ${until(q.at - eng.now)}` : "Can be used now"}{c === "limit" ? ". You can't see the number" : ""}</div></div>{c === "close" ? (q.extended ? <span class="small soft">More time asked</span> : <button class="btn line small" onClick={() => act(() => eng.friendMoreTime(), `Added ${days(p.changeWait)}`)}>Ask for more time</button>) : <button class="btn line small" onClick={() => act(() => eng.friendRefuse(c), "Refused")}>Refuse</button>}</li>; })}</ul>
  </Frame>;
}
function AnyoneEyes() {
  const p = eng.plan!, name = (id: string) => p.payees.find((q) => q.id === id)?.addr;
  return <Frame level={0.8} label="A calm sea. The amounts are sealed." said={<SealedBig under="is all anyone else sees" />}>
    <div class="stack"><H>What everyone else can see</H><p class="soft">{p.refusals ? `${p.refusals === 1 ? "One payment" : p.refusals + " payments"} below ${p.refusals === 1 ? "was" : "were"} refused. The record doesn't show which.` : "Who and when are public. How much never is."}</p></div>
    <dl class="dl"><div><dt>Wallet</dt><dd class="num">{cut(YOU)}</dd></div><div><dt>Put away</dt><dd><Sealed /></dd></div><div><dt>Weekly limit</dt><dd><Sealed /></dd></div><div><dt>Wait for someone new</dt><dd>{days(p.payeeWait)}</dd></div><div><dt>Wait to loosen a rule</dt><dd>{days(p.changeWait)}</dd></div>{p.friend && <div><dt>Friend</dt><dd class="num">{cut(FRIEND)}</dd></div>}</dl>
    <section><h2>Payments</h2>{p.history.length ? <ul class="list">{p.history.slice(0, 8).map((e) => <li><div class="grow"><div class="t num">{name(e.payeeId) ? cut(name(e.payeeId)!) : "Removed address"}</div><div class="soft small">{shortDay(e.at)}, {clock(e.at)}</div></div><Sealed /></li>)}</ul> : <p class="soft" style="margin-top:8px">No payments yet.</p>}</section>
  </Frame>;
}

render(<App />, document.getElementById("root")!);
