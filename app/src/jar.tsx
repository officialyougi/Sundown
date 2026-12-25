import { h, Fragment } from "preact";
const ink = "#1f1838", skin = "#8f5233", nail = "#e9b08f";
/** A hand reaching down. The fingertips are at 0,0 and the arm runs up and off the screen. */
const Hand = ({ night }: { night: boolean }) => <g>
  <path d="M-46-1400h92v1262h-92z" fill={night ? "#5b7be0" : "#ffd166"} />{night && Array.from({ length: 21 }, (_, i) => <path d={`M-46 ${-190 - i * 60}h92v22h-92z`} fill="#fff" />)}<path d="M-54-154h108v34H-54z" fill={night ? "#fff" : "#f2a93b"} />
  <path d="M-34-124h68v64q0 14-14 14h-40q-14 0-14-14z" fill={skin} /><path d="M-34-96q-26 8-26 40v18q0 9 9 9t9-9v-16q0-10 10-12z" fill={skin} />
  {[-25, -8.5, 8, 24.5].map((x, i) => <><path d={`M${x} -56V${[-14, -4, -6, -18][i]}`} stroke={skin} stroke-width="16" stroke-linecap="round" /><path d={`M${x} ${[-14, -4, -6, -18][i]}v1`} stroke={nail} stroke-width="8" stroke-linecap="round" /></>)}</g>;
const Note = ({ x, y, r = 0, w = 118 }: { x: number; y: number; r?: number; w?: number }) => <g transform={`translate(${x} ${y}) rotate(${r})`}><path d={`M0 0h${w}v56H0z`} fill="#2f9e6b" /><path d={`M7 7h${w - 14}v42H7z`} fill="none" stroke="#bff0d5" stroke-width="3" /><circle cx={w / 2} cy="28" r="13" fill="#bff0d5" /></g>;
const LABEL = [["$500", "do not touch"], ["$100", "a week"], ["$55", "left this week"], ["$55", "left this week"], ["$435", "still here"], ["3 days", "then ask again"]];
const HAND = ["just $200…", "", "", "just $200…", "ow!", "pleeease"], JAR = ["No.", "", "", "", "No.", "Go to bed."];
const Say = ({ x, y, w, t, me }: { x: number; y: number; w: number; t: string; me?: boolean }) => <g class={me ? "say hs" : "say js"}><path d={me ? `M${x + 24} ${y}h${w - 48}q24 0 24 24v20q0 24-24 24h-${w - 48}q-24 0-24-24v-20q0-24 24-24z` : `M${x + 24} ${y}h${w - 48}q24 0 24 24v26q0 24-24 24h-${w - 48}q-24 0-24-24v-26q0-24 24-24z`} fill={me ? "#fff" : "#ffd23d"} /><path d={me ? `M${x + w - 34} ${y + 62}l26 24-2-34z` : `M${x + w - 62} ${y + 68}l30 30 4-34z`} fill={me ? "#fff" : "#ffd23d"} /><text x={x + w / 2} y={y + (me ? 44 : 50)} text-anchor="middle" font-size={me ? 29 : 38} font-weight={me ? 600 : 700} fill={ink}>{t}</text></g>;

/** The whole product without words: a jar of money, a hand that knows better by day and worse by night, and a lid. */
export function Jar({ i }: { i: number }) {
  const night = i !== 1 && i !== 2;
  return <svg class={`jar j${i}`} viewBox="0 0 460 600" aria-hidden="true">
    <path d="M-20 548h2400v26H-20z" fill="#8a4b2f" /><path d="M-20 574h2400v10H-20z" fill="#5f2f1d" />{[30, 330, 630, 930, 1230].map((x) => <path d={`M${x} 584h30v600h-30z`} fill="#5f2f1d" />)}
    <g class="inside"><Note x={106} y={476} r={-3} w={150} /><Note x={206} y={470} r={5} w={150} /><Note x={120} y={430} r={8} w={150} /><Note x={196} y={420} r={-7} w={150} /><g class="top1"><Note x={112} y={388} r={-9} w={140} /><Note x={214} y={378} r={10} w={136} /></g></g>
    <g class="arm"><g class="reach"><g class="held"><Note x={-58} y={-22} r={-6} /><text x="0" y="14" /></g><Hand night={night} /></g></g>
    <path d="M116 262h228q0 22 22 34 26 16 26 50v158q0 44-44 44H112q-44 0-44-44V346q0-34 26-50 22-12 22-34z" fill="#fff" fill-opacity=".34" stroke={ink} stroke-width="9" stroke-linejoin="round" /><path d="M92 352v120" stroke="#fff" stroke-width="11" stroke-linecap="round" opacity=".85" />
    <g class="tagc"><path d="M122 372h216v104H122z" fill="#fff" stroke={ink} stroke-width="6" stroke-linejoin="round" />{LABEL.map(([a, b], k) => <g class={"lt" + (k === i ? " on" : "")}><text x="230" y="424" text-anchor="middle" font-size="46" font-weight="700" fill={ink}>{a}</text><text x="230" y="459" text-anchor="middle" font-size="24" font-weight="500" fill={ink}>{b}</text></g>)}</g>
    <g class="lid"><path d="M98 214h264q12 0 12 12v34q0 12-12 12H98q-12 0-12-12v-34q0-12 12-12z" fill="#ff5a3c" stroke={ink} stroke-width="9" /><path d="M112 232v22M142 232v22M172 232v22M202 232v22M232 232v22M262 232v22M292 232v22M322 232v22M350 232v22" stroke={ink} stroke-width="5" opacity=".35" /><path d="M206 214v-18q0-10 10-10h28q10 0 10 10v18" fill="#ff5a3c" stroke={ink} stroke-width="9" /></g>
    <g class="bonk" stroke="#ffd166" stroke-width="9" stroke-linecap="round"><path d="M168 156l-18-26M230 144v-32M292 156l18-26" /></g>
    {HAND[i] && <Say key={"h" + i} me x={i === 4 ? 40 : 6} y={46} w={i === 4 ? 120 : 208} t={HAND[i]} />}{JAR[i] && <Say key={"j" + i} x={i === 5 ? -66 : -44} y={i === 5 ? 160 : 168} w={i === 5 ? 232 : 124} t={JAR[i]} />}
  </svg>;
}
