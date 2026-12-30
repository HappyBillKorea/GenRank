// 주마다 바뀐 팀 전력. 지난 주의 AI 언급 수는 GenRank 가 주지 않으므로, 모든 주를 순위만으로 똑같이 계산해 견준다.
import { collectable, teamPower } from "./save";
import type { Snapshot, SnapRow } from "./stats";

/** power: 브랜드 id → 그 주의 전력. 그 주에 팀이 될 만큼 순위에 오르지 못한 브랜드는 없다. */
export type PowerWeek = { week: string; power: Record<string, number> };
export type RankCat = { key: string; name: string; rows: { id: string; name: string; rank: number }[] };
export const KEEP_WEEKS = 26;

export function powerWeek(week: string, cats: RankCat[]): PowerWeek {
  const no = new Map<string, number>(), brands: Snapshot["brands"] = [];
  for (const c of cats) for (const x of c.rows) if (!no.has(x.id)) {
    no.set(x.id, brands.length);
    brands.push([x.id, x.name, []]);
  }
  const s: Snapshot = { week, fetchedAt: "", stale: false, brands, cats: cats.map((c) => ({ key: c.key, name: c.name, aiTotal: 0, trials: 0, questions: 0, rows: c.rows.map((x): SnapRow => [no.get(x.id)!, x.rank, null, 0, 0, null, null, null]) })) };
  return { week, power: Object.fromEntries(collectable(s).map((t) => [t.id, teamPower(t)])) };
}
export const rankCats = (s: Snapshot): RankCat[] => s.cats.map((c) => ({ key: c.key, name: c.name, rows: c.rows.map((r) => ({ id: s.brands[r[0]][0], name: s.brands[r[0]][1], rank: r[1] })) }));
export const addWeek = (all: PowerWeek[], w: PowerWeek): PowerWeek[] => [...all.filter((x) => x.week !== w.week), w].sort((a, b) => a.week.localeCompare(b.week)).slice(-KEEP_WEEKS);
/** 한 브랜드의 점들. 이번 주(week)까지만, 기록이 있는 주만 */
export const lineOf = (all: PowerWeek[], id: string, week: string) => all.filter((w) => w.week <= week && w.power[id] != null).map((w) => ({ week: w.week, power: w.power[id] }));
export const weekBefore = (week: string) => new Date(Date.parse(week) - 7 * 86_400_000).toISOString().slice(0, 10);

export type Shift = { up: number; down: number; same: number; best: { id: string; from: number; to: number } | null; worst: { id: string; from: number; to: number } | null };
/** 바로 지난주와 견준 모든 팀의 변화. 지난주 자료가 없으면 null */
export function shiftOf(all: PowerWeek[], week: string): Shift | null {
  const now = all.find((w) => w.week === week), was = all.find((w) => w.week === weekBefore(week));
  if (!now || !was) return null;
  const list = Object.entries(now.power).flatMap(([id, to]) => (was.power[id] == null ? [] : [{ id, from: was.power[id], to }])).sort((a, b) => b.to - b.from - (a.to - a.from) || (a.id < b.id ? -1 : 1));
  const best = list[0], worst = list.at(-1);
  return { up: list.filter((x) => x.to > x.from).length, down: list.filter((x) => x.to < x.from).length, same: list.filter((x) => x.to === x.from).length, best: best && best.to > best.from ? best : null, worst: worst && worst.to < worst.from ? worst : null };
}
