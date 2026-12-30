import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { factsOf, type Fact } from "@/game/facts";
import type { Answers } from "@/game/asks";
import type { Board } from "@/game/board";
import type { PowerWeek } from "@/game/power";
import { readAnswers, readAsks, readExtra, readPower, readSnapshot, readVotes, type Asks } from "@/game/server";
import { boardOf } from "@/lib/daily";
import { NO_EXTRA } from "@/game/table";
import type { Snapshot } from "@/game/stats";
import type { Votes } from "@/game/votes";

const WAIT = 5_000;
/** 늦거나 실패하면 기다리지 않고 빈 값을 준다. 화면은 그 자리에 안내를 보여 준다. */
async function soon<T>(what: string, read: () => Promise<T>, empty: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`${WAIT / 1000}초 안에 응답 없음`)), WAIT); });
  try {
    return await Promise.race([read(), late]);
  } catch (e) {
    console.error(`[game] ${what}를 읽지 못함: ${(e as Error).message}`);
    return empty;
  } finally {
    clearTimeout(timer);
  }
}
/** 한 번 읽은 자료를 다시 쓰는 시간. 같은 자료면 팀과 발견을 다시 계산하지 않아 화면이 빨리 열리고, DB 가 멈춰도 마지막 자료로 계속한다. */
const REUSE = 30_000;
let last: { s: Snapshot; at: number } | null = null;
const found = new WeakMap<Snapshot, Fact[]>();
/** 화면이 읽는 이번 주 자료. DB 가 늦거나 멈추면 기다리지 않고 null 을 준다(화면은 안내를 보여 준다). */
export const weekly = cache(async (): Promise<Snapshot | null> => {
  await connection();
  if (last && Date.now() - last.at < REUSE) return last.s;
  const s = await soon("선수 자료", readSnapshot, null);
  if (s) last = { s, at: Date.now() };
  return last?.s ?? null;
});

/** 이번 주 발견. 따로 셈해 둔 자료를 못 읽으면 스냅샷만으로 찾는다. */
export const finds = cache(async (): Promise<Fact[]> => {
  const s = await weekly();
  if (!s) return [];
  const hit = found.get(s);
  if (hit) return hit;
  const extra = await soon("발견 자료", readExtra, NO_EXTRA), list = factsOf(s, extra);
  if (extra !== NO_EXTRA) found.set(s, list);
  return list;
});
/** 이번 주 AI별 언급 수. 아직 없거나 다른 주의 것이면 null */
export const votes = cache(async (): Promise<Votes | null> => {
  const s = await weekly(), v = s && (await soon("AI별 언급 수", readVotes, null));
  return v && v.week === s.week ? v : null;
});
/** 주별 팀 전력. 못 읽으면 빈 목록 */
export const powers = cache((): Promise<PowerWeek[]> => soon("주별 전력", readPower, []));
/** 부문마다 물은 질문 */
export const asks = cache((): Promise<Asks> => soon("질문", readAsks, {}));
/** 질문마다 AI가 꺼낸 브랜드. 다른 주의 것이면 null */
export const answers = cache(async (): Promise<Answers | null> => {
  const s = await weekly(), a = s && (await soon("질문별 답", readAnswers, null));
  return a && a.week === s.week ? a : null;
});
/** 오늘의 경기 전국 순위(누구인지 가리지 않은 것). 못 읽으면 null */
export const board = cache((day: string): Promise<Board | null> => soon("오늘의 순위", () => boardOf({ device: null, account: null }, day), null));
