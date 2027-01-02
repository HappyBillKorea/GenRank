// 오늘의 경기: 그날은 누구나 같은 팀 · 같은 상대 · 같은 난수로 겨룬다. 전적과 리그에는 들어가지 않는다.
import { DAILY_COINS } from "./config";
import { createMatch, makeTeam, type Match } from "./engine";
import { playOut } from "./runner";
import { bestXI, buildSquad, collectable, derbyOf, kstDay, startable, teamPower, type Save } from "./save";
import { seeded } from "./season";
import { statsOf, type BrandTeam, type Snapshot } from "./stats";

export type DailyResult = { day: string; us: number; them: number; rating: number; /** 감독이 아무것도 하지 않았을 때의 점수 */ auto: [number, number]; mine: string; rival: string; streak: number };
export type Daily = { day: string; mine: BrandTeam; rival: BrandTeam; derby: string | null; match: Match; auto: [number, number] };

/** 날짜마다 정해 둔 대진. 자정 전에 미리 정해 저장하므로 예고한 대로 열리고, 낮에 새 측정이 나와도 상대가 바뀌지 않는다. */
export type Pin = { a: string; b: string; seed: number; names: [string, string]; auto: [number, number]; week: string };
export type Pins = Record<string, Pin>;
/** 감독이 손대지 않은 기본 출전 명단 */
export function lineup(t: BrandTeam) {
  const squad = buildSquad(t.cards, t.id, t.name), { formation, xi } = bestXI(squad);
  const bench = squad.filter((c) => !xi.includes(c)).sort((a, b) => statsOf(b).base - statsOf(a).base).slice(0, 5);
  return makeTeam(t.name, formation, xi, bench);
}
export function dailyOf(s: Snapshot, now: number, pins: Pins = {}): Daily {
  const day = kstDay(now), pin = pins[day], team = (id?: string) => collectable(s).find((t) => t.id === id), pa = team(pin?.a), pb = team(pin?.b);
  if (pin && pa && pb) return ready(day, pa, pb, pin.seed);
  const rng = seeded(`daily:${day}:${s.week}`);
  const order = (list: BrandTeam[]) => [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
  const from = order(startable(s)), mine = from[Math.floor(rng() * from.length)];
  // 실력으로 갈리게, 전력이 비슷한 팀 여덟 가운데 하나를 상대로 둔다.
  const near = order(collectable(s).filter((t) => t.id !== mine.id)).sort((a, b) => Math.abs(teamPower(a) - teamPower(mine)) - Math.abs(teamPower(b) - teamPower(mine))).slice(0, 8);
  const rival = near[Math.floor(rng() * near.length)];
  return ready(day, mine, rival, Math.floor(rng() * 2 ** 31));
}
function ready(day: string, mine: BrandTeam, rival: BrandTeam, seed: number): Daily {
  const match = createMatch(lineup(mine), lineup(rival), seed), end = playOut(match);
  return { day, mine, rival, derby: derbyOf(mine.cards, rival.cards), match, auto: [end.score.home, end.score.away] };
}
export const dailyDone = (v: Save, now: number) => (v.daily?.day === kstDay(now) ? v.daily : null);
/** 결과를 남긴다. 하루에 처음 마친 결과만 남고 코인도 한 번만 준다. */
export function settleDaily(v: Save, d: Daily, m: Match, rating: number): { save: Save; result: DailyResult; coins: number } {
  if (v.daily?.day === d.day) return { save: v, result: v.daily, coins: 0 };
  const yesterday = new Date(Date.parse(d.day) - 86_400_000).toISOString().slice(0, 10);
  const result: DailyResult = { day: d.day, us: m.score.home, them: m.score.away, rating, auto: d.auto, mine: d.mine.name, rival: d.rival.name, streak: v.daily?.day === yesterday ? v.daily.streak + 1 : 1 };
  return { save: { ...v, coins: v.coins + DAILY_COINS, daily: result }, result, coins: DAILY_COINS };
}
export function dailyText(r: DailyResult, game: string): string {
  const gain = r.us - r.them - (r.auto[0] - r.auto[1]);
  return `${game} 오늘의 경기 ${Number(r.day.slice(5, 7))}/${Number(r.day.slice(8, 10))}\n${r.mine} ${r.us}:${r.them} ${r.rival}\n감독 평점 ${r.rating.toFixed(1)} · 감독 없이는 ${r.auto[0]}:${r.auto[1]}${gain > 0 ? ` (골 차 +${gain})` : ""}`;
}

const DAY = 86_400_000;
export const pinOf = (s: Snapshot, d: Daily): Pin => ({ a: d.mine.id, b: d.rival.id, seed: d.match.seed, names: [d.mine.name, d.rival.name], auto: d.auto, week: s.week });
/** 오늘과 내일의 대진을 채우고 2주가 지난 것은 버린다. 이미 정한 대진은 바꾸지 않고, 새 측정이 나왔으면 가만히 뒀을 때의 점수만 다시 잰다. */
export function pinDays(s: Snapshot, old: Pins, now: number): Pins {
  const out: Pins = Object.fromEntries(Object.entries(old).filter(([d]) => d >= kstDay(now - 14 * DAY)));
  for (const at of [now - DAY, now, now + DAY]) {
    const day = kstDay(at), pin = out[day];
    if (!pin || (pin.week !== s.week && day >= kstDay(now))) out[day] = pinOf(s, dailyOf(s, at, out));
  }
  return out;
}
