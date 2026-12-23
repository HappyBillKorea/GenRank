// localStorage 에 남기는 내 팀 기록과 그 규칙. 화면과 떨어진 순수 코드다.
import { BENCH_SIZE, DEMOTE_AT, DEPTH_MIN, DEPTHS, DERBY_COINS, DUPLICATE_COINS, LOAN_COST, MAX_LOANS, MIN_START_CARDS, MIN_TEAM_CARDS, POS_NAME, PROMOTE_AT, PULL_COST, REWARD, RIVAL_WINDOW, SQUAD_MIN, SQUAD_SIZE, TEAM_ODDS, TIERS, type Depth, type Pos } from "./config";
import { FORMATIONS, makeTeam, type Formation, type Team } from "./engine";
import { addMatch, NO_CARRY, uuid, validCarry, validMatch, type Carry, type MatchRecord, type Outcome } from "./records";
import { baseOf, formOf, linked, statsOf, teamsOf, type BrandTeam, type CardData, type Snapshot } from "./stats";

/** 저장 스키마 번호. 모양이 바뀌면 올리고 migrate 에 옮기는 방법을 더한다. */
export const SCHEMA = 3;
export const SAVE_KEY = "rankmon.save";
/** 경기 기록이 생기기 전(스키마 2)의 저장본. 옮긴 뒤에도 그대로 남겨 둔다. */
export const OLD_SAVE_KEY = "rankmon.team.v3";
export const SNAP_KEY = "rankmon.snapshot.v3";

export type Save = {
  v: typeof SCHEMA;
  team: { id: string; name: string };
  /** 해금한 팀 → 해금한 시각 */
  unlocked: Record<string, number>;
  /** 내 팀의 이번 주 카테고리 카드(마지막으로 본 자료) */
  cards: CardData[];
  loans: CardData[];
  formation: Formation;
  starters: string[];
  bench: string[];
  coins: number;
  freeDay: string | null;
  league: { tier: number; up: number; down: number };
  /** 경기 기록. 최근 경기가 앞 */
  matches: MatchRecord[];
  /** 경기별 기록이 없는 예전 경기의 합계 */
  carry: Carry;
  /** 이번 주 폼 변화의 비교 대상: 주가 바뀔 때 들고 있던 지난 자료 */
  form: { week: string; before: Record<string, { rank: number; label: string }> };
};

type Rng = () => number;
const pickOne = <T,>(xs: T[], rng: Rng) => xs[Math.floor(rng() * xs.length)];
const POSITIONS: Pos[] = ["FW", "MF", "DF", "GK"];
const worth = (c: CardData) => { const s = statsOf(c); return s.base + s.form + s.sta * 0.2; };
const byWorth = (cards: CardData[], p: Pos) => cards.filter((c) => statsOf(c).pos === p).sort((a, b) => worth(b) - worth(a));

/** 실제 카드가 모자란 자리와 인원을 유소년으로 채운다. 유소년은 포지션과 번호로만 부른다. */
export function buildSquad(real: CardData[], teamId: string, team: string): CardData[] {
  const out = [...real];
  let no = 31;
  const add = (pos: Pos) => out.push({ id: `youth:${teamId}:${no}`, label: `${POS_NAME[pos]} ${no}번`, cat: "youth", catName: "유소년", teamId, team, rank: 0, prev: null, ai: 0, aiTotal: 0, mentions: 0, trials: 0, asked: null, questions: 0, sources: null, old: null, co: [], youth: { pos, no: no++ } });
  for (const p of POSITIONS) for (let n = out.filter((c) => statsOf(c).pos === p).length; n < SQUAD_MIN[p]; n++) add(p);
  for (let i = 0; out.length < SQUAD_SIZE; i++) add((["DF", "MF", "FW", "GK"] as Pos[])[i % 4]);
  return out;
}
export const squadOf = (v: Save): CardData[] => buildSquad([...v.cards, ...v.loans], v.team.id, v.team.name);

/** 가장 센 선발. 포메이션을 정하지 않으면 세 가지를 견줘 고른다. */
export function bestXI(squad: CardData[], fixed?: Formation): { formation: Formation; xi: CardData[] } {
  return (fixed ? [fixed] : (Object.keys(FORMATIONS) as Formation[]))
    .map((formation) => {
      const need: Record<Pos, number> = { GK: 1, FW: 0, MF: 0, DF: 0 };
      for (const r of FORMATIONS[formation].roles) need[r] += 1;
      const xi = POSITIONS.flatMap((p) => byWorth(squad, p).slice(0, need[p]));
      return { formation, xi, sum: xi.reduce((t, c) => t + worth(c), 0) };
    })
    .sort((a, b) => b.sum - a.sum)[0];
}
/** 팀 전력 = 선발 5명의 기본 능력치 평균 */
export const powerOf = (xi: CardData[]) => Math.round(xi.reduce((t, c) => t + statsOf(c).base, 0) / Math.max(1, xi.length));
const strength = new WeakMap<BrandTeam, number>();
export function teamPower(t: BrandTeam): number {
  let v = strength.get(t);
  if (v == null) strength.set(t, (v = powerOf(bestXI(buildSquad(t.cards, t.id, t.name)).xi)));
  return v;
}
export const depthOf = (n: number): Depth => DEPTHS.find((d) => n >= DEPTH_MIN[d]) ?? "thin";

/** 뽑기 · 도감 · 상대로 나오는 팀 */
export const collectable = (s: Snapshot): BrandTeam[] => [...teamsOf(s).values()].filter((t) => t.cards.length >= MIN_TEAM_CARDS);
export const startable = (s: Snapshot): BrandTeam[] => collectable(s).filter((t) => t.cards.length >= MIN_START_CARDS);
/** 첫 화면의 세 팀. 간판 카테고리가 겹치지 않게 고른다. */
export function offerTeams(s: Snapshot, rng: Rng, n = 3): BrandTeam[] {
  const left = startable(s), out: BrandTeam[] = [];
  while (out.length < n && left.length) {
    const fresh = left.filter((t) => !out.some((o) => o.cards[0].cat === t.cards[0].cat));
    const t = pickOne(fresh.length ? fresh : left, rng);
    out.push(t);
    left.splice(left.indexOf(t), 1);
  }
  return out;
}

export function newSave(s: Snapshot, t: BrandTeam, at: number): Save {
  return autoDeck({
    v: SCHEMA, team: { id: t.id, name: t.name }, unlocked: { [t.id]: at }, cards: t.cards, loans: [], formation: "balanced", starters: [], bench: [], coins: 0, freeDay: null,
    league: { tier: 0, up: 0, down: 0 }, matches: [], carry: NO_CARRY, form: { week: s.week, before: {} },
  });
}
export function autoDeck(v: Save, fixed?: Formation): Save {
  const { formation, xi } = bestXI(squadOf(v), fixed);
  const starters = xi.map((c) => c.id);
  return { ...v, formation, starters, bench: autoBench(v, starters) };
}
/** 벤치: 포지션마다 한 명씩 챙긴 뒤 센 순서 */
export function autoBench(v: Save, starters: string[]): string[] {
  const rest = squadOf(v).filter((c) => !starters.includes(c.id)).sort((a, b) => worth(b) - worth(a));
  const first = POSITIONS.flatMap((p) => rest.filter((c) => statsOf(c).pos === p).slice(0, 1));
  return [...first, ...rest.filter((c) => !first.includes(c))].slice(0, BENCH_SIZE).map((c) => c.id);
}
export const cardMap = (v: Save) => new Map(squadOf(v).map((c) => [c.id, c]));
/** 선발 한 자리를 다른 내 선수로 바꾼다(골키퍼 자리는 골키퍼끼리만). */
export function setStarter(v: Save, outId: string, inId: string): Save {
  const m = cardMap(v), a = m.get(outId), b = m.get(inId);
  if (!a || !b || !v.starters.includes(outId) || v.starters.includes(inId) || (statsOf(a).pos === "GK") !== (statsOf(b).pos === "GK")) return v;
  const starters = v.starters.map((id) => (id === outId ? inId : id));
  return { ...v, starters, bench: autoBench(v, starters) };
}
export function deckReady(v: Save): boolean {
  const m = cardMap(v), xi = v.starters.flatMap((id) => m.get(id) ?? []);
  return xi.length === 5 && new Set(v.starters).size === 5 && xi.filter((c) => statsOf(c).pos === "GK").length === 1 && v.bench.every((id) => m.has(id));
}
const fixDeck = (v: Save) => (deckReady(v) ? v : autoDeck(v));
export function myTeam(v: Save): Team {
  const m = cardMap(v);
  return makeTeam(v.team.name, v.formation, v.starters.map((id) => m.get(id)!), v.bench.map((id) => m.get(id)!));
}
/** 해금한 팀으로 갈아탄다. 그 팀 소속 임대 선수는 본대로 돌아간다. */
export function switchTeam(v: Save, s: Snapshot, id: string): Save {
  const t = teamsOf(s).get(id);
  if (!t || !v.unlocked[id] || id === v.team.id) return v;
  return autoDeck({ ...v, team: { id: t.id, name: t.name }, cards: t.cards, loans: v.loans.filter((c) => c.teamId !== id), form: { ...v.form, before: {} } });
}

/** 두 팀이 함께 순위에 오른 카테고리 중 두 팀 모두 순위가 좋은 것. 있으면 더비다. */
export function derbyOf(a: CardData[], b: CardData[]): string | null {
  const mine = new Map(a.map((c) => [c.cat, c.rank]));
  const both = b.filter((c) => mine.has(c.cat)).sort((x, y) => x.rank + mine.get(x.cat)! - y.rank - mine.get(y.cat)!);
  return both[0]?.label ?? null;
}
const might = (t: BrandTeam) => teamPower(t) + Math.min(t.cards.length, 14) * 2.5;
export type Rival = { id: string; team: Team; derby: string | null; depth: number };
/**
 * 상대 팀. 리그 등급마다 전력 구간(선수층 + 능력치)을 정하고, 그 안에서 같은 카테고리 팀을 먼저 고른다(더비).
 * 최근에 붙은 팀은 피한다.
 */
export function rivalFor(s: Snapshot, v: Save, rng: Rng): Rival {
  const all = collectable(s).filter((t) => t.id !== v.team.id).sort((a, b) => might(b) - might(a));
  const [from, to] = RIVAL_WINDOW[v.league.tier];
  const band = all.slice(Math.floor(all.length * from), Math.max(Math.floor(all.length * from) + 6, Math.ceil(all.length * to)));
  const recent = v.matches.slice(0, 4).map((m) => m.rival.name);
  const derby = band.filter((t) => derbyOf(v.cards, t.cards));
  const pool = [derby.filter((t) => !recent.includes(t.name)), derby, band].find((x) => x.length)!;
  const t = pickOne(pool, rng);
  // 내가 임대해 온 선수는 그 팀에서 뛰지 않는다.
  const squad = buildSquad(t.cards.filter((c) => !v.loans.some((l) => l.id === c.id)), t.id, t.name), { formation, xi } = bestXI(squad, pickOne(Object.keys(FORMATIONS) as Formation[], rng));
  const bench = squad.filter((c) => !xi.includes(c) && statsOf(c).pos !== "GK").sort((a, b) => worth(b) - worth(a)).slice(0, 3);
  return { id: t.id, team: makeTeam(t.name, formation, xi, bench), derby: derbyOf(v.cards, t.cards), depth: t.cards.length };
}

/** 한국 날짜(무료 뽑기와 임대 시장은 자정에 바뀐다) */
export const kstDay = (now: number) => new Date(now + 9 * 3600_000).toISOString().slice(0, 10);
export const freeReady = (v: Save, now: number) => v.freeDay !== kstDay(now);
/** 팀 뽑기. 선수층이 두꺼운 팀일수록 드물다. */
export function pullTeam(v: Save, s: Snapshot, now: number, rng: Rng): { save: Save; team: BrandTeam; duplicate: boolean } | null {
  const free = freeReady(v, now);
  if (!free && v.coins < PULL_COST) return null;
  const pool = collectable(s);
  const groups = DEPTHS.map((d) => ({ d, teams: pool.filter((t) => depthOf(t.cards.length) === d) })).filter((g) => g.teams.length);
  let r = rng() * groups.reduce((t, g) => t + TEAM_ODDS[g.d], 0);
  const team = pickOne((groups.find((g) => (r -= TEAM_ODDS[g.d]) < 0) ?? groups[groups.length - 1]).teams, rng);
  const duplicate = !!v.unlocked[team.id];
  return {
    team, duplicate,
    save: { ...v, coins: v.coins - (free ? 0 : PULL_COST) + (duplicate ? DUPLICATE_COINS : 0), freeDay: free ? kstDay(now) : v.freeDay, unlocked: duplicate ? v.unlocked : { ...v.unlocked, [team.id]: now } },
  };
}

function seeded(text: string): Rng {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 오늘의 임대 시장: 우리 팀과 케미가 좋은 선수 3명과 포지션마다 3명. 날마다 바뀌고 새로고침해도 같다. */
export function loanMarket(s: Snapshot, v: Save, now: number): CardData[] {
  const rng = seeded(`${kstDay(now)}:${s.week}`);
  const pool = collectable(s).flatMap((t) => t.cards.filter((c) => c.rank <= 15 && c.teamId !== v.team.id));
  const out: CardData[] = [];
  const take = (from: CardData[], n: number) => {
    const left = from.filter((c) => !out.includes(c));
    for (let i = 0; i < n && left.length; i++) out.push(left.splice(Math.floor(rng() * left.length), 1)[0]);
  };
  if (v.cards.length) take(pool.filter((c) => linked(c, v.cards[0])), 3);
  for (const p of POSITIONS) take(pool.filter((c) => statsOf(c).pos === p), 3);
  return out;
}
export const loanCost = (c: CardData) => LOAN_COST[statsOf(c).rarity];
export function loanIn(v: Save, c: CardData): Save | null {
  if (v.loans.length >= MAX_LOANS || v.coins < loanCost(c) || c.youth || c.teamId === v.team.id || v.loans.some((x) => x.id === c.id)) return null;
  // 새 선수가 오면 유소년 구성이 달라지므로 다시 편성한다.
  return autoDeck({ ...v, coins: v.coins - loanCost(c), loans: [...v.loans, c] });
}
export const loanOut = (v: Save, id: string): Save => autoDeck({ ...v, loans: v.loans.filter((c) => c.id !== id) });

export type Settled = { save: Save; outcome: Outcome; coins: number; move: "up" | "down" | null };
/** 경기 결과 반영: 이기면 승격 포인트 +3, 비기면 +1, 지면 강등 포인트 +1(이기면 1 줄어든다) */
export function settle(v: Save, r: Pick<MatchRecord, "us" | "them" | "rating" | "rival" | "derby" | "week" | "id" | "at" | "scorers" | "formations" | "subs">): Settled {
  // 같은 경기는 한 번만 센다. 이미 남긴 경기면 코인도 리그 포인트도 다시 주지 않는다.
  const done = v.matches.find((m) => m.id === r.id);
  if (done) return { save: v, outcome: done.outcome, coins: 0, move: null };
  const outcome: Outcome = r.us > r.them ? "win" : r.us < r.them ? "loss" : "draw";
  const coins = REWARD[outcome] + r.us * REWARD.perGoal + (r.derby && outcome === "win" ? DERBY_COINS : 0);
  let { tier, up, down } = v.league;
  up += outcome === "win" ? 3 : outcome === "draw" ? 1 : 0;
  down = Math.max(0, down + (outcome === "loss" ? 1 : outcome === "win" ? -1 : 0));
  let move: Settled["move"] = null;
  if (up >= PROMOTE_AT) {
    if (tier < TIERS.length - 1) [tier, up, down, move] = [tier + 1, 0, 0, "up"];
    else up = PROMOTE_AT;
  } else if (down >= DEMOTE_AT) {
    if (tier > 0) [tier, up, down, move] = [tier - 1, 0, 0, "down"];
    else down = DEMOTE_AT;
  }
  const item: MatchRecord = { mine: { ...v.team }, tier: v.league.tier, outcome, ...r };
  return { save: { ...v, coins: v.coins + coins, league: { tier, up, down }, ...addMatch(v.matches, v.carry, item) }, outcome, coins, move };
}
/** 경기 기록만 지운다. 팀 · 해금 · 임대 · 코인 · 리그 등급은 그대로 둔다. */
export const clearRecords = (v: Save): Save => ({ ...v, matches: [], carry: NO_CARRY });

/** 새 자료를 내 팀에 입힌다. 주가 바뀌었으면 들고 있던 순위를 비교 대상으로 남긴다. */
export function syncWeek(v: Save, s: Snapshot): Save {
  if (s.week < v.form.week) return v;
  const teams = teamsOf(s);
  const before = s.week > v.form.week ? Object.fromEntries([...v.cards, ...v.loans].map((c) => [c.id, { rank: c.rank, label: c.label }])) : v.form.before;
  const loans = v.loans.flatMap((c) => teams.get(c.teamId)?.cards.find((x) => x.id === c.id) ?? []);
  return fixDeck({ ...v, cards: teams.get(v.team.id)?.cards ?? [], loans, form: { week: s.week, before } });
}

export type FormRow = { card: CardData; before: number; after: number; form: number };
/** 이번 주 폼 변화. 지난주 값은 들고 있던 자료의 순위, 없으면 GenRank 의 previous_rank 로 계산한다. */
export function weeklyForm(v: Save): { rows: FormRow[]; ace: FormRow | null; gone: string[]; goneAce: string | null } {
  const cards = [...v.cards, ...v.loans];
  const rows = cards.flatMap((card): FormRow[] => {
    const prev = v.form.before[card.id]?.rank ?? card.prev;
    return prev == null ? [] : [{ card, before: baseOf(prev), after: baseOf(card.rank), form: formOf(card.rank, card.prev) }];
  });
  const ace = [...rows].sort((a, b) => b.before - a.before || a.after - b.after || Number(v.starters.includes(b.card.id)) - Number(v.starters.includes(a.card.id)))[0] ?? null;
  const gone = Object.entries(v.form.before).filter(([id]) => !cards.some((c) => c.id === id)).sort((a, b) => a[1].rank - b[1].rank);
  return {
    rows: rows.filter((r) => r.after !== r.before).sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || a.after - b.after),
    ace, gone: gone.map(([, x]) => x.label), goneAce: gone[0] && baseOf(gone[0][1].rank) > (ace?.before ?? 0) ? gone[0][1].label : null,
  };
}

type OldHistory = { at: number; week: string; tier: number; mine: string; rival: string; derby: string | null; us: number; them: number; rating: number; outcome: Outcome };
/** 스키마 2 → 3: 최근 30경기는 경기 기록으로, 그보다 오래된 경기는 승무패 합계로 옮긴다. 남아 있지 않은 값은 null 로 둔다. */
function fromV2(o: Record<string, unknown>): unknown {
  const { record, history, ...rest } = o as { record: { win: number; draw: number; loss: number }; history: OldHistory[] };
  const matches = history.map((h): MatchRecord => ({
    id: uuid(), at: h.at, week: h.week, mine: { id: null, name: h.mine }, rival: { id: null, name: h.rival }, us: h.us, them: h.them, outcome: h.outcome, tier: h.tier, derby: h.derby ?? null, rating: h.rating,
    scorers: null, formations: null, subs: null,
  }));
  const lost = (k: Outcome) => Math.max(0, record[k] - matches.filter((m) => m.outcome === k).length);
  const old = { win: lost("win"), draw: lost("draw"), loss: lost("loss") };
  const unknown = old.win + old.draw + old.loss > 0;
  return { ...rest, v: 3, matches, carry: { ...old, us: unknown ? null : 0, them: unknown ? null : 0, best: 0 } };
}

export type Loaded = { kind: "none" } | { kind: "ok"; save: Save; migrated: boolean } | { kind: "bad"; raw: string };
/** 저장본 읽기. 예전 스키마면 옮기고, 깨졌으면 원본을 돌려줘 지우기 전에 물어볼 수 있게 한다. */
export function parseSave(raw: string | null): Loaded {
  if (!raw) return { kind: "none" };
  try {
    let o = JSON.parse(raw) as Record<string, unknown>;
    const migrated = o?.v === 2;
    if (migrated) o = fromV2(o) as Record<string, unknown>;
    const v = o as unknown as Save;
    const cards = (x: unknown) => Array.isArray(x) && x.every((c) => typeof c?.id === "string" && typeof c.rank === "number" && typeof c.cat === "string" && typeof c.label === "string" && Array.isArray(c.co) && typeof c.trials === "number");
    const ok = v?.v === SCHEMA && typeof v.team?.id === "string" && typeof v.team.name === "string" && !!v.unlocked && cards(v.cards) && cards(v.loans) && Array.isArray(v.starters) && Array.isArray(v.bench) &&
      Array.isArray(v.matches) && v.matches.every(validMatch) && validCarry(v.carry) && v.formation in FORMATIONS && Number.isFinite(v.coins) && !!TIERS[v.league?.tier] && !!v.form?.before;
    return ok ? { kind: "ok", save: fixDeck(v), migrated } : { kind: "bad", raw };
  } catch {
    return { kind: "bad", raw };
  }
}
