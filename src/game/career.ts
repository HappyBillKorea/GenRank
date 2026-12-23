// 선수의 통산 기록과 별명. 따로 저장하지 않고 경기 기록의 득점 선수에서 센다.
import type { MatchRecord } from "./records";

export type Career = { name: string; goals: number; games: number; /** 이어서 골을 넣은 경기 수 */ run: number; title: string | null };
/** 별명과 조건. 앞에 있는 것일수록 귀하고, 팀마다 한 별명은 한 선수만 갖는다. */
const TITLES: { name: string; value: (s: Tally) => number; min: number }[] = [
  { name: "더비의 사나이", value: (s) => s.derby, min: 3 },
  { name: "해트트릭 장인", value: (s) => s.hat, min: 1 },
  { name: "후반의 해결사", value: (s) => s.late, min: 3 },
  { name: "연속골 행진", value: (s) => s.run, min: 3 },
  { name: "팀의 간판", value: (s) => s.goals, min: 5 },
];
export const TITLE_WHY: Record<string, string> = { "더비의 사나이": "더비에서 3골 이상, 팀에서 가장 많이", "해트트릭 장인": "한 경기 3골", "후반의 해결사": "75분 뒤에 3골 이상", "연속골 행진": "3경기 이상 이어서 득점", "팀의 간판": "통산 5골 이상, 팀에서 가장 많이" };
type Tally = { name: string; goals: number; games: number; run: number; derby: number; late: number; hat: number };

/** 이 팀을 맡아 치른 경기의 득점 순위. matches 는 최근 경기가 앞이다. */
export function careersOf(matches: MatchRecord[], teamId: string): Career[] {
  const by = new Map<string, Tally & { alive: boolean }>();
  for (const m of matches) {
    if (m.mine.id !== teamId || !m.scorers) continue;
    const now = new Map<string, number>();
    for (const s of m.scorers) {
      if (!s.us) continue;
      const t = by.get(s.name) ?? { name: s.name, goals: 0, games: 0, run: 0, derby: 0, late: 0, hat: 0, alive: true };
      by.set(s.name, t);
      t.goals += 1;
      if (m.derby) t.derby += 1;
      if (s.minute >= 75) t.late += 1;
      now.set(s.name, (now.get(s.name) ?? 0) + 1);
    }
    for (const t of by.values()) {
      const n = now.get(t.name) ?? 0;
      if (n) t.games += 1;
      if (n >= 3) t.hat += 1;
      if (n && t.alive) t.run += 1;
      else t.alive = false;
    }
  }
  // 최근 경기에서 골이 없던 선수의 연속 기록은 0 이다(뒤늦게 표에 들어온 선수를 바로잡는다).
  const last = matches.find((m) => m.mine.id === teamId && m.scorers);
  for (const t of by.values()) if (!last?.scorers?.some((s) => s.us && s.name === t.name)) t.run = 0;
  const list = [...by.values()].sort((a, b) => b.goals - a.goals || b.games - a.games || a.name.localeCompare(b.name, "ko"));
  const title = new Map<string, string>();
  for (const x of TITLES) {
    const best = list.filter((t) => !title.has(t.name) && x.value(t) >= x.min).sort((a, b) => x.value(b) - x.value(a))[0];
    if (best) title.set(best.name, x.name);
  }
  return list.map((t) => ({ name: t.name, goals: t.goals, games: t.games, run: t.run, title: title.get(t.name) ?? null }));
}
/** 이번 경기로 새로 생긴 별명 */
export function newTitles(matches: MatchRecord[], teamId: string): Career[] {
  const before = new Map(careersOf(matches.slice(1), teamId).map((c) => [c.name, c.title]));
  return careersOf(matches, teamId).filter((c) => c.title && c.title !== before.get(c.name));
}
