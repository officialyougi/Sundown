import { h, Fragment, type ComponentChildren as Kids } from "preact"; import { useEffect, useRef, useState } from "preact/hooks"; import { DaySky } from "./sky";
const CONTRACT = "https://testnet.bscscan.com/address/0x986de86a32fac8d8b2b96a908f6935d986bfaf07", CODE = "https://github.com/officialyougi/sundown";
export interface Doors { connect: () => void; look: () => void }

// One day, told by scrolling. `at` is the sun: 1 is high, 0 is on the water. `night` is how dark it is.
const DAY = [
  { at: 1, night: 0, time: "", title: "", text: "" },
  { at: 0.9, night: 0, time: "10:00", title: "In the morning, you know your limit", text: "Put money away and choose what you can spend in a week. You're making a promise on a clear head." },
  { at: 0.55, night: 0, time: "17:30", title: "All week, it's just your money", text: "Pay for rent, food and friends like you always do. The sun shows how much you have left." },
  { at: 0.2, night: 0, time: "23:40", title: "Then it gets late", text: "You're tired, or upset, or sure that this time is different. You reach for $200." },
  { at: 0, night: 1, time: "02:00", title: "The answer is no", text: "Nothing moves. There's no lecture either, just the note you wrote to yourself that morning." },
  { at: 0, night: 1, time: "02:01", title: "And you can't undo it tonight", text: "You can ask for a higher limit, but it takes the days you chose. By then it's morning, and you can decide again." }];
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
    <div class={"cap hero" + (i === 0 ? " on" : "")}><h1 tabIndex={-1}>The spending limit you can't talk yourself out of</h1><p>Set your limit while you're calm. Sundown holds you to it at 2am, and keeps your limit and balance sealed.</p><div class="row"><button class="btn" onClick={connect}>Set my limit</button><button class="btn line" onClick={look}>Look around first</button></div></div>
    {DAY.slice(1).map((d, x) => <div class={"cap" + (i === x + 1 ? " on" : "")}><span class="time">{d.time}</span><h2>{d.title}</h2><p>{d.text}</p></div>)}
    <div class={i ? "" : "first"}><Phone i={i} /></div></div></section>;
}

const TRIES = [
  ["Raise my limit", "Ask again in 3 days", "Lowering your limit works at once. Raising it waits as long as you decided, and your friend can refuse."],
  ["Pay someone new", "They wait 2 days first", "A new casino, a new trader or a new face can't be paid on the spot. Your friend can take them off the list."],
  ["Take everything out", "It's yours, in 3 days", "You can always leave with all your money. Your friend can add one more wait. Nobody can stop you."],
  ["Make the waits shorter", "That waits too", "Making a wait longer is instant. Making it shorter has to sit through the wait you have now."],
  ["Remove my friend", "They'll know", "It takes the full wait, and they can refuse. So you can't quietly drop the person who says no."],
  ["Keep an approved change for later", "It expires in 2 days", "You can't get a yes today and save it for a bad night."]];
function Break() {
  const [i, set] = useState(0);
  return <section class="break" id="how"><div class="w"><h2>Go on, try to break it</h2><p class="lead">These are the ways people talk themselves out of a promise. The contract has an answer for each one.</p>
    <div class="tries"><div class="tl" role="group" aria-label="Ways to break it">{TRIES.map(([t], k) => <button aria-pressed={i === k} onClick={() => set(k)}>{t}</button>)}</div><div class="ta" aria-live="polite" key={i}><p class="says">{TRIES[i][1]}</p><p>{TRIES[i][2]}</p></div></div></div></section>;
}
const PAY = [["Groceries", "0x3c1f…88a2", "Mon 18:20", "$30"], ["Dinner with Ada", "0x91be…04d7", "Tue 20:05", "$15"], ["Lucky Spin", "0x5e02…c91b", "Wed 02:00", "Refused $200"], ["My own wallet", "0xa7d4…6f10", "Thu 12:41", "$20"]];
function See() {
  const [me, set] = useState(false), Seal = () => <i class="sealed" role="img" aria-label="Sealed" />;
  return <section class="see" id="see"><div class="w split"><div><h2>Your worst night stays yours</h2><p class="lead">On most blockchains, a refused payment would be public for good. In Sundown, amounts are sealed before they leave your device. A refusal looks like any other payment.</p>
    <div class="picks" role="radiogroup" aria-label="Who is looking">{[["Everyone else", false], ["You", true]].map(([t, v]) => <label><input type="radio" name="who" checked={me === v} onChange={() => set(v as boolean)} /><span>{t}</span></label>)}</div></div>
    <div class={"ledger" + (me ? " me" : "")}><div class="lh"><span>Put away</span>{me ? <b>$435</b> : <Seal />}</div><div class="lh"><span>Weekly limit</span>{me ? <b>$100</b> : <Seal />}</div>
      <ul>{PAY.map(([n, a, w, v]) => <li><span class="grow"><b class={me ? "" : "num"}>{me ? n : a}</b><small>{w}</small></span>{me ? <b class={v[0] === "R" ? "no" : ""}>{v}</b> : <Seal />}</li>)}</ul></div></div>
    <p class="w fine">Still public: wallet addresses, when you try to pay, and how long your waits are. Whoever you pay can see what they received, even if it's zero.</p></section>;
}
const ASK: [string, Kids][] = [
  ["What if I really need the money?", "You can spend up to your limit every week. For more, ask to take everything out. It comes back after the wait you chose. Your friend can add one more wait, and that's all."],
  ["What if my friend stops answering?", "Nothing gets stuck. If they do nothing, the wait runs out and your change goes through."],
  ["Can't I just use another wallet?", "Yes. Sundown only guards the money you put inside it. It works best when that's the money you'd regret losing."],
  ["Can you see my numbers, or take my money?", "No. There's no owner, no admin and no way to change the contract, for us or anyone. Only your wallet can open your numbers."],
  ["How can it check a number it can't see?", "It uses Zama's encryption, which lets a contract compare sealed numbers without opening them. It works out whether you're over your limit, but never learns the amount."],
  ["What do I need to start?", <>A wallet like MetaMask. Sundown is live on BNB Testnet, and it gives you $1,000 in testnet dollars to lock, so you can feel how it holds without risking your own money.</>]];

export function Landing(d: Doors) {
  return <div class="land"><header class="top"><a class="brand" href="#">Sundown</a><div class="links"><a href="#how" onClick={jump}>How it holds</a><a href="#see" onClick={jump}>Who can see</a><a href="#ask" onClick={jump}>Questions</a><button class="btn small" onClick={d.connect}>Open Sundown</button></div></header>
    <main><Day {...d} /><Break /><See />
      <section class="pal"><div class="w split"><h2>Ask one person to say no with you</h2><div><p class="lead">Pick someone you'd listen to. You send them a link, and they use their own wallet.</p><div class="cc"><div><h3>They can</h3><ul><li>Refuse someone new</li><li>Refuse a looser rule</li><li>Slow you down once when you leave</li></ul></div><div><h3>They can't</h3><ul><li>See a single amount</li><li>Touch your money</li><li>Keep you locked in</li></ul></div></div><p class="fine">Or do it alone. A friend is optional.</p></div></div></section>
      <section class="own"><div class="w"><h2>No company in the middle</h2><div class="three"><div><h3>Nobody holds your money but the contract</h3><p>It follows your rules and has no owner. We can't move, freeze or read anything.</p></div><div><h3>Nobody can change it</h3><p>There's no upgrade button and no fee. What's there today is what stays there.</p></div><div><h3>Anyone can check it</h3><p>The code is public and has 27 tests, including ones that try to cheat it. <a href={CONTRACT} target="_blank" rel="noreferrer">See the contract</a> or <a href={CODE} target="_blank" rel="noreferrer">read the code</a>.</p></div></div></div></section>
      <section class="ask" id="ask"><div class="w split"><h2>Questions</h2><div>{ASK.map(([q, a]) => <details><summary>{q}</summary><p>{a}</p></details>)}</div></div></section>
      <section class="dawn"><DaySky at={0.62} night={0} shape={innerWidth / Math.max(innerHeight * 0.92, 640)} /><div class="w"><h2>Decide while the sun is up</h2><p>It takes about three minutes. You only need a wallet.</p><div class="row"><button class="btn" onClick={d.connect}>Set my limit</button><button class="btn line" onClick={d.look}>Look around first</button></div></div></section></main>
    <footer class="foot"><span class="brand">Sundown</span><p>Live on BNB Testnet. Sealed with Zama.</p><a href={CODE} target="_blank" rel="noreferrer">Code</a></footer></div>;
}
const jump = (e: Event) => { e.preventDefault(); document.querySelector((e.currentTarget as HTMLAnchorElement).getAttribute("href")!)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
