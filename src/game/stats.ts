import { positionOf, type Pos, type Rarity } from "./config";

/** 카드에 쓰는 GenRank 값. ai = 최근 4주에 이 브랜드를 한 번이라도 언급한 AI 수, aiTotal = 전체 AI 수 */
export type CardData = { id: string; name: string; cat: string; rank: number; prev: number | null; ai: number; aiTotal: number };
/** 서버가 주는 한 주치 자료. rows = [브랜드 id, 이름, 순위, 지난주 순위, 언급한 AI 수] */
export type SnapRow = [id: string, name: string, rank: number, prev: number | null, ai: number];
export type Snapshot = { week: string; fetchedAt: string; stale: boolean; cats: { key: string; name: string; aiTotal: number; rows: SnapRow[] }[] };

export type Stats = { pos: Pos; base: number; atk: number; def: number; sta: number; form: number; rarity: Rarity };

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const baseOf = (rank: number) => clamp(100 - (rank - 1) * 4, 55, 99);
export const formOf = (rank: number, prev: number | null) => (prev == null ? 0 : clamp((prev - rank) * 2, -10, 10));
export const staminaOf = (ai: number, total: number) => Math.round(50 + (total > 0 ? ai / total : 0) * 50);
export const rarityOf = (rank: number): Rarity => (rank <= 1 ? "legend" : rank <= 3 ? "epic" : rank <= 6 ? "rare" : "common");
const MOD: Record<Pos, [atk: number, def: number]> = { FW: [6, -6], MF: [2, 2], DF: [-6, 6], GK: [0, 8] };

export function statsOf(c: CardData): Stats {
  const pos = positionOf(c.cat);
  const base = baseOf(c.rank);
  return { pos, base, atk: base + MOD[pos][0], def: base + MOD[pos][1], sta: staminaOf(c.ai, c.aiTotal), form: formOf(c.rank, c.prev), rarity: rarityOf(c.rank) };
}

export function cardsOf(s: Snapshot): CardData[] {
  return s.cats.flatMap((c) => c.rows.map(([id, name, rank, prev, ai]) => ({ id: `${c.key}:${id}`, name, cat: c.key, rank, prev, ai, aiTotal: c.aiTotal })));
}
