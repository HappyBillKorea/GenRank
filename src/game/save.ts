// localStorage 에 남기는 내 팀 기록과 그 규칙. 화면과 떨어진 순수 코드다.
import { BENCH_SIZE, BOSS_COINS, DEPTH_MIN, DEPTHS, DERBY_COINS, DUPLICATE_COINS, LOAN_COST, MAX_LOANS, MIN_START_CARDS, MIN_TEAM_CARDS, POS_NAME, PULL_COST, REWARD, RISER_PRICE, RISERS, RIVAL_WINDOW, SQUAD_MIN, SQUAD_SIZE, TEAM_ODDS, TIERS, type Depth, type Pos } from "./config";
import type { DailyResult } from "./daily";
import { FORMATIONS, makeTeam, type Formation, type Team } from "./engine";
import { canJoin, homeLeague, isLeague, type LeagueKey } from "./leagues";
import { addMatch, NO_CARRY, uuid, validCarry, validMatch, type Carry, type MatchRecord, type Outcome } from "./records";
import { bossOf, canPlay, NO_SEASON, playedOf, playRound, replaceTeam, seeded, standings, validSeason, type Finish, type Rng, type Row, type Season, type SeasonTeam } from "./season";
import { baseOf, formOf, linked, statsOf, teamsOf, type BrandTeam, type CardData, type Snapshot } from "./stats";

/** 저장 스키마 번호. 모양이 바뀌면 올리고 migrate 에 옮기는 방법을 더한다. */
export const SCHEMA = 4;
export const SAVE_KEY = "rankmon.save";
/** 경기 기록이 생기기 전(스키마 2)의 저장본. 옮긴 뒤에도 그대로 남겨 둔다. */
export const OLD_SAVE_KEY = "rankmon.team.v3";
export const SNAP_KEY = "rankmon.snapshot.v3";

export type League = { tier: number; season: Season };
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
  /** 지금 뛰는 리그의 등급과 이번 시즌(순위표 · 도전 잠금) */
  league: League;
  /** 지금 뛰는 카테고리 리그. 없으면 오픈 리그 */
  group?: LeagueKey;
  /** 잠시 쉬고 있는 다른 리그. 돌아가면 그대로 이어진다. */
  parked?: Partial<Record<LeagueKey, League>>;
  /** 경기 기록. 최근 경기가 앞 */
  matches: MatchRecord[];
  /** 경기별 기록이 없는 예전 경기의 합계 */
  carry: Carry;
  /** 이번 주 폼 변화의 비교 대상: 주가 바뀔 때 들고 있던 지난 자료 */
  form: { week: string; before: Record<string, { rank: number; label: string }> };
  /** 마지막으로 마친 오늘의 경기 */
  daily?: DailyResult;
};

const pickOne = <T,>(xs: T[], rng: Rng) => xs[Math.floor(rng() * xs.length)];
const POSITIONS: Pos[] = ["FW", "MF", "DF", "GK"];
const worth = (c: CardData) => { const s = statsOf(c); return s.base + s.form + s.sta * 0.2; };
const byWorth = (cards: CardData[], p: Pos) => cards.filter((c) => statsOf(c).pos === p).sort((a, b) => worth(b) - worth(a));

/** 유소년 선수 하나. 번호와 포지션이 같으면 늘 같은 선수다. */
export const youthCard = (teamId: string, team: string, pos: Pos, n: number): CardData => ({ id: `youth:${teamId}:${n}`, label: `${POS_NAME[pos]} ${n}번`, cat: "youth", catName: "유소년", teamId, team, rank: 0, prev: null, ai: 0, aiTotal: 0, mentions: 0, trials: 0, asked: null, questions: 0, sources: null, old: null, co: [], youth: { pos, no: n } });
/** 실제 카드가 모자란 자리와 인원을 유소년으로 채운다. 유소년은 포지션과 번호로만 부른다. */
export function buildSquad(real: CardData[], teamId: string, team: string): CardData[] {
  const out = [...real];
  let no = 31;
  const add = (pos: Pos) => out.push(youthCard(teamId, team, pos, no++));
  for (const p of POSITIONS) for (let n = out.filter((c) => statsOf(c).pos === p).length; n < SQUAD_MIN[p]; n++) add(p);
  for (let i = 0; out.length < SQUAD_SIZE; i++) add((["DF", "MF", "FW", "GK"] as Pos[])[i % 4]);
  return out;
}
/** 실제 카테고리 선수 수와, 모자란 자리를 채우는 유소년 수. 선수층과 등급은 real 로만 센다. */
export const headcount = (cards: CardData[], id: string, name: string) => ({ real: cards.length, youth: buildSquad(cards, id, name).length - cards.length });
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
  return startSeason(autoDeck({
    v: SCHEMA, team: { id: t.id, name: t.name }, unlocked: { [t.id]: at }, cards: t.cards, loans: [], formation: "balanced", starters: [], bench: [], coins: 0, freeDay: null,
    league: { tier: 0, season: NO_SEASON }, group: homeLeague(t.cards), matches: [], carry: NO_CARRY, form: { week: s.week, before: {} },
  }), s);
}
/** 선발을 다시 짠다. fixed 를 주면 그 포메이션을 지킨다(감독이 고른 포메이션은 "자동 편성"을 누를 때만 바뀐다). */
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
const fixDeck = (v: Save) => (deckReady(v) ? v : autoDeck(v, v.formation));
export function myTeam(v: Save): Team {
  const m = cardMap(v);
  return makeTeam(v.team.name, v.formation, v.starters.map((id) => m.get(id)!), v.bench.map((id) => m.get(id)!));
}
/** 해금한 팀으로 갈아탄다. 그 팀 소속 임대 선수는 본대로 돌아간다. 리그 성적은 그대로이고, 새 팀이 상대로 있었으면 예전 팀이 그 자리를 맡는다. */
export function switchTeam(v: Save, s: Snapshot, id: string): Save {
  const t = teamsOf(s).get(id);
  if (!t || !v.unlocked[id] || id === v.team.id) return v;
  const old = teamsOf(s).get(v.team.id), season = old && v.league.season.teams.some((x) => x.id === id) ? replaceTeam(v.league.season, id, entry(old)) : v.league.season;
  const next = fixSeason(autoDeck({ ...v, team: { id: t.id, name: t.name }, cards: t.cards, loans: v.loans.filter((c) => c.teamId !== id), league: { ...v.league, season }, form: { ...v.form, before: {} } }, v.formation), s);
  // 새 팀이 지금 리그의 부문 선수를 갖고 있지 않으면 오픈 리그로 옮긴다. 하던 리그는 그대로 쉰다.
  return canJoin(t.cards, groupOf(next)) ? next : openLeague(next, s, "open");
}

/** 두 팀이 함께 순위에 오른 카테고리 중 두 팀 모두 순위가 좋은 것. 있으면 더비다. */
export function derbyOf(a: CardData[], b: CardData[]): string | null {
  const mine = new Map(a.map((c) => [c.cat, c.rank]));
  const both = b.filter((c) => mine.has(c.cat)).sort((x, y) => x.rank + mine.get(x.cat)! - y.rank - mine.get(y.cat)!);
  return both[0]?.label ?? null;
}
const might = (t: BrandTeam) => teamPower(t) + Math.min(t.cards.length, 14) * 2.5;
/** depth: 이 경기에 나올 수 있는 실제 선수 수, youth: 유소년 수 */
export type Rival = { id: string; team: Team; derby: string | null; depth: number; youth: number };
const entry = (t: BrandTeam): SeasonTeam => ({ id: t.id, name: t.name, power: teamPower(t) });
/** 시즌 상대 7팀. 리그 등급마다 전력 구간(선수층 + 능력치)을 정하고, 같은 카테고리 팀(더비)을 셋까지 먼저 넣는다. */
function pickRivals(s: Snapshot, v: Save, rng: Rng, skip: string[] = []): BrandTeam[] {
  const every = collectable(s).filter((t) => t.id !== v.team.id && !skip.includes(t.id)), inside = every.filter((t) => canJoin(t.cards, groupOf(v)));
  // 한 주 자료가 적어 그 리그의 팀이 모자라면 다른 브랜드로 채운다.
  const all = (inside.length >= Math.max(1, RIVALS - skip.length) ? inside : every).sort((a, b) => might(b) - might(a));
  const [from, to] = RIVAL_WINDOW[v.league.tier], a = Math.min(Math.floor(all.length * from), Math.max(0, all.length - RIVALS));
  const mix = all.slice(a, Math.max(a + RIVALS, Math.ceil(all.length * to))).map((t) => ({ t, k: rng() })).sort((x, y) => x.k - y.k).map((x) => x.t);
  const derby = mix.filter((t) => derbyOf(v.cards, t.cards)).slice(0, 3);
  return [...derby, ...mix.filter((t) => !derby.includes(t))].slice(0, RIVALS).sort((x, y) => might(y) - might(x));
}
const RIVALS = 7;
export const groupOf = (v: Save): LeagueKey => v.group ?? "open";
/** 시작한 리그 모두(지금 뛰는 리그 포함) */
export const leaguesOf = (v: Save): Partial<Record<LeagueKey, League>> => ({ ...v.parked, [groupOf(v)]: v.league });
/** 다른 리그로 옮긴다. 하던 리그는 쉬게 두고, 처음 가는 리그면 새 시즌을 연다. */
export function openLeague(v: Save, s: Snapshot, key: LeagueKey): Save {
  if (key === groupOf(v) || !canJoin(v.cards, key)) return v;
  const { [key]: next, ...rest } = leaguesOf(v);
  return fixSeason({ ...v, group: key, parked: rest, league: next ?? { tier: 0, season: NO_SEASON } }, s);
}
export type Total = Pick<Row, "id" | "name" | "played" | "win" | "draw" | "loss" | "gd" | "gf"> & { rank: number; ppg: number; leagues: number };
/** 통합 순위표: 시작한 모든 리그의 이번 시즌 경기를 모은다. 리그마다 경기 수가 달라 경기당 승점으로 견주고, 시작 승점은 뺀다. */
export function overall(v: Save): Total[] {
  const by = new Map<string, Total>();
  for (const l of Object.values(leaguesOf(v))) {
    if (!playedOf(l.season)) continue;
    for (const r of standings(l.season, v.team.name)) {
      const t = by.get(r.id) ?? { id: r.id, name: r.name, played: 0, win: 0, draw: 0, loss: 0, gd: 0, gf: 0, rank: 0, ppg: 0, leagues: 0 };
      by.set(r.id, { ...t, played: t.played + r.played, win: t.win + r.win, draw: t.draw + r.draw, loss: t.loss + r.loss, gd: t.gd + r.gd, gf: t.gf + r.gf, leagues: t.leagues + 1 });
    }
  }
  const rows = [...by.values()].map((t) => ({ ...t, ppg: (t.win * 3 + t.draw) / t.played }));
  return rows.sort((a, b) => b.ppg - a.ppg || b.gd / b.played - a.gd / a.played || b.gf / b.played - a.gf / a.played || a.name.localeCompare(b.name, "ko")).map((r, i) => ({ ...r, rank: i + 1 }));
}
export function startSeason(v: Save, s: Snapshot): Save {
  const id = uuid();
  return { ...v, league: { tier: v.league.tier, season: { ...NO_SEASON, id, head: true, no: v.league.season.no + 1, teams: pickRivals(s, v, seeded(id)).map(entry) } } };
}
/** 시즌이 없으면 만들고, 새 주 자료에서 사라진 상대는 비슷한 전력의 팀으로 바꾼다(성적은 이어진다). */
export function fixSeason(v: Save, s: Snapshot): Save {
  let { season } = v.league;
  if (!season.teams.length) return startSeason(v, s);
  const can = new Set(collectable(s).map((t) => t.id));
  for (const t of season.teams) if (!can.has(t.id) || t.id === v.team.id) season = replaceTeam(season, t.id, entry(pickRivals(s, v, seeded(season.id + t.id), season.teams.map((x) => x.id))[0]));
  return season === v.league.season ? v : { ...v, league: { ...v.league, season } };
}
/** 고른 상대의 출전 팀. 잠긴 팀이면 null */
export function rivalOf(s: Snapshot, v: Save, id: string, rng: Rng): Rival | null {
  const t = teamsOf(s).get(id);
  if (!t || !canPlay(v.league.season, v.team.name, id)) return null;
  // 내가 임대해 온 선수는 그 팀에서 뛰지 않는다.
  const squad = buildSquad(t.cards.filter((c) => !v.loans.some((l) => l.id === c.id)), t.id, t.name), { formation, xi } = bestXI(squad, id === bossOf(v.league.season) ? undefined : pickOne(Object.keys(FORMATIONS) as Formation[], rng)); // 보스는 가장 센 구성으로 나온다
  const bench = squad.filter((c) => !xi.includes(c) && statsOf(c).pos !== "GK").sort((a, b) => worth(b) - worth(a)).slice(0, 3);
  return { id: t.id, team: makeTeam(t.name, formation, xi, bench), derby: derbyOf(v.cards, t.cards), depth: squad.filter((c) => !c.youth).length, youth: squad.filter((c) => c.youth).length };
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

/** 이번 주 급상승 선수: 지난주보다 순위가 가장 많이 오른 상위권 카드. 한 주 동안 임대가 싸다. */
export function risersOf(s: Snapshot): CardData[] {
  const up = (c: CardData) => c.prev! - c.rank;
  return collectable(s).flatMap((t) => t.cards.filter((c) => c.prev != null && c.rank <= 15 && up(c) > 0)).sort((a, b) => up(b) - up(a) || a.rank - b.rank || (a.id < b.id ? -1 : 1)).slice(0, RISERS);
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
export const loanCost = (c: CardData, risers: CardData[] = []) => LOAN_COST[statsOf(c).rarity] * (risers.some((r) => r.id === c.id) ? RISER_PRICE : 1);
export function loanIn(v: Save, c: CardData, risers: CardData[] = []): Save | null {
  const cost = loanCost(c, risers);
  if (v.loans.length >= MAX_LOANS || v.coins < cost || c.youth || c.teamId === v.team.id || v.loans.some((x) => x.id === c.id)) return null;
  // 새 선수가 오면 유소년 구성이 달라지므로 다시 편성한다.
  return autoDeck({ ...v, coins: v.coins - cost, loans: [...v.loans, c] }, v.formation);
}
export const loanOut = (v: Save, id: string): Save => autoDeck({ ...v, loans: v.loans.filter((c) => c.id !== id) }, v.formation);

export type Settled = { save: Save; outcome: Outcome; coins: number; /** 이번 시즌 처음으로 보스를 이겼는지 */ boss: boolean; league: { pts: number; rank: number; opened: Row | null; finish: (Finish & { from: number; to: number }) | null } | null };
/** 경기 결과 반영: 코인 · 경기 기록 · 리그 라운드. 시즌의 마지막 경기면 승격 · 강등을 정하고 새 시즌을 연다. */
export function settle(v: Save, s: Snapshot, r: Omit<MatchRecord, "mine" | "tier" | "outcome" | "league">): Settled {
  // 같은 경기는 한 번만 센다. 이미 남긴 경기면 코인도 승점도 다시 주지 않는다.
  const done = v.matches.find((m) => m.id === r.id);
  if (done) return { save: v, outcome: done.outcome, coins: 0, boss: false, league: null };
  const outcome: Outcome = r.us > r.them ? "win" : r.us < r.them ? "loss" : "draw";
  const boss = outcome === "win" && r.rival.id != null && r.rival.id === bossOf(v.league.season) && !v.league.season.beaten.includes(r.rival.id);
  const coins = (boss ? BOSS_COINS : 0) + REWARD[outcome] + r.us * REWARD.perGoal + (r.derby && outcome === "win" ? DERBY_COINS : 0);
  const item: MatchRecord = { mine: { ...v.team }, tier: v.league.tier, league: groupOf(v), outcome, ...r };
  const next: Save = { ...v, coins: v.coins + coins, ...addMatch(v.matches, v.carry, item) };
  if (!r.rival.id || !v.league.season.teams.some((t) => t.id === r.rival.id)) return { save: next, outcome, coins, boss, league: null };
  const round = playRound(v.league.season, v.team.name, r.rival.id, r.us, r.them), from = v.league.tier;
  const to = Math.min(TIERS.length - 1, Math.max(0, from + (round.finish?.move === "up" ? 1 : round.finish?.move === "down" ? -1 : 0)));
  const save = { ...next, league: { tier: to, season: round.season } };
  return {
    save: round.finish ? startSeason(save, s) : save, outcome, coins, boss,
    league: { pts: outcome === "win" ? 3 : outcome === "draw" ? 1 : 0, rank: round.rank, opened: round.opened, finish: round.finish && { ...round.finish, move: to > from ? "up" : to < from ? "down" : "stay", from, to } },
  };
}
/** 경기 기록만 지운다. 팀 · 해금 · 임대 · 코인 · 리그 등급은 그대로 둔다. */
export const clearRecords = (v: Save): Save => ({ ...v, matches: [], carry: NO_CARRY });

/** 새 자료를 내 팀에 입힌다. 주가 바뀌었으면 들고 있던 순위를 비교 대상으로 남긴다. */
export function syncWeek(v: Save, s: Snapshot): Save {
  if (s.week < v.form.week) return fixSeason(v, s);
  const teams = teamsOf(s);
  const before = s.week > v.form.week ? Object.fromEntries([...v.cards, ...v.loans].map((c) => [c.id, { rank: c.rank, label: c.label }])) : v.form.before;
  const loans = v.loans.flatMap((c) => teams.get(c.teamId)?.cards.find((x) => x.id === c.id) ?? []);
  return fixSeason(fixDeck({ ...v, cards: teams.get(v.team.id)?.cards ?? [], loans, form: { week: s.week, before } }), s);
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

/** 스키마 3 → 4: 승격 · 강등 포인트를 없애고 시즌 순위표로 바꾼다. 리그 등급은 그대로이고 시즌은 자료를 읽은 뒤 새로 연다. */
const fromV3 = (o: Record<string, unknown>) => ({ ...o, v: 4, league: { tier: (o.league as { tier?: number } | undefined)?.tier, season: NO_SEASON } });

export type Loaded = { kind: "none" } | { kind: "ok"; save: Save; migrated: boolean } | { kind: "bad"; raw: string };
/** 저장본 읽기. 예전 스키마면 옮기고, 깨졌으면 원본을 돌려줘 지우기 전에 물어볼 수 있게 한다. */
export function parseSave(raw: string | null): Loaded {
  if (!raw) return { kind: "none" };
  try {
    let o = JSON.parse(raw) as Record<string, unknown>;
    const migrated = o?.v === 2 || o?.v === 3;
    if (o?.v === 2) o = fromV2(o) as Record<string, unknown>;
    if (o?.v === 3) o = fromV3(o);
    const v = o as unknown as Save;
    const cards = (x: unknown) => Array.isArray(x) && x.every((c) => typeof c?.id === "string" && typeof c.rank === "number" && typeof c.cat === "string" && typeof c.label === "string" && Array.isArray(c.co) && typeof c.trials === "number");
    const league = (l: League | undefined) => !!TIERS[l?.tier as number] && validSeason(l!.season);
    const ok = v?.v === SCHEMA && typeof v.team?.id === "string" && typeof v.team.name === "string" && !!v.unlocked && cards(v.cards) && cards(v.loans) && Array.isArray(v.starters) && Array.isArray(v.bench) &&
      Array.isArray(v.matches) && v.matches.every(validMatch) && validCarry(v.carry) && v.formation in FORMATIONS && Number.isFinite(v.coins) && league(v.league) && (v.group === undefined || isLeague(v.group)) && Object.entries(v.parked ?? {}).every(([k, l]) => isLeague(k) && league(l)) && !!v.form?.before;
    return ok ? { kind: "ok", save: fixDeck(v), migrated } : { kind: "bad", raw };
  } catch {
    return { kind: "bad", raw };
  }
}
