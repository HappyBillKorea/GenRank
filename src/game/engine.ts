// 경기 계산. 화면과 떨어진 순수 코드라 테스트와 화면이 같은 확률을 쓴다.
import { COOLDOWN_SECONDS, EFFECT, MATCH_SECONDS, MAX_SUBS, type Pos } from "./config";
import { clamp, linked, statsOf, type CardData } from "./stats";

export type Formation = "attack" | "balanced" | "defense";
export const FORMATIONS: Record<Formation, { name: string; shape: string; roles: Pos[] }> = {
  attack: { name: "공격형", shape: "2·1·1", roles: ["FW", "FW", "MF", "DF"] },
  balanced: { name: "균형형", shape: "1·2·1", roles: ["FW", "MF", "MF", "DF"] },
  defense: { name: "수비형", shape: "1·1·2", roles: ["FW", "MF", "DF", "DF"] },
};

// 자리마다 팀 공격력 · 수비력 · 중원 장악에 보태는 비중과, 공격 한 번마다 줄어드는 체력
const W: Record<Pos, { atk: number; def: number; mid: number; drain: number }> = {
  FW: { atk: 3, def: 0.5, mid: 0.5, drain: 3.6 },
  MF: { atk: 2, def: 1, mid: 2, drain: 4 },
  DF: { atk: 1, def: 2.5, mid: 0.5, drain: 3 },
  GK: { atk: 0, def: 3, mid: 0, drain: 1 },
};
const DRAIN: Record<Formation, number> = { attack: 1.2, balanced: 1, defense: 0.9 };

export type Player = { card: CardData; role: Pos; sta: number };
export type Team = { name: string; formation: Formation; field: Player[]; bench: { card: CardData; sta: number }[]; subsLeft: number; /** 상대 약점을 공략하는 선발이면 더해지는 득점 확률 */ plan?: number };
export type Side = "home" | "away";
export type MatchEvent = { t: number; side: Side; kind: "goal" | "save" | "miss" | "sub" | "formation"; p?: number; parts?: Parts; who: string; id: string; other?: string };
export type Match = { home: Team; away: Team; score: Record<Side, number>; events: MatchEvent[]; goals: { side: Side; id: string; name: string; t: number }[]; schedule: number[]; seed: number; lastFormationAt: number; gain: number; aiMoved: boolean;
  /** 승부처에서 고른 것. 다음 우리 공격에 한 번 쓰고 사라진다. */
  boost?: { add: number; shooter?: string };
  /** 승부처의 대가: 다음 상대 공격에 더해지는 득점 확률 */
  risk?: number };
/** 득점 확률의 내역. plan 은 약점 공략, choice 는 승부처 선택이며 없으면 0 이다. */
export type Parts = { base: number; chance: number; special: number; plan: number; choice: number };
export type Odds = { score: number; concede: number; share: number };

/** 시드 난수. 상태는 match.seed 에 있어 같은 시드면 같은 경기가 나온다. */
export function rand(m: { seed: number }): number {
  m.seed = (m.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(m.seed ^ (m.seed >>> 15), 1 | m.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 케미: 함께 자주 언급되는 다른 브랜드의 선수와 같이 뛰고 있는지 */
export const hasChem = (p: { card: CardData }, mates: { card: CardData }[]) => mates.some((q) => q !== p && linked(p.card, q.card));

/**
 * 지금 경기력 = (능력치 + 컨디션 + 성장성 보정 + 케미 보정) × 체력 보정.
 * 체력 100 이면 1배, 0 이면 0.45배. 성장성이 없는 선수는 그 항을 뺀다.
 */
export function effective(p: { card: CardData; sta: number }, chem = false) {
  const s = statsOf(p.card);
  const plus = s.form + (s.growth == null ? 0 : ((s.growth - 70) / 10) * EFFECT.growth) + (chem ? EFFECT.chem : 0);
  const k = 0.45 + (0.55 * p.sta) / 100;
  return { atk: (s.atk + plus) * k, def: (s.def + plus) * k };
}
export function power(t: Team) {
  let atk = 0, def = 0, mid = 0;
  for (const p of t.field) {
    const e = effective(p, hasChem(p, t.field));
    atk += e.atk * W[p.role].atk;
    def += e.def * W[p.role].def;
    mid += ((e.atk + e.def) / 2) * W[p.role].mid;
  }
  return { atk: atk / 8, def: def / 8, mid: mid / 5 };
}
/** 값이 있는 선수만으로 평균을 낸다. 아무도 없으면 null(계산에서 뺀다). */
function mean(t: Team, pick: (p: Player) => number | null, weight: (p: Player) => number = () => 1): number | null {
  let sum = 0, w = 0;
  for (const p of t.field) {
    const v = pick(p);
    if (v != null && weight(p) > 0) [sum, w] = [sum + v * weight(p), w + weight(p)];
  }
  return w > 0 ? sum / w : null;
}
export const passAvg = (t: Team) => mean(t, (p) => statsOf(p.card).pass);
export const chanceAvg = (t: Team) => mean(t, (p) => statsOf(p.card).chance, (p) => W[p.role].atk);
const edge = (v: number | null) => (v == null ? 0 : v - 75);

/** 공격 한 번이 골이 될 확률과 그 내역. shooter 가 없으면 슛할 선수를 모르는 때의 평균 */
export function goalParts(attacker: Team, defender: Team, shooter?: Player, choice = 0): Parts & { total: number } {
  const base = 0.24 + (power(attacker).atk - power(defender).def) * EFFECT.power;
  const chance = edge(chanceAvg(attacker)) * EFFECT.chance;
  const special = shooter ? (statsOf(shooter.card).special ? EFFECT.special : 0) : (mean(attacker, (p) => (statsOf(p.card).special ? EFFECT.special : 0), (p) => W[p.role].atk) ?? 0);
  const plan = attacker.plan ?? 0;
  return { base, chance, special, plan, choice, total: clamp(base + chance + special + plan + choice, 0.04, choice > 0 ? 0.8 : 0.65) };
}
export const goalChance = (attacker: Team, defender: Team, shooter?: Player): number => goalParts(attacker, defender, shooter).total;
/** 다음 공격이 a 팀 차례일 확률: 중원 장악 + 패스 */
export const attackShare = (a: Team, b: Team): number => clamp(0.5 + (power(a).mid - power(b).mid) * 0.006 + (edge(passAvg(a)) - edge(passAvg(b))) * EFFECT.passShare, 0.25, 0.75);
/** 공격 간격(초): 두 팀의 패스가 좋을수록 짧다 */
export const attackGap = (a: Team, b: Team): number => 5 - clamp(((edge(passAvg(a)) + edge(passAvg(b))) / 2) * EFFECT.passTempo, -0.8, 0.8);
export const oddsOf = (m: Match): Odds => ({ score: goalChance(m.home, m.away), concede: goalChance(m.away, m.home), share: attackShare(m.home, m.away) });

/** 필드 선수 4명을 포메이션 자리에 가장 잘 맞게 세운다(골키퍼는 그대로). */
export function arrange<T extends { card: CardData; sta: number }>(field: T[], f: Formation): (T & { role: Pos })[] {
  const gk = field.find((p) => statsOf(p.card).pos === "GK")!;
  const out = field.filter((p) => p !== gk);
  const roles = FORMATIONS[f].roles;
  let best: number[] = [], top = -Infinity;
  const go = (used: number[], sum: number) => {
    if (used.length === roles.length) {
      if (sum > top) [top, best] = [sum, used];
      return;
    }
    const role = roles[used.length];
    out.forEach((p, i) => {
      if (used.includes(i)) return;
      const s = statsOf(p.card);
      go([...used, i], sum + s.atk * W[role].atk + s.def * W[role].def + (s.pos === role ? 30 : 0));
    });
  };
  go([], 0);
  return [{ ...gk, role: "GK" as Pos }, ...best.map((i, k) => ({ ...out[i], role: roles[k] }))];
}

export function makeTeam(name: string, formation: Formation, starters: CardData[], bench: CardData[]): Team {
  const full = (card: CardData) => ({ card, sta: statsOf(card).sta });
  return { name, formation, field: arrange(starters.map(full), formation), bench: bench.map(full), subsLeft: MAX_SUBS };
}

export function createMatch(home: Team, away: Team, seed: number): Match {
  const m: Match = { home, away, score: { home: 0, away: 0 }, events: [], goals: [], schedule: [3], seed, lastFormationAt: -COOLDOWN_SECONDS, gain: 0, aiMoved: false };
  return m;
}

/** 공격 이벤트 하나. 중원과 패스가 좋은 팀이 공격권을 더 자주 얻는다. 끝나면 다음 공격 시각을 정한다. */
export const attack = (prev: Match, t: number): Match => attackOn(structuredClone(prev), t);
/** attack 과 같은 계산을 받은 경기에 바로 적는다. 한 판을 끝까지 돌릴 때 공격마다 복사하지 않으려고 쓴다. */
export function attackOn(m: Match, t: number): Match {
  const side: Side = rand(m) < attackShare(m.home, m.away) ? "home" : "away";
  const att = m[side], def = m[side === "home" ? "away" : "home"];
  const weights = att.field.map((x) => effective(x).atk * W[x.role].atk);
  let roll = rand(m) * weights.reduce((a, b) => a + b, 0);
  const rolled = att.field.find((_, i) => (roll -= weights[i]) < 0) ?? att.field[1];
  const boost = side === "home" ? m.boost : undefined, shooter = att.field.find((x) => x.card.id === boost?.shooter) ?? rolled;
  const parts = goalParts(att, def, shooter, side === "home" ? boost?.add : m.risk);
  delete m[side === "home" ? "boost" : "risk"];
  const goal = rand(m) < parts.total;
  const keeper = def.field[0].card.label;
  m.events.push({ t, side, kind: goal ? "goal" : rand(m) < 0.6 ? "save" : "miss", p: parts.total, parts, who: shooter.card.label, id: shooter.card.id, other: keeper });
  if (goal) {
    m.score[side] += 1;
    m.goals.push({ side, id: shooter.card.id, name: shooter.card.label, t });
  }
  for (const s of ["home", "away"] as const) for (const x of m[s].field) x.sta = Math.max(0, x.sta - W[x.role].drain * DRAIN[m[s].formation] * (statsOf(x.card).all ? EFFECT.allDrain : 1));
  const next = t + attackGap(m.home, m.away) + (rand(m) - 0.5);
  m.schedule = next < MATCH_SECONDS - 2 ? [next] : [];
  return rivalMove(m, t);
}

/** 상대 감독: 60분 이후 가장 지친 선수를 바꾸고, 70분에 지고 있으면 공격형으로 바꾼다. */
function rivalMove(m: Match, t: number): Match {
  if (t >= MATCH_SECONDS * 0.66 && m.away.subsLeft === MAX_SUBS) {
    const tired = m.away.field.filter((p) => p.role !== "GK").sort((a, b) => a.sta - b.sta)[0];
    const inn = m.away.bench[0];
    if (tired && inn) m = swap(m, "away", tired.card.id, inn.card.id, t);
  }
  if (t >= MATCH_SECONDS * 0.77 && !m.aiMoved && m.score.away < m.score.home && m.away.formation !== "attack") {
    m.aiMoved = true;
    m.away.formation = "attack";
    m.away.field = arrange(m.away.field, "attack");
    m.events.push({ t, side: "away", kind: "formation", who: FORMATIONS.attack.name, id: "" });
  }
  return m;
}

function swap(prev: Match, side: Side, outId: string, inId: string, t: number): Match {
  const m = structuredClone(prev);
  const team = m[side];
  const i = team.field.findIndex((p) => p.card.id === outId), j = team.bench.findIndex((p) => p.card.id === inId);
  if (i < 0 || j < 0 || team.subsLeft <= 0) return prev;
  const isGk = (c: CardData) => statsOf(c).pos === "GK";
  if (isGk(team.field[i].card) !== isGk(team.bench[j].card)) return prev;
  const out = team.field[i];
  const [inn] = team.bench.splice(j, 1);
  team.field[i] = { ...inn, role: out.role };
  // 나간 선수는 다시 들어오지 못한다.
  team.field = arrange(team.field, team.formation);
  team.subsLeft -= 1;
  m.events.push({ t, side, kind: "sub", who: inn.card.label, id: inn.card.id, other: out.card.label });
  return m;
}

export type Intervention = { match: Match; before: Odds; after: Odds };
const applied = (prev: Match, match: Match): Intervention => {
  const before = oddsOf(prev), after = oddsOf(match);
  match.gain += after.score - after.concede - (before.score - before.concede);
  return { match, before, after };
};
/** 감독 개입 ① 교체. 할 수 없으면 null */
export function substitute(m: Match, outId: string, inId: string, t: number): Intervention | null {
  const next = swap(m, "home", outId, inId, t);
  return next === m ? null : applied(m, next);
}
/** 감독 개입 ② 포메이션 변경. 쿨다운이 남았거나 같은 포메이션이면 null */
export function changeFormation(m: Match, f: Formation, t: number): Intervention | null {
  if (f === m.home.formation || t - m.lastFormationAt < COOLDOWN_SECONDS) return null;
  const next = structuredClone(m);
  next.home.formation = f;
  next.home.field = arrange(next.home.field, f);
  next.lastFormationAt = t;
  next.events.push({ t, side: "home", kind: "formation", who: FORMATIONS[f].name, id: "" });
  return applied(m, next);
}

export const minuteOf = (t: number) => Math.min(90, Math.floor((t / MATCH_SECONDS) * 90));

/** 감독 평점(1~10): 기본 6 + 결과 + 골 차 + 개입으로 좋아진 득점·실점 확률 차 */
export function managerRating(m: Match): number {
  const d = m.score.home - m.score.away;
  return Math.round(clamp(6 + (d > 0 ? 1.5 : d < 0 ? -1 : 0.3) + clamp(d, -3, 3) * 0.3 + clamp(m.gain * 8, -1, 1.6), 1, 10) * 10) / 10;
}
