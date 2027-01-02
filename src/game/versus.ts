// 브랜드 맞대결: 두 팀을 감독 없이 100판 붙여 본다. 경기 규칙은 게임과 같고, 주와 두 팀이 같으면 결과도 늘 같다.
import { lineup } from "./daily";
import { chanceAvg, createMatch, FORMATIONS, passAvg, power, type Formation, type Match, type Team } from "./engine";
import { replay } from "./replay";
import { playOut } from "./runner";
import { collectable, teamPower } from "./save";
import { seeded } from "./season";
import { statsOf, type BrandTeam, type CardData, type Snapshot } from "./stats";

export const VERSUS_GAMES = 100;
/** 비슷한 팀끼리는 100판으로도 몇 판씩 흔들린다. 이보다 적게 벌어지면 팽팽하다고 말한다. */
export const CLOSE = 15;
export type Gauge = { name: string; why: string; a: number; b: number };
export type Versus = { win: number; draw: number; loss: number; goals: [number, number]; gauges: Gauge[]; shared: { a: CardData; b: CardData }[] };

const mean = (xs: number[]) => (xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : 0);
// 서버가 켜질 때 미리 계산하는 코드와 화면 코드는 따로 묶이므로, 같은 저장소를 쓰도록 전역에 둔다.
const kept = globalThis as unknown as { rankmonVersus?: Map<string, Versus> };
const cache = (kept.rankmonVersus ??= new Map<string, Versus>());

type Sum = { win: number; draw: number; gx: number; gy: number };
/** 감독 없이 n판. 뒤진 상대만 전술을 바꾸는 규칙이 있어, 절반은 자리를 바꿔 치른다. 네 판마다 멈춰 다른 일에 자리를 내줄 수 있다. */
function* series(tx: Team, ty: Team, n: number, seed: string): Generator<void, Sum> {
  const rng = seeded(seed);
  let [win, draw, gx, gy] = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const flip = i % 2 === 1, m = playOut(createMatch(flip ? ty : tx, flip ? tx : ty, Math.floor(rng() * 2 ** 31)));
    const [p, q] = flip ? [m.score.away, m.score.home] : [m.score.home, m.score.away];
    gx += p;
    gy += q;
    if (p > q) win += 1;
    else if (p === q) draw += 1;
    if (i % 4 === 3) yield;
  }
  return { win, draw, gx, gy };
}

const keyOf = (s: Snapshot, x: BrandTeam, y: BrandTeam) => `${s.week}:${s.fetchedAt}:${x.id}:${y.id}`;
const seedOf = (s: Snapshot, x: BrandTeam, y: BrandTeam) => `versus:${s.week}:${x.id}:${y.id}`;
const start = (s: Snapshot, x: BrandTeam, y: BrandTeam) => series(lineup(x), lineup(y), VERSUS_GAMES, seedOf(s, x, y));
/** 미리 천천히 계산해 둔다. 결과는 versus 가 바로 계산한 것과 같다. */
export async function warm(s: Snapshot, a: BrandTeam, b: BrandTeam, rest: () => Promise<void>) {
  const [x, y] = a.id < b.id ? [a, b] : [b, a];
  if (cache.has(keyOf(s, x, y))) return;
  const run = start(s, x, y);
  let step = run.next();
  while (!step.done) {
    await rest();
    step = run.next();
  }
  fill(s, x, y, step.value);
}
function played(s: Snapshot, x: BrandTeam, y: BrandTeam): Sum {
  const run = start(s, x, y);
  let step = run.next();
  while (!step.done) step = run.next();
  return step.value;
}

/** 두 팀의 다섯 능력치. 값이 없는 것은 뺀다. */
export function gaugesOf(tx: Team, ty: Team): Gauge[] {
  const field = (t: typeof tx) => t.field.map((p) => p.card), sta = (t: typeof tx) => mean(field(t).map((c) => statsOf(c).sta));
  return [
    { name: "공격", why: "공격 자리 선수들의 부문 순위", a: power(tx).atk, b: power(ty).atk },
    { name: "수비", why: "수비 자리 선수들의 부문 순위", a: power(tx).def, b: power(ty).def },
    { name: "패스", why: "AI가 이름을 말할 때 참고한 사이트 수", a: passAvg(tx) ?? 0, b: passAvg(ty) ?? 0 },
    { name: "찬스", why: "이름이 나온 질문의 비율", a: chanceAvg(tx) ?? 0, b: chanceAvg(ty) ?? 0 },
    { name: "체력", why: "AI 답 100번 중 이름이 나온 횟수", a: sta(tx), b: sta(ty) },
  ].filter((g) => g.a > 0 && g.b > 0).map((g) => ({ ...g, a: Math.round(g.a), b: Math.round(g.b) }));
}
function fill(s: Snapshot, x: BrandTeam, y: BrandTeam, { win, draw, gx, gy }: Sum): Versus {
  const gauges = gaugesOf(lineup(x), lineup(y));
  const other = new Map(y.cards.map((c) => [c.cat, c]));
  const v: Versus = { win, draw, loss: VERSUS_GAMES - win - draw, goals: [gx / VERSUS_GAMES, gy / VERSUS_GAMES], gauges, shared: x.cards.flatMap((c) => (other.has(c.cat) ? [{ a: c, b: other.get(c.cat)! }] : [])) };
  if (cache.size > 3000) cache.clear();
  cache.set(keyOf(s, x, y), v);
  return v;
}
export function versus(s: Snapshot, a: BrandTeam, b: BrandTeam): Versus {
  const [x, y] = a.id < b.id ? [a, b] : [b, a], v = cache.get(keyOf(s, x, y)) ?? fill(s, x, y, played(s, x, y));
  if (x === a) return v;
  return { win: v.loss, draw: v.draw, loss: v.win, goals: [v.goals[1], v.goals[0]], gauges: v.gauges.map((g) => ({ ...g, a: g.b, b: g.a })), shared: v.shared.map((c) => ({ a: c.b, b: c.a })) };
}
/** 직접 지휘하는 친선경기 한 판 */
export const friendly = (a: BrandTeam, b: BrandTeam, seed: number): Match => createMatch(lineup(a), lineup(b), seed);

/** 붙여 볼 만한 상대: 같은 부문에서 겨루는 팀을 먼저, 그다음 전력이 비슷한 팀 */
export function rivalsOf(s: Snapshot, t: BrandTeam, n = 3): BrandTeam[] {
  const mine = new Set(t.cards.map((c) => c.cat)), same = (x: BrandTeam) => x.cards.filter((c) => mine.has(c.cat)).length;
  return collectable(s).filter((x) => x.id !== t.id).sort((x, y) => same(y) - same(x) || Math.abs(teamPower(x) - teamPower(t)) - Math.abs(teamPower(y) - teamPower(t)) || (x.id < y.id ? -1 : 1)).slice(0, n);
}

/** 첫 화면의 실제 예시. 100판 가운데 a 가 홈에서 진 판을 같은 난수로 다시 계산하되, 30분에 포메이션 하나만 바꿔 본다. */
export type Example = {
  a: string; b: string; win: number; draw: number; loss: number; goals: [number, number];
  /** a 가 홈에서 진 판 수와, 그중 포메이션 하나로 지지 않게 된 판 수 */
  lost: number; saved: number;
  /** 뒤집힌 판 하나: 가만히 둔 점수, 지시한 점수, 처음 포메이션과 바꾼 포메이션 */
  turn: { auto: [number, number]; led: [number, number]; from: string; to: string; /** 그 판의 난수와 바꾼 포메이션 */ seed: number; f: Formation } | null;
};
/** 30분 */
const TURN_AT = 20;
const shown = globalThis as unknown as { rankmonExample?: Map<string, Example> };
export function exampleOf(s: Snapshot, a: BrandTeam, b: BrandTeam): Example {
  const store = (shown.rankmonExample ??= new Map()), key = `${keyOf(s, a, b)}`, old = store.get(key);
  if (old) return old;
  const [x, y] = a.id < b.id ? [a, b] : [b, a], v = versus(s, a, b), rng = seeded(seedOf(s, x, y)), us = lineup(a), them = lineup(b);
  let lost = 0, saved = 0, turn: Example["turn"] = null;
  for (let i = 0; i < VERSUS_GAMES; i++) {
    const seed = Math.floor(rng() * 2 ** 31);
    if ((i % 2 === 0) !== (x === a)) continue; // a 가 홈이 아닌 판
    const m = createMatch(us, them, seed), end = playOut(m).score;
    if (end.home >= end.away) continue;
    lost += 1;
    const tries = (Object.keys(FORMATIONS) as Formation[]).filter((f) => f !== us.formation).flatMap((f) => { const r = replay(m, [{ t: TURN_AT, k: "formation", f }]); return r ? [{ f, s: r.score }] : []; });
    const top = tries.sort((p, q) => q.s.home - q.s.away - (p.s.home - p.s.away))[0];
    if (!top || top.s.home < top.s.away) continue;
    saved += 1;
    if (!turn && top.s.home > top.s.away) turn = { auto: [end.home, end.away], led: [top.s.home, top.s.away], from: FORMATIONS[us.formation].name, to: FORMATIONS[top.f].name, seed, f: top.f };
  }
  const out: Example = { a: a.name, b: b.name, win: v.win, draw: v.draw, loss: v.loss, goals: v.goals, lost, saved, turn };
  if (store.size > 20) store.clear();
  store.set(key, out);
  return out;
}
