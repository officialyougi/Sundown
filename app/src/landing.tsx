import { h, Fragment, type ComponentChildren as Kids } from "preact"; import { useEffect, useRef, useState } from "preact/hooks"; import { DaySky } from "./sky";
const CONTRACT = "https://testnet.bscscan.com/address/0x986de86a32fac8d8b2b96a908f6935d986bfaf07";
export interface Doors { connect: () => void; look: () => void }

// One day, told by scrolling. `at` is the sun: 1 is high, 0 is on the water. `night` is how dark it is.
const DAY = [
  { at: 1, night: 0, time: "", title: "", text: "" },
  { at: 0.9, night: 0, time: "10:00", title: "Morning you is smart", text: "\u201c$100 a week. That's plenty.\u201d You lock it in and feel great about it." },
  { at: 0.55, night: 0, time: "17:30", title: "Daytime you is fine", text: "Groceries. Dinner with Ada. Spend away, it's your money." },
  { at: 0.2, night: 0, time: "23:40", title: "Night you has an idea", text: "It's a terrible idea. It costs $200." },
  { at: 0, night: 1, time: "02:00", title: "Sundown says no", text: "No lecture. Just a little note from morning you." },
  { at: 0, night: 1, time: "02:01", title: "\u201cFine. Raise my limit.\u201d", text: "Sure! Come back in 3 days. Funny how it never seems worth it by then." }];
const screenShape = (): [boolean, number, boolean] => [innerWidth <= 900, innerWidth / innerHeight, innerHeight < 740];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const Row = ({ a, b }: { a: Kids; b: Kids }) => <div class="pr"><span>{a}</span><b>{b}</b></div>;
/** The real screens, small. The words beside them say the same thing, so they are hidden from screen readers. */
function Phone({ i }: { i: number }) {
  const S = [
    <><div class="pt">$500 put away</div><div class="pb">$100</div><p>left this week</p><Row a="Someone new waits" b="2 days" /><Row a="Says no with you" b="Maya" /><div class="pbtn">Pay someone</div></>,
    <><div class="pt">Your rules</div><Row a="Weekly limit" b="$100" /><Row a="Someone new waits" b="2 days" /><Row a="A looser rule waits" b="3 days" /><Row a="Says no with you" b="Maya" /><div class="pbtn">Turn on my lock</div></>,
    <><div class="pt">This week</div><div class="pb">$55</div><p>left, of $100</p><Row a="Groceries" b="$30" /><Row a="Dinner with Ada" b="$15" /><div class="pbtn">Pay someone</div></>,
    <><div class="pt">Pay someone</div><div class="pb">$200</div><p>$145 more than you have left</p><Row a="To" b="Lucky Spin" /><div class="pbtn">Try to pay $200</div></>,
    <><div class="pb no">No</div><p>Nothing moved.</p><p class="small">You wrote this on Tuesday, at 10:04:</p><p class="pn">Close the phone, drink some water, go to bed.</p><div class="pbtn">Leave it</div></>,
    <><div class="pt">Raise limit to $500</div><div class="pbar"><i /></div><p>3 days to go. Ready Friday at 02:01.</p><Row a="Maya can refuse" b="Until then" /><div class="pbtn">Drop this change</div></>];
  return <div class={"phone" + (i > 3 ? " dark" : "")} aria-hidden="true">{S.map((s, k) => <div class={"ps" + (k === i ? " on" : "")}>{s}</div>)}</div>;
}
function Day({ connect, look }: Doors) {
  const box = useRef<HTMLElement>(null), [p, set] = useState(0), [[narrow, shape, short], size] = useState(screenShape()), n = DAY.length - 1;
  useEffect(() => { let f = 0; const on = () => { cancelAnimationFrame(f); f = requestAnimationFrame(() => { const b = box.current; if (!b) return; size((o) => { const s = screenShape(); return s.every((v, j) => v === o[j]) ? o : s; }); const r = b.getBoundingClientRect(); set(Math.max(0, Math.min(1, -r.top / (r.height - innerHeight))) * n); }); }; on(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on); return () => { cancelAnimationFrame(f); removeEventListener("scroll", on); removeEventListener("resize", on); }; }, []);
  const i = Math.min(n, Math.round(p)), k = Math.min(n - 1, Math.floor(p)), t = p - k, s = t * t * (3 - 2 * t), at = lerp(DAY[k].at, DAY[k + 1].at, s), night = lerp(DAY[k].night, DAY[k + 1].night, s);
  return <section class="day" ref={box} style={{ height: `${n * 85 + 100}vh` }}><div class={"stick" + (night > 0.45 ? " dark" : "")}>
    <DaySky at={narrow && short && k === 0 ? at * lerp(0.35, 1, s) : at} night={night} narrow={narrow} shape={shape} />
    <div class={"cap hero" + (i === 0 ? " on" : "")}><h1 tabIndex={-1}>Stop 2am you from spending it all</h1><p>Pick a weekly limit while you're thinking straight. Later, when you're not, Sundown just says no.</p><div class="row"><button class="btn" onClick={connect}>Set my limit</button><button class="btn line" onClick={look}>Play with it first</button></div></div>
    {DAY.slice(1).map((d, x) => <div class={"cap" + (i === x + 1 ? " on" : "")}><span class="time">{d.time}</span><h2>{d.title}</h2><p>{d.text}</p></div>)}
    <div class={i ? "" : "first"}><Phone i={i} /></div></div></section>;
}

// The rules, as an argument you can't win. Every answer is what the contract really does with the example waits.
const TRIES: [string, string[]][] = [
  ["Just raise my limit a bit", ["Happy to.", "In 3 days. If you still want it."]],
  ["It's a new site, trust me", ["Never met them.", "New people wait 2 days."]],
  ["It's MY money. Give me all of it", ["It is! All yours.", "In 3 days."]],
  ["Then I'm removing Maya", ["She'll find out.", "And she's allowed to say no."]],
  ["OK, make the wait shorter", ["Sure. That takes 3 days too."]]];
const quiet = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function Argue({ connect }: { connect: () => void }) {
  const [said, say] = useState<{ me: boolean; t: string }[]>([{ me: true, t: "send $200 to Lucky Spin" }, { me: false, t: "No." }]), [used, use] = useState<number[]>([]), [busy, setBusy] = useState(false), [bye, setBye] = useState(false), log = useRef<HTMLDivElement>(null), ts = useRef<number[]>([]);
  useEffect(() => () => ts.current.forEach(clearTimeout), []); useEffect(() => { log.current?.scrollTo({ top: 1e5, behavior: quiet() ? "auto" : "smooth" }); }, [said, busy]);
  const talk = (t: string, back: string[], end = false) => { if (busy) return; setBusy(true); say((s) => [...s, { me: true, t }]); const gap = quiet() ? 10 : 850; back.forEach((b, k) => ts.current.push(setTimeout(() => { say((s) => [...s, { me: false, t: b }]); if (k === back.length - 1) { setBusy(false); if (end) setBye(true); } }, gap * (k + 1)) as unknown as number)); };
  const left = TRIES.map((t, k) => [t, k] as const).filter(([, k]) => !used.includes(k));
  return <section class="break" id="how"><div class="w argue"><div class="plead"><h2>Go on, sweet-talk it</h2><p class="lead">It's 2am. You want to send $200. Try your best excuse.</p>
      <div class="lines">{!bye && left.map(([[t, back], k]) => <button disabled={busy} onClick={() => { use([...used, k]); talk(t, back); }}>{t}</button>)}{!bye && used.length > 1 && <button class="bye" disabled={busy} onClick={() => talk("ugh. goodnight", ["Goodnight.", "Your $435 is still here."], true)}>Ugh. Goodnight</button>}
        {bye && <><p class="won">You lost the argument and kept the money.</p><button class="btn" onClick={connect}>Set my limit</button></>}</div></div>
    <div class="chat"><div class="chead"><i /><b>Sundown</b><span>02:00</span></div><div class="clog" ref={log} role="log" aria-label="Your argument with Sundown">{said.map((m) => <p class={m.me ? "me" : "it"}>{m.t}</p>)}{busy && <p class="it dots" aria-hidden="true"><i /><i /><i /></p>}</div><p class="cnote">It won't really text you back. It just says no.</p></div></div></section>;
}
const PAY = [["Groceries", "0x3c1f…88a2", "Mon 18:20", "$30"], ["Dinner with Ada", "0x91be…04d7", "Tue 20:05", "$15"], ["Lucky Spin", "0x5e02…c91b", "Wed 02:00", "Refused $200"], ["My own wallet", "0xa7d4…6f10", "Thu 12:41", "$20"]];
function See() {
  const [me, set] = useState(false), Seal = () => <i class="sealed" role="img" aria-label="Sealed" />;
  return <section class="see" id="see"><div class="w split"><div><h2>Nobody has to know</h2><p class="lead">Not how much you have. Not your limit. Not what you tried at 2am. Other people just see black bars.</p>
    <div class="picks" role="radiogroup" aria-label="Who is looking">{[["Everyone else", false], ["You", true]].map(([t, v]) => <label><input type="radio" name="who" checked={me === v} onChange={() => set(v as boolean)} /><span>{t}</span></label>)}</div></div>
    <div class={"ledger" + (me ? " me" : "")}><div class="lh"><span>Put away</span>{me ? <b>$435</b> : <Seal />}</div><div class="lh"><span>Weekly limit</span>{me ? <b>$100</b> : <Seal />}</div>
      <ul>{PAY.map(([n, a, w, v]) => <li><span class="grow"><b class={me ? "" : "num"}>{me ? n : a}</b><small>{w}</small></span>{me ? <b class={v[0] === "R" ? "no" : ""}>{v}</b> : <Seal />}</li>)}</ul></div></div>
    <p class="w fine">What people can still see: your wallet address, when you tried to pay, and how long your waits are. Whoever you pay sees what they got, even if it's nothing.</p></section>;
}
const ASK: [string, Kids][] = [
  ["What if I really need the money?", "Then take it. You can always spend up to your limit, or ask for everything back and get it after your wait. It's your money. Sundown only makes you sleep on it."],
  ["What if Maya never answers?", "Nothing gets stuck. If your friend stays quiet, the wait runs out and your change goes through."],
  ["Can't I just use another wallet?", "Yep. Sundown only guards what you put in it. So put in the money you'd be sad to lose."],
  ["Can you see my money, or take it?", <>No and no. There's no boss here, not even us. Nobody can change the rules, and you can <a href={CONTRACT} target="_blank" rel="noreferrer">look at the contract yourself</a>.</>],
  ["How does it say no without seeing the number?", "Clever maths from a company called Zama. It can tell that you're over your limit without ever learning the amount."],
  ["What do I need?", "A wallet like MetaMask. Sundown runs on BNB Testnet and hands you $1,000 in test dollars, so you can try your worst for free."]];

export function Landing(d: Doors) {
  return <div class="land"><header class="top"><a class="brand" href="#">Sundown</a><div class="links"><a href="#how" onClick={jump}>Sweet-talk it</a><a href="#see" onClick={jump}>Who can see</a><a href="#ask" onClick={jump}>Questions</a><button class="btn small" onClick={d.connect}>Open Sundown</button></div></header>
    <main><Day {...d} /><Argue connect={d.connect} /><See />
      <section class="pal"><div class="w split"><h2>Bring a friend who isn't scared of you</h2><div><p class="lead">You know the one. When you try to change the rules, they can say no too.</p><ul class="friend"><li>They can't see your money.</li><li>They can't touch your money.</li><li>They can't keep you locked in.</li><li><b>They can say "absolutely not".</b></li></ul><p class="fine">No friend like that? Sundown works fine on its own.</p></div></div></section>
      <section class="ask" id="ask"><div class="w split"><h2>Questions</h2><div>{ASK.map(([q, a]) => <details><summary>{q}</summary><p>{a}</p></details>)}</div></div></section>
      <section class="dawn"><DaySky at={0.62} night={0} shape={innerWidth / Math.max(innerHeight * 0.92, 640)} /><div class="w"><h2>Do it now, while you're sensible</h2><p>Three minutes today. A much better 2am.</p><div class="row"><button class="btn" onClick={d.connect}>Set my limit</button><button class="btn line" onClick={d.look}>Play with it first</button></div></div></section></main>
    <footer class="foot"><span class="brand">Sundown</span><p>Live on BNB Testnet. Sealed with Zama.</p></footer></div>;
}
const jump = (e: Event) => { e.preventDefault(); document.querySelector((e.currentTarget as HTMLAnchorElement).getAttribute("href")!)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
