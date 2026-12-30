// 작전판 그림. 발견과 선발을 사진이 아니라 SVG 로 그려 첫 HTML 에 그대로 담는다.
// 약속: 금색 말은 이야기의 주인공(또는 왼쪽 팀), 흰 말은 상대, 점선은 움직임이나 비교다.
import { type Pos } from "../config";
import type { Team } from "../engine";
import { statsOf } from "../stats";

export type Draw =
  | { k: "table"; n: number; at: number; name: string }
  | { k: "lanes"; hi: { name: string; rate: number; text: string }; lo: { name: string; rate: number; text: string } }
  | { k: "words"; name: string; hi: { ask: string; rate: number; text: string }; lo: { ask: string; rate: number; text: string } }
  | { k: "upset"; a: { name: string; power: number }; b: { name: string; power: number }; win: number }
  | { k: "ladders"; left: { label: string; rank: number }; right: { label: string; rank: number } }
  | { k: "marks"; n: number; on: number }
  | { k: "jump"; from: number; to: number }
  | { k: "away"; n: number; main: string; other: string; rank: number };

const W = 360, H = 168;
const GOLD = "#e2b13c", WHITE = "#eef3ef", DARK = "#0a120e";
/** 말 하나 */
function Disc({ x, y, r = 13, text, tone = "gold" }: { x: number; y: number; r?: number; text?: string | number; tone?: "gold" | "white" | "empty" }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={tone === "gold" ? GOLD : tone === "white" ? WHITE : "none"} stroke={tone === "empty" ? "#8fae9d" : DARK} strokeWidth={tone === "empty" ? 1.5 : 2} strokeDasharray={tone === "empty" ? "3 3" : undefined} />
      {text != null && <text x={x} y={y + r * 0.36} textAnchor="middle" className="d-big" fontSize={r * 1.05} fill={tone === "empty" ? "#a9c2b4" : DARK}>{text}</text>}
    </g>
  );
}
const T = ({ x, y, size = 13, fill = WHITE, anchor = "middle", children }: { x: number; y: number; size?: number; fill?: string; anchor?: "start" | "middle" | "end"; children: React.ReactNode }) => <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} className="d-text">{children}</text>;
const Dash = ({ d, tip }: { d: string; tip?: boolean }) => <path d={d} fill="none" stroke={WHITE} strokeWidth="2.2" strokeDasharray="6 5" markerEnd={tip ? "url(#tip)" : undefined} />;
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** 그림이 무엇을 말하는지. 그림을 볼 수 없는 사람과 도구가 읽는다. */
export function tellDraw(d: Draw): string {
  switch (d.k) {
    case "table": return `작전판: ${d.n}개의 말이 순위대로 놓여 있고 ${d.at}위 자리의 ${d.name}만 금색`;
    case "lanes": return `작전판: 두 갈래 길. ${d.hi.name}는 골문 쪽 ${Math.round(d.hi.rate * 100)}% 지점(${d.hi.text}), ${d.lo.name}는 ${Math.round(d.lo.rate * 100)}% 지점(${d.lo.text})`;
    case "words": return `작전판: 두 갈래 길. ${d.name}는 “${d.hi.ask}”라고 물으면 골문 앞(${d.hi.text}), “${d.lo.ask}”라고 물으면 ${d.lo.rate ? "뒤처진 자리" : "출발점"}(${d.lo.text})`;
    case "upset": return `작전판: 전력 ${d.a.power}의 작은 금색 말 ${d.a.name}가 전력 ${d.b.power}의 큰 흰 말 ${d.b.name}를 100번 중 ${d.win}번 밀어낸다`;
    case "ladders": return `작전판: 위가 1위, 아래가 50위인 경기장에서 ${d.left.label} ${d.left.rank}위는 맨 위, ${d.right.label} ${d.right.rank}위는 ${d.right.rank > 35 ? "맨 아래쪽" : "아래쪽"}`;
    case "marks": return `작전판: 질문 ${d.n}개 자리 중 ${d.on}개만 금색으로 차 있고 나머지는 비어 있다`;
    case "jump": return `작전판: ${d.from}위 자리에서 ${d.to}위 자리로 이어지는 점선 화살표`;
    case "away": return `작전판: 말 ${d.n}개는 ${d.main} 진영에 모여 있고 하나만 반대편 ${d.other} 골문 앞 ${d.rank}위 자리에 있다`;
  }
}
export function FactArt({ draw: d }: { draw: Draw }) {
  // 묻는 말 그림은 두 갈래 길과 같은 모양이고, 이름 자리에 질문이 온다.
  const lanes = d.k === "lanes" ? d : d.k === "words" ? { hi: { ...d.hi, name: cut(d.hi.ask, 17) }, lo: { ...d.lo, name: cut(d.lo.ask, 17) } } : null;
  return (
    <svg className="tactic" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tellDraw(d)} data-draw={d.k}>
      <title>{tellDraw(d)}</title>
      <defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill={WHITE} /></marker></defs>
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={i * 60} width="60" height={H} fill={i % 2 ? "#174f33" : "#133f29"} />)}
      <g fill="none" stroke="#ffffff" strokeOpacity=".22" strokeWidth="1.5"><rect x="8" y="8" width={W - 16} height={H - 16} /><path d={`M${W / 2} 8V${H - 8}`} /><circle cx={W / 2} cy={H / 2} r="26" /><path d={`M8 ${H / 2 - 34}h30v68h-30M${W - 8} ${H / 2 - 34}h-30v68h30`} /></g>
      {d.k === "table" && Array.from({ length: d.n }, (_, i) => { const col = i % 12, row = Math.floor(i / 12), me = i + 1 === d.at; return <Disc key={i} x={29 + col * 27.5} y={row ? 128 : me ? 74 : 82} r={me ? 17 : 10} text={i + 1} tone={me ? "gold" : "white"} />; })}
      {d.k === "table" && <T x={29 + ((d.at - 1) % 12) * 27.5 < 80 ? 20 : 29 + ((d.at - 1) % 12) * 27.5} y={44} size={17} fill={GOLD} anchor={29 + ((d.at - 1) % 12) * 27.5 < 80 ? "start" : "middle"}>{d.name}</T>}
      {lanes && ([[lanes.hi, 58, "gold"], [lanes.lo, 126, "white"]] as const).map(([v, y, tone]) => { const x = 34 + v.rate * 282; return <g key={v.name}><path d={`M34 ${y}H316`} stroke={WHITE} strokeOpacity=".35" strokeWidth="2" /><path d={`M34 ${y}H${x}`} stroke={tone === "gold" ? GOLD : WHITE} strokeWidth="5" /><Disc x={x} y={y} r={15} tone={tone} /><T x={24} y={y - 21} anchor="start" size={14}>{cut(v.name, 22)}</T><T x={338} y={y - 21} anchor="end" size={14} fill={tone === "gold" ? GOLD : WHITE}>{v.text}</T></g>; })}
      {d.k === "upset" && <><Dash d="M124 84H214" tip /><Disc x={88} y={84} r={25} text={d.a.power} /><Disc x={262} y={84} r={36} text={d.b.power} tone="white" /><T x={88} y={134} size={14} fill={GOLD}>{cut(d.a.name, 12)}</T><T x={262} y={142} size={14}>{cut(d.b.name, 12)}</T><T x={170} y={66} size={17} fill={GOLD}>{d.win}승</T></>}
      {d.k === "ladders" && (() => { const y = (r: number) => 30 + ((r - 1) / 49) * 108; return <><T x={20} y={34} anchor="start" size={12}>1위</T><T x={20} y={144} anchor="start" size={12}>50위</T><Dash d={`M124 ${y(d.left.rank)}L236 ${y(d.right.rank)}`} tip /><Disc x={106} y={y(d.left.rank)} r={16} text={d.left.rank} /><Disc x={254} y={y(d.right.rank)} r={16} text={d.right.rank} tone="white" /><T x={106} y={y(d.left.rank) + 34} size={14} fill={GOLD}>{cut(d.left.label, 9)}</T><T x={278} y={y(d.right.rank) + 5} size={14} anchor="start">{cut(d.right.label, 6)}</T></>; })()}
      {d.k === "marks" && Array.from({ length: d.n }, (_, i) => { const per = d.n > 6 ? Math.ceil(d.n / 2) : d.n, row = Math.floor(i / per), gap = 288 / per; return <Disc key={i} x={36 + gap / 2 + (i % per) * gap} y={d.n > 6 ? 54 + row * 60 : 84} r={19} text={i < d.on ? i + 1 : "?"} tone={i < d.on ? "gold" : "empty"} />; })}
      {d.k === "jump" && (() => { const top = Math.max(d.from, d.to) + 1, x = (r: number) => 316 - ((r - 1) / (top - 1)) * 272; return <><path d="M34 112H326" stroke={WHITE} strokeOpacity=".35" strokeWidth="2" />{Array.from({ length: top }, (_, i) => <circle key={i} cx={x(i + 1)} cy={112} r="3" fill="#9fb8aa" />)}<Dash d={`M${x(d.from)} 92Q${(x(d.from) + x(d.to)) / 2} 22 ${x(d.to)} 90`} tip /><Disc x={x(d.from)} y={112} r={14} text={d.from} tone="white" /><Disc x={x(d.to)} y={112} r={17} text={d.to} /><T x={316} y={148} size={12}>1위</T></>; })()}
      {d.k === "away" && <>{Array.from({ length: d.n }, (_, i) => <Disc key={i} x={66 + (i % 3) * 38} y={d.n > 3 ? 60 + Math.floor(i / 3) * 42 : 84} r={14} tone="white" />)}<Dash d="M176 84H282" tip /><Disc x={306} y={84} r={18} text={d.rank} /><T x={104} y={34} size={14}>{d.main}</T><T x={300} y={34} size={14} fill={GOLD}>{cut(d.other, 9)}</T></>}
    </svg>
  );
}

const ROW: Record<Pos, number> = { GK: 0.09, DF: 0.36, MF: 0.61, FW: 0.86 };
/** 선발 배치도. 두 팀이면 위가 상대, 아래가 우리다. */
export function Lineups({ us, them, names }: { us: Team; them?: Team; names: [string, string?] }) {
  const w = 360, h = them ? 620 : 330, half = them ? h / 2 : h;
  const spots = (t: Team, top: boolean) => t.field.map((p) => { const row = t.field.filter((x) => x.role === p.role), i = row.indexOf(p), depth = ROW[p.role] * (half - 16) * (them ? 0.92 : 1) + 10; return { id: p.card.id, label: p.card.label, youth: !!p.card.youth, base: statsOf(p.card).base, x: w / 2 + (i - (row.length - 1) / 2) * 132, y: top ? depth + 8 : h - depth - 20 }; });
  const list = (t: Team) => t.field.map((p) => `${p.card.label} ${statsOf(p.card).base}`).join(", "), tell = `선발 배치도. ${names[0]}: ${list(us)}.${them ? ` ${names[1]}: ${list(them)}.` : ""}`;
  return (
    <svg className="tactic lineups" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={tell} data-lineups>
      <title>{tell}</title>
      {Array.from({ length: 8 }, (_, i) => <rect key={i} y={(i * h) / 8} width={w} height={h / 8 + 0.5} fill={i % 2 ? "#174f33" : "#133f29"} />)}
      <g fill="none" stroke="#fff" strokeOpacity=".26" strokeWidth="1.6"><rect x="10" y="10" width={w - 20} height={h - 20} />{them && <path d={`M10 ${h / 2}H${w - 10}`} />}<circle cx={w / 2} cy={them ? h / 2 : 10} r="46" />{them && <path d={`M104 10v44h152v-44`} />}<path d={`M104 ${h - 10}v-44h152v44`} /></g>
      {([[us, false, "gold"], ...(them ? [[them, true, "white"] as const] : [])] as [Team, boolean, "gold" | "white"][]).flatMap(([t, top, tone]) => spots(t, top).map((s) => (
        <g key={tone + s.id}><Disc x={s.x} y={s.y} r={19} text={s.base} tone={tone} /><text x={s.x} y={s.y + 34} textAnchor="middle" className="d-text d-label" fontSize="14">{cut(s.label, 9)}</text></g>
      )))}
      <text x={w - 20} y={h - 20} textAnchor="end" className="d-big" fontSize="17" fill={GOLD}>{names[0]}</text>
      {names[1] && <text x="20" y="32" className="d-big" fontSize="17" fill={WHITE}>{names[1]}</text>}
    </svg>
  );
}
/** 1위부터 50위까지의 눈금 위에 지금 순위와 지난주 순위 */
export function RankScale({ rank, prev }: { rank: number; prev: number | null }) {
  const x = (r: number) => 292 - ((Math.min(50, r) - 1) / 49) * 284;
  return (
    <svg className="scale" viewBox="0 0 300 22" aria-hidden>
      <path d="M8 11H292" stroke="#3b5145" strokeWidth="2" />
      {[50, 40, 30, 20, 10, 1].map((r) => <path key={r} d={`M${x(r)} 6v10`} stroke="#3b5145" strokeWidth="2" />)}
      {prev != null && prev !== rank && <><path d={`M${x(prev)} 11H${x(rank)}`} stroke={GOLD} strokeWidth="3" strokeDasharray="4 3" /><circle cx={x(prev)} cy="11" r="4" fill="none" stroke={GOLD} strokeWidth="2" /></>}
      <circle cx={x(rank)} cy="11" r="7" fill={GOLD} />
    </svg>
  );
}

const md = (week: string) => `${Number(week.slice(5, 7))}/${Number(week.slice(8, 10))}`;
/** 주별 팀 전력. 점마다 숫자를 적고, 이번 주만 크고 금색이다. 두 주보다 적으면 그리지 않는다. */
export function PowerLine({ name, points }: { name: string; points: { week: string; power: number }[] }) {
  if (points.length < 2) return null;
  const lo = Math.min(...points.map((p) => p.power)) - 3, hi = Math.max(...points.map((p) => p.power)) + 3, W = 360, x = (i: number) => 40 + (i * (W - 80)) / (points.length - 1), y = (v: number) => 132 - ((v - lo) / (hi - lo)) * 84;
  const told = `${name} 주별 전력: ${points.map((p) => `${md(p.week)} 주 ${p.power}`).join(", ")}`, every = Math.ceil(points.length / 7), shown = (i: number) => (points.length - 1 - i) % every === 0;
  return (
    <svg className="tactic power-line" viewBox={`0 0 ${W} 176`} role="img" aria-label={told} data-power-line={points.map((p) => p.power).join(",")}>
      <title>{told}</title>
      <rect width={W} height={176} fill="#123a26" />
      {[48, 90, 132].map((v) => <line key={v} x1={20} x2={W - 20} y1={v} y2={v} stroke="#fff" strokeOpacity={0.14} />)}
      <polyline points={points.map((p, i) => `${x(i)},${y(p.power)}`).join(" ")} fill="none" stroke="#e2b13c" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => {
        const last = i === points.length - 1;
        return (
          <g key={p.week}>
            <circle cx={x(i)} cy={y(p.power)} r={last ? 9 : 6} fill={last ? "#e2b13c" : "#eef3ef"} stroke="#0c2b1c" strokeWidth={2} />
            {shown(i) && <text x={x(i)} y={y(p.power) - 16} textAnchor="middle" className="d-big" fontSize={last ? 26 : 19} fill={last ? "#e2b13c" : "#fff"}>{p.power}</text>}
            {shown(i) && <text x={x(i)} y={162} textAnchor="middle" className="d-text" fontSize={13} fill="#dfe8e2">{last ? "이번 주" : `${md(p.week)} 주`}</text>}
          </g>
        );
      })}
    </svg>
  );
}
