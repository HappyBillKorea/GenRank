import { positionOf, SOURCES_FULL, YOUTH_BASE, YOUTH_STAMINA, type Pos, type Rarity } from "./config";

/**
 * 선수 카드 = 한 브랜드 팀이 한 카테고리 순위에 오른 기록. 값이 없는 변수는 null 이고, 화면과 계산에서 뺀다.
 *   ai / aiTotal        최근 4주에 이 브랜드를 한 번이라도 언급한 AI 수 / 전체 AI 수
 *   mentions / trials   최근 4주에 이 부문 질문에 답한 횟수 중 이 브랜드를 언급한 횟수
 *   asked / questions   이 부문 질문 중 이 브랜드가 나온 질문 수 / 부문 전체 질문 수
 *   sources             이 부문에서 이 브랜드를 말한 답이 인용한 서로 다른 사이트 수
 *   old                 4주 전 순위(측정 방식의 큰 버전이 같을 때만)
 *   co                  함께 자주 언급되는 브랜드의 id
 * youth 가 있으면 GenRank 자료가 아니라 선수단을 채우는 유소년 선수다.
 */
export type CardData = { id: string; label: string; cat: string; catName: string; teamId: string; team: string; rank: number; prev: number | null; ai: number; aiTotal: number; mentions: number; trials: number; asked: number | null; questions: number; sources: number | null; old: number | null; co: string[]; youth?: { pos: Pos; no: number } };
/** 서버가 주는 한 주치 자료. brand·co 는 brands 의 번호 */
export type SnapRow = [brand: number, rank: number, prev: number | null, ai: number, mentions: number, sources: number | null, old: number | null, asked: number | null];
export type Snapshot = { week: string; fetchedAt: string; stale: boolean; brands: [id: string, name: string, co: number[], slug?: string | null][]; cats: { key: string; name: string; aiTotal: number; trials: number; questions: number; rows: SnapRow[] }[] };
/** slug: GenRank 브랜드 페이지 주소에 쓰는 이름. 예전 저장본에는 없다 */
export type BrandTeam = { id: string; name: string; cards: CardData[]; slug?: string | null };

export type Stats = { pos: Pos; base: number; atk: number; def: number; sta: number; form: number; chance: number | null; pass: number | null; growth: number | null; all: boolean; special: boolean; rarity: Rarity };

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const baseOf = (rank: number) => clamp(100 - (rank - 1) * 4, 55, 99);
export const formOf = (rank: number, prev: number | null) => (prev == null ? 0 : clamp((prev - rank) * 2, -10, 10));
/** 모든 능력치는 50~99 */
const fit = (v: number) => Math.round(clamp(v, 50, 99));
/** 체력: 언급률(mentions / trials). 언급률이 없으면 언급한 AI 비율 */
export const staminaOf = (c: Pick<CardData, "mentions" | "trials" | "ai" | "aiTotal">) => fit(50 + (c.trials > 0 ? c.mentions / c.trials : c.aiTotal > 0 ? c.ai / c.aiTotal : 0) * 50);
export const chanceOf = (asked: number | null, questions: number) => (asked == null || questions <= 0 ? null : fit(50 + Math.min(1, asked / questions) * 49));
export const passOf = (sources: number | null) => (sources == null ? null : fit(50 + (Math.min(sources, SOURCES_FULL) / SOURCES_FULL) * 49));
export const growthOf = (rank: number, old: number | null) => (old == null ? null : clamp(70 + (old - rank) * 3, 50, 99));
export const rarityOf = (rank: number): Rarity => (rank <= 1 ? "legend" : rank <= 3 ? "epic" : rank <= 6 ? "rare" : "common");
const MOD: Record<Pos, [atk: number, def: number]> = { FW: [6, -6], MF: [2, 2], DF: [-6, 6], GK: [0, 8] };

export function statsOf(c: CardData): Stats {
  const pos = c.youth?.pos ?? positionOf(c.cat);
  const base = c.youth ? YOUTH_BASE + ((c.youth.no % 5) - 2) : baseOf(c.rank);
  const line = { pos, base, atk: fit(base + MOD[pos][0]), def: fit(base + MOD[pos][1]) };
  // 유소년은 측정 기록이 없으므로 변수 능력치와 특성이 없다.
  if (c.youth) return { ...line, atk: base + MOD[pos][0], def: base + MOD[pos][1], sta: YOUTH_STAMINA, form: 0, chance: null, pass: null, growth: null, all: false, special: false, rarity: "youth" };
  return {
    ...line, sta: staminaOf(c), form: formOf(c.rank, c.prev), chance: chanceOf(c.asked, c.questions), pass: passOf(c.sources), growth: growthOf(c.rank, c.old),
    all: c.aiTotal > 1 && c.ai === c.aiTotal, special: c.ai === 1, rarity: rarityOf(c.rank),
  };
}
/** 두 브랜드가 AI 답에 함께 자주 나오는지. 어느 쪽 목록에 있어도 된다. */
export const linked = (a: CardData, b: CardData) => !a.youth && !b.youth && a.teamId !== b.teamId && (a.co.includes(b.teamId) || b.co.includes(a.teamId));

/** 카테고리 이름의 앞부분: "스마트폰 및 태블릿" → "스마트폰" */
export const shortCat = (name: string) => name.split(/ 및 |,|\(|·/)[0].trim();
/** 화면에 쓰는 브랜드 이름: 뒤에 붙은 괄호 설명을 뗀다 */
export const nick = (name: string) => {
  const s = name.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return s.length >= 2 ? s : name;
};

const cache = new WeakMap<Snapshot, Map<string, BrandTeam>>();
/** 카테고리별 순위 자료를 브랜드별로 모아 팀을 만든다. 카드는 높은 순위부터. */
export function teamsOf(s: Snapshot): Map<string, BrandTeam> {
  const hit = cache.get(s);
  if (hit) return hit;
  const teams = new Map<string, BrandTeam>();
  for (const c of s.cats) for (const [b, rank, prev, ai, mentions, sources, old, asked] of c.rows) {
    const [teamId, name, co, slug] = s.brands[b];
    const t = teams.get(teamId) ?? { id: teamId, name: nick(name), cards: [], slug };
    t.cards.push({ id: `${c.key}:${teamId}`, label: shortCat(c.name), cat: c.key, catName: c.name, teamId, team: nick(name), rank, prev, ai, aiTotal: c.aiTotal, mentions, trials: c.trials, asked, questions: c.questions, sources, old, co: co.map((i) => s.brands[i][0]) });
    teams.set(teamId, t);
  }
  for (const t of teams.values()) t.cards.sort((a, b) => a.rank - b.rank || a.cat.localeCompare(b.cat));
  cache.set(s, teams);
  return teams;
}
