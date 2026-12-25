import { h } from "preact";
// The one picture in the product. The sun's height is what is left this week. At zero it sets.
type RGB = [number, number, number];
const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB;
const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`; };
const STOPS = [ // level 1 (all left) to 0 (nothing left)
  { l: 1, sky: "#8fd2f4", r1: "#abdff5", r2: "#c8ebf5", r3: "#e4f5f1", sun: "#ff5a3c", sea: "#1c7f86", seaLine: "#3c9a9b", land: "#125a66" },
  { l: 0.68, sky: "#a9dfe6", r1: "#c4e8e2", r2: "#dff0d9", r3: "#fbf5cf", sun: "#ff5636", sea: "#22808a", seaLine: "#4a9da0", land: "#16596a" },
  { l: 0.42, sky: "#ffc48a", r1: "#ffd296", r2: "#ffe0a6", r3: "#fff0c2", sun: "#ff4b2e", sea: "#35718a", seaLine: "#6c96a3", land: "#22506b" },
  { l: 0.2, sky: "#ee8480", r1: "#f59a80", r2: "#fbb285", r3: "#ffcf96", sun: "#ff4429", sea: "#3d5583", seaLine: "#7d7a9c", land: "#263a63" },
  { l: 0, sky: "#8a4a80", r1: "#a95583", r2: "#cc6480", r3: "#ee7a72", sun: "#ff4127", sea: "#3a3568", seaLine: "#7a4f80", land: "#2a2450" },
];
const NIGHT = { sky: "#1f1a4d", r1: "#28225c", r2: "#322b6b", r3: "#3e367b", sun: "#ff4127", sea: "#151138", seaLine: "#3e367b", land: "#0f0c2c" };
function palette(level: number) {
  const i = Math.max(0, Math.min(STOPS.length - 2, STOPS.findIndex((x) => x.l <= level) - 1)), a = STOPS[i], b = STOPS[i + 1], t = (a.l - level) / (a.l - b.l);
  const out: any = {}; for (const k of Object.keys(NIGHT) as (keyof typeof NIGHT)[]) out[k] = mix(a[k], b[k], t); return out as typeof NIGHT;
}
export const nightColors = NIGHT;
const STARS = [[70, 90, 2.4], [160, 44, 1.6], [250, 130, 2], [330, 60, 2.6], [96, 220, 1.6], [420, 170, 1.8], [500, 50, 2], [560, 230, 2.4], [650, 110, 1.6], [735, 60, 2.2], [745, 260, 1.8], [200, 280, 1.8]];

export function Sky({ level, night, live, label }: { level: number; night?: boolean; live?: boolean; label: string }) {
  const L = Math.max(0, Math.min(1, level)), c = night ? NIGHT : palette(L);
  const horizon = 430, sunY = night ? 560 : horizon + 30 - L * 240;
  return (
    <svg class={"sky" + (live ? " live" : "")} viewBox="0 0 800 600" preserveAspectRatio="xMidYMax slice" role="img" aria-label={label}>
      <defs><clipPath id="above"><rect x="-400" y="-900" width="1600" height={900 + horizon} /></clipPath></defs>
      <rect class="f" x="-400" y="-900" width="1600" height="1500" style={{ fill: c.sky }} />
      <g clip-path="url(#above)">
        <g class="orb" style={{ transform: `translate(520px, ${night ? 180 : sunY}px)` }}>
          <circle class="f" r="330" style={{ fill: c.r1 }} /><circle class="f" r="235" style={{ fill: c.r2 }} /><circle class="f" r="150" style={{ fill: c.r3 }} />
        </g>
        <g class="stars" style={{ opacity: night ? 1 : 0 }}>{STARS.map(([x, y, r]) => <circle cx={x} cy={y} r={r} />)}</g>
        <g class="orb" style={{ transform: `translate(520px, ${sunY}px)` }}><circle class="f" r="84" style={{ fill: c.sun }} /></g>
        <g class="orb moon" style={{ transform: `translate(520px, ${night ? 180 : 560}px)`, opacity: night ? 1 : 0 }}>
          <circle r="66" fill="#fbf1ea" /><circle cx="-20" cy="-14" r="11" fill="#ecdcdc" /><circle cx="18" cy="20" r="16" fill="#ecdcdc" /><circle cx="26" cy="-26" r="7" fill="#ecdcdc" />
        </g>
      </g>
      <rect class="f" x="-400" y={horizon} width="1600" height="400" style={{ fill: c.sea }} />
      <path class="f hill" d={`M-400 ${horizon} L-40 ${horizon} C 40 ${horizon - 6} 70 ${horizon - 40} 130 ${horizon - 46} C 190 ${horizon - 52} 230 ${horizon - 14} 330 ${horizon} L330 ${horizon + 4} L-400 ${horizon + 4}Z`} style={{ fill: c.land }} />
      <g class="glint" style={{ opacity: night ? 0.55 : 0.35 + L * 0.65 }}>
        {[[452, 446, 136], [470, 466, 100], [436, 486, 168], [484, 508, 72], [448, 530, 144], [476, 556, 88]].map(([x, y, w]) =>
          <rect class="f" x={x} y={y} width={w} height="7" rx="3.5" style={{ fill: night ? "#fbf1ea" : c.sun }} />)}
      </g>
      {[[60, 470, 120], [210, 520, 90], [-120, 540, 160], [640, 480, 110], [690, 540, 150]].map(([x, y, w]) => <rect class="f" x={x} y={y} width={w} height="5" rx="2.5" style={{ fill: c.seaLine }} />)}
    </svg>
  );
}
