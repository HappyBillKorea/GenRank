"use client";

// 연속 출석과 오늘의 경기 전적. 이 브라우저에만 저장하고, 다시 오면 이어진다.
import type { DailyResult } from "../daily";
import { kstDay } from "../save";
import { read, write } from "./store";

const KEY = "rankmon.days", DAY = 86_400_000, KEEP = 60;
export type Days = { visit: { day: string; streak: number; total: number }; games: DailyResult[] };
const EMPTY: Days = { visit: { day: "", streak: 0, total: 0 }, games: [] };
export function readDays(): Days {
  try {
    const d = JSON.parse(read(KEY) ?? "null") as Partial<Days> | null, v = d?.visit;
    return { visit: v && typeof v.day === "string" && v.streak > 0 && v.total > 0 ? v : EMPTY.visit, games: Array.isArray(d?.games) ? d.games.filter((g) => g && typeof g.day === "string" && Number.isInteger(g.us) && Number.isInteger(g.them)) : [] };
  } catch {
    return EMPTY;
  }
}
/** 오늘 왔다고 적는다. 어제도 왔으면 연속이 하루 늘고, 하루라도 건너뛰면 1일부터 다시 센다. */
export function visit(now: number): Days {
  const d = readDays(), day = kstDay(now);
  if (d.visit.day === day) return d;
  const next: Days = { ...d, visit: { day, streak: d.visit.day === kstDay(now - DAY) ? d.visit.streak + 1 : 1, total: d.visit.total + 1 } };
  write(KEY, JSON.stringify(next));
  return next;
}
/** 오늘의 경기 결과를 남긴다. 하루에 하나, 최근 60일까지 */
export function keepGame(r: DailyResult) {
  const d = readDays();
  if (d.games.some((g) => g.day === r.day)) return;
  write(KEY, JSON.stringify({ ...d, games: [r, ...d.games].sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, KEEP) }));
}
export const tally = (games: DailyResult[]) => ({ win: games.filter((g) => g.us > g.them).length, draw: games.filter((g) => g.us === g.them).length, loss: games.filter((g) => g.us < g.them).length });
