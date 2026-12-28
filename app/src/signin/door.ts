// The front door. Email or Google for anyone, or the crypto wallet you already have.
export type Eth = { request(a: { method: string; params?: unknown[] }): Promise<any>; on?(e: string, f: () => void): void; who?: string };
type Way = { chain: number; rpc: string; color: string; dark: boolean };
type Kit = { email(w: Way, returning: boolean, open: () => void): Promise<Eth>; phone(w: Way, open: () => void): Promise<Eth>; out(w: Way): Promise<void> };
export type Look = Way & { title: string; line: string; email: boolean };
const KEY = "door", q = new URLSearchParams(location.search);
/** True when Google has just sent the person back to us. */
export const returning = q.has("privy_oauth_code") && q.has("privy_oauth_state");
if (returning) try { const h = sessionStorage.getItem("door.hash"); if (h && !location.hash) history.replaceState(null, "", location.pathname + location.search + h); } catch { /* nothing saved */ }
const own = () => (window as any).ethereum as Eth | undefined, note = (v?: string) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* ask again next time */ } };
export const byEmail = () => { try { return localStorage.getItem(KEY) === "email"; } catch { return false; } };
const load = (): Promise<Kit> => { const at = "./signin/kit.js"; return import(/* the sign-in kit */ at); };
const closed = () => Object.assign(new Error("closed"), { code: 4001, closed: true });

function ask(l: Look): Promise<"email" | "wallet" | "phone"> {
  return new Promise((ok, bad) => {
    const d = document.createElement("dialog"), add = (tag: string, cls: string, text: string, go?: "email" | "wallet" | "phone" | "x") => { const n = document.createElement(tag); n.className = cls; n.textContent = text; if (go) { (n as HTMLButtonElement).type = "button"; n.onclick = () => { if (go === "x") { d.close(); return bad(closed()); } if (go === "wallet") d.close(); ok(go); }; } d.append(n); return n; };
    d.className = "door"; add("button", "doorx", "×", "x").setAttribute("aria-label", "Close"); const h = add("h2", "", l.title); h.id = "door-t"; d.setAttribute("aria-labelledby", "door-t"); add("p", "", l.line);
    add("button", "btn doorgo", "Continue with email or Google", "email"); add("button", "btn doorwallet", "I have a crypto wallet", own() ? "wallet" : "phone"); if (own()) add("button", "doorphone", "It's on my phone", "phone");
    add("p", "doorfine", "New to crypto? Use your email. No password, no app, nothing to set up.");
    d.oncancel = () => bad(closed()); d.onclose = () => d.remove(); d.onclick = (e) => { if (e.target === d && !d.classList.contains("busy")) { d.close(); bad(closed()); } }; document.body.append(d); d.showModal();
  });
}
/** Something to look at while the sign-in loads. */
function hold(): () => void {
  let d = document.querySelector<HTMLDialogElement>("dialog.door"); const fresh = !d; d ??= document.createElement("dialog"); d.className = "door busy"; d.replaceChildren(); d.oncancel = (e) => e.preventDefault(); d.onclose = () => d!.remove();
  const s = document.createElement("i"), h = document.createElement("h2"); h.textContent = "One moment…"; h.setAttribute("role", "status"); d.append(s, h); if (fresh) { document.body.append(d); d.showModal(); } return () => { if (d!.open) d!.close(); };
}
const slow = (x: any) => { if (x?.closed || x?.code === 4001) throw x; console.warn("Sign-in:", x?.message ?? x); throw Object.assign(new Error("signin"), { signin: true }); };
/** `how` skips the question when the page has already asked it. */
export async function enter(l: Look, how?: "email" | "wallet"): Promise<Eth> {
  let pick: "email" | "wallet" | "phone" = how === "email" ? "email" : how === "wallet" || !l.email ? own() ? "wallet" : "phone" : returning || byEmail() ? "email" : await ask(l);
  if (pick === "wallet") return own()!;
  const done = hold(); try {
    const kit = await load(); if (pick === "phone") return await kit.phone(l, done);
    try { sessionStorage.setItem("door.hash", location.hash); } catch { /* only matters for Google */ } note("email"); return await kit.email(l, returning, done);
  } catch (x) { if (pick === "email") note(); return slow(x); } finally { done(); }
}
export async function leave(l: Way) { if (!byEmail()) return; note(); try { await (await load()).out(l); } catch { /* the browser forgets it anyway */ } }
export const DOORWORDS = "The sign-in window didn't open. Check your connection, or turn off your ad blocker for this site, then try again.";
