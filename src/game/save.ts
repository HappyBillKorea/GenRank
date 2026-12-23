// localStorage 에 남기는 내 팀 기록과 그 규칙. 화면과 떨어진 순수 코드다.
import { DEMOTE_AT, DUPLICATE_COINS, ODDS, POOL_PER_CATEGORY, PROMOTE_AT, PULL_COST, RARITIES, REWARD, RIVAL_MIX, RIVAL_NAMES, TIERS, type Pos, type Rarity } from "./config";
import { FORMATIONS, makeTeam, type Formation, type Team } from "./engine";
import { baseOf, cardsOf, formOf, statsOf, type CardData, type Snapshot } from "./stats";

export const SAVE_KEY = "rankmon.save.v1";
export const SNAP_KEY = "rankmon.snapshot.v1";
export const BENCH_SIZE = 5;

export type Outcome = "win" | "draw" | "loss";
export type HistoryItem = { at: number; week: string; tier: number; rival: string; us: number; them: number; rating: number; outcome: Outcome };
export type Save = {
  v: 1;
  /** 모은 카드. last 는 마지막으로 본 자료(순위 자료에서 빠져도 선수를 잃지 않게) */
  owned: Record<string, { at: number; last: CardData }>;
  formation: Formation;
  starters: string[];
  bench: string[];
  coins: number;
  freeDay: string | null;
  league: { tier: number; up: number; down: number };
  record: { win: number; draw: number; loss: number };
  history: HistoryItem[];
  /** 이번 주 폼 변화의 비교 대상: 주가 바뀔 때 들고 있던 지난 자료의 순위 */
  form: { week: string; before: Record<string, number> };
};

type Rng = () => number;
const pickOne = <T,>(xs: T[], rng: Rng) => xs[Math.floor(rng() * xs.length)];
const roll = (odds: Record<Rarity, number>, rng: Rng): Rarity => {
  let r = rng() * RARITIES.reduce((t, k) => t + odds[k], 0);
  return RARITIES.find((k) => (r -= odds[k]) < 0) ?? "common";
};

/** 뽑기에 나오는 카드: 카테고리마다 상위 10곳 */
export const poolOf = (s: Snapshot): CardData[] => s.cats.flatMap((c) => cardsOf({ ...s, cats: [{ ...c, rows: c.rows.slice(0, POOL_PER_CATEGORY) }] }));

function drawFrom(pool: CardData[], odds: Record<Rarity, number>, rng: Rng): CardData {
  const by = (r: Rarity) => pool.filter((c) => statsOf(c).rarity === r);
  const first = by(roll(odds, rng));
  return pickOne(first.length ? first : pool, rng);
}

export const STARTER_SHAPE: [Pos, number][] = [["FW", 3], ["MF", 4], ["DF", 3], ["GK", 1]];
/** 스타터 팩 11장: 포지션 최소 인원을 채우고, 겹치지 않으며, 공격수 1장은 영웅으로 보장한다. */
export function starterPack(s: Snapshot, rng: Rng): CardData[] {
  const pool = poolOf(s), out: CardData[] = [];
  for (const [pos, n] of STARTER_SHAPE)
    for (let i = 0; i < n; i++) {
      const left = pool.filter((c) => statsOf(c).pos === pos && !out.some((o) => o.id === c.id));
      out.push(drawFrom(left, pos === "FW" && i === 0 ? { legend: 0, epic: 100, rare: 0, common: 0 } : ODDS, rng));
    }
  return out;
}

export const newSave = (s: Snapshot): Save => ({
  v: 1, owned: {}, formation: "balanced", starters: [], bench: [], coins: 0, freeDay: null,
  league: { tier: 0, up: 0, down: 0 }, record: { win: 0, draw: 0, loss: 0 }, history: [], form: { week: s.week, before: {} },
});

export const addCards = (v: Save, cards: CardData[], at: number): Save => ({ ...v, owned: { ...v.owned, ...Object.fromEntries(cards.map((c) => [c.id, { at, last: c }])) } });
export const ownedCards = (v: Save): CardData[] => Object.values(v.owned).map((o) => o.last);

/** 가장 센 팀 자동 편성. 세 포메이션을 모두 견줘 고르거나, 정한 포메이션에 맞춘다. */
export function autoDeck(v: Save, fixed?: Formation): Save {
  const cards = ownedCards(v);
  const worth = (c: CardData) => { const s = statsOf(c); return s.base + s.form + s.sta * 0.2; };
  const by = (p: Pos) => cards.filter((c) => statsOf(c).pos === p).sort((a, b) => worth(b) - worth(a));
  const plans = (fixed ? [fixed] : (Object.keys(FORMATIONS) as Formation[])).map((f) => {
    const need: Record<Pos, number> = { GK: 1, FW: 0, MF: 0, DF: 0 };
    for (const r of FORMATIONS[f].roles) need[r] += 1;
    const xi = (Object.keys(need) as Pos[]).flatMap((p) => by(p).slice(0, need[p]));
    return { f, xi, sum: xi.reduce((t, c) => t + worth(c), 0) };
  });
  const best = plans.sort((a, b) => b.sum - a.sum)[0];
  const ids = best.xi.map((c) => c.id);
  return { ...v, formation: best.f, starters: ids, bench: autoBench(v, ids) };
}
/** 벤치: 남은 카드 중 센 순서. 골키퍼 한 명을 챙기고, 필드 포지션이 고르게 들어가게 한다. */
export function autoBench(v: Save, starters: string[]): string[] {
  const rest = ownedCards(v).filter((c) => !starters.includes(c.id)).sort((a, b) => statsOf(b).base + statsOf(b).form - statsOf(a).base - statsOf(a).form);
  const first = (["FW", "MF", "DF", "GK"] as Pos[]).flatMap((p) => rest.filter((c) => statsOf(c).pos === p).slice(0, 1));
  return [...first, ...rest.filter((c) => !first.includes(c))].slice(0, BENCH_SIZE).map((c) => c.id);
}
/** 선발 한 자리를 다른 내 카드로 바꾼다(골키퍼 자리는 골키퍼끼리만). */
export function setStarter(v: Save, outId: string, inId: string): Save {
  const a = v.owned[outId], b = v.owned[inId];
  if (!a || !b || v.starters.includes(inId) || (statsOf(a.last).pos === "GK") !== (statsOf(b.last).pos === "GK")) return v;
  const starters = v.starters.map((id) => (id === outId ? inId : id));
  return { ...v, starters, bench: autoBench(v, starters) };
}
export function deckReady(v: Save): boolean {
  const xi = v.starters.map((id) => v.owned[id]?.last).filter(Boolean);
  return xi.length === 5 && new Set(v.starters).size === 5 && xi.filter((c) => statsOf(c).pos === "GK").length === 1;
}
export const myTeam = (v: Save, name: string): Team => makeTeam(name, v.formation, v.starters.map((id) => v.owned[id].last), v.bench.map((id) => v.owned[id]?.last).filter(Boolean));

/** 상대 팀: 실제 브랜드로 만들고, 리그 등급이 오를수록 상위 순위 비중이 높다. 내 선발과 같은 카드는 빼 준다. */
export function rivalTeam(s: Snapshot, tier: number, mine: string[], rng: Rng): Team {
  const pool = poolOf(s).filter((c) => !mine.includes(c.id));
  const formation = pickOne(Object.keys(FORMATIONS) as Formation[], rng);
  const xi: CardData[] = [];
  const add = (pos: Pos) => xi.push(drawFrom(pool.filter((c) => statsOf(c).pos === pos && !xi.some((x) => x.id === c.id)), RIVAL_MIX[tier], rng));
  (["GK", ...FORMATIONS[formation].roles] as Pos[]).forEach(add);
  const names = [...xi];
  (["FW", "MF"] as Pos[]).forEach(add);
  return makeTeam(pickOne(RIVAL_NAMES[tier], rng), formation, names, xi.slice(5));
}

/** 한국 날짜(무료 뽑기는 자정에 다시 찬다) */
export const kstDay = (now: number) => new Date(now + 9 * 3600_000).toISOString().slice(0, 10);
export const freeReady = (v: Save, now: number) => v.freeDay !== kstDay(now);
export function pull(v: Save, s: Snapshot, now: number, rng: Rng): { save: Save; card: CardData; duplicate: boolean } | null {
  const free = freeReady(v, now);
  if (!free && v.coins < PULL_COST) return null;
  const card = drawFrom(poolOf(s), ODDS, rng);
  const duplicate = !!v.owned[card.id];
  const paid: Save = { ...v, coins: v.coins - (free ? 0 : PULL_COST) + (duplicate ? DUPLICATE_COINS : 0), freeDay: free ? kstDay(now) : v.freeDay };
  return { save: duplicate ? paid : withBench(addCards(paid, [card], now)), card, duplicate };
}
const withBench = (v: Save): Save => ({ ...v, bench: autoBench(v, v.starters) });

export type Settled = { save: Save; outcome: Outcome; coins: number; move: "up" | "down" | null };
/** 경기 결과 반영: 이기면 승격 포인트 +3, 비기면 +1, 지면 강등 포인트 +1(이기면 1 줄어든다) */
export function settle(v: Save, r: { us: number; them: number; rating: number; rival: string; week: string; at: number }): Settled {
  const outcome: Outcome = r.us > r.them ? "win" : r.us < r.them ? "loss" : "draw";
  const coins = REWARD[outcome] + r.us * REWARD.perGoal;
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
  const item: HistoryItem = { at: r.at, week: r.week, tier: v.league.tier, rival: r.rival, us: r.us, them: r.them, rating: r.rating, outcome };
  return { save: { ...v, coins: v.coins + coins, league: { tier, up, down }, record: { ...v.record, [outcome]: v.record[outcome] + 1 }, history: [item, ...v.history].slice(0, 30) }, outcome, coins, move };
}

/**
 * 새 자료를 내 카드에 입힌다. 주가 바뀌었으면 들고 있던 순위를 비교 대상으로 남긴다.
 * 순위 자료에서 빠진 브랜드는 최저 능력치(기본 55)·컨디션 0 으로 둔다.
 */
export function syncWeek(v: Save, s: Snapshot): Save {
  if (s.week < v.form.week) return v;
  const now = new Map(cardsOf(s).map((c) => [c.id, c]));
  const cats = new Set(s.cats.map((c) => c.key));
  const next = s.week > v.form.week;
  const before = next ? Object.fromEntries(Object.entries(v.owned).map(([id, o]) => [id, o.last.rank])) : v.form.before;
  const owned = Object.fromEntries(
    Object.entries(v.owned).map(([id, o]) => [id, { ...o, last: now.get(id) ?? (cats.has(o.last.cat) ? { ...o.last, rank: Math.max(o.last.rank, 51), prev: null } : o.last) }]),
  );
  return { ...v, owned, form: { week: s.week, before } };
}

export type FormRow = { card: CardData; before: number; after: number; form: number };
/** 이번 주 폼 변화. 지난주 값은 들고 있던 자료의 순위, 없으면 GenRank 의 previous_rank 로 계산한다. */
export function weeklyForm(v: Save): { rows: FormRow[]; ace: FormRow | null } {
  const rows = ownedCards(v).flatMap((card): FormRow[] => {
    const prev = v.form.before[card.id] ?? card.prev;
    return prev == null ? [] : [{ card, before: baseOf(prev), after: baseOf(card.rank), form: formOf(card.rank, card.prev) }];
  });
  const ace = [...rows].sort((a, b) => b.before - a.before || Number(v.starters.includes(b.card.id)) - Number(v.starters.includes(a.card.id)) || a.after - b.after)[0] ?? null;
  const moved = rows.filter((r) => r.after !== r.before).sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || a.after - b.after);
  return { rows: moved, ace };
}

/** 저장본 읽기. 모양이 깨졌으면 null */
export function parseSave(raw: string | null): Save | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Save;
    const ok = v?.v === 1 && typeof v.owned === "object" && Object.values(v.owned).every((o) => typeof o?.last?.id === "string" && typeof o.last.rank === "number" && typeof o.last.cat === "string") &&
      Array.isArray(v.starters) && Array.isArray(v.bench) && Array.isArray(v.history) && v.formation in FORMATIONS && Number.isFinite(v.coins) && !!TIERS[v.league?.tier] && !!v.record && !!v.form;
    return ok ? (deckReady(v) ? v : autoDeck(v)) : null;
  } catch {
    return null;
  }
}
