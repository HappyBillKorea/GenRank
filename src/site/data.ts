import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { factsOf, type Fact } from "@/game/facts";
import type { Answers, Asks } from "@/game/asks";
import type { Board } from "@/game/board";
import type { Pins } from "@/game/daily";
import type { DataState } from "@/game/states";
import type { PowerWeek } from "@/game/power";
import { readAnswers, readAsks, readExtra, readPins, readPower, readSnapshot, readVotes } from "@/game/server";
import { boardOf } from "@/lib/daily";
import { NO_EXTRA } from "@/game/table";
import type { Snapshot } from "@/game/stats";
import type { Votes } from "@/game/votes";

const WAIT = 5_000;
class Late extends Error {}
/** 마지막으로 읽지 못한 까닭. 늦었으면 loading, 그 밖의 오류면 error */
const failed = new Map<string, DataState>();
/** 늦거나 실패하면 기다리지 않고 빈 값을 준다. 화면은 그 자리에 안내를 보여 준다. */
async function soon<T>(what: string, read: () => Promise<T>, empty: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Late(`${WAIT / 1000}초 안에 응답 없음`)), WAIT); });
  try {
    const v = await Promise.race([read(), late]);
    failed.delete(what);
    return v;
  } catch (e) {
    console.error(`[game] ${what}를 읽지 못함: ${(e as Error).message}`);
    failed.set(what, e instanceof Late ? "loading" : "error");
    return empty;
  } finally {
    clearTimeout(timer);
  }
}
/** 한 번 읽은 자료를 다시 쓰는 시간. 같은 자료면 팀과 발견을 다시 계산하지 않아 화면이 빨리 열리고, DB 가 멈춰도 마지막 자료로 계속한다. */
const REUSE = 30_000;
const memory = new Map<string, { v: unknown; at: number }>();
async function kept<T>(what: string, read: () => Promise<T | null>): Promise<T | null> {
  const old = memory.get(what) as { v: T; at: number } | undefined;
  if (old && Date.now() - old.at < REUSE) return old.v;
  const v = await soon(what, read, null);
  // 비어 있는 자료는 기억하지 않는다. 자료가 오면 바로 보이고, 전에 읽은 것이 있으면 그것을 쓴다.
  const full = v && Object.keys(v).length > 0;
  if (full) memory.set(what, { v, at: Date.now() });
  return full ? v : (old?.v ?? null);
}
const found = new WeakMap<Snapshot, Fact[]>();
/** 화면이 읽는 이번 주 자료. DB 가 늦거나 멈추면 기다리지 않고 null 을 준다(화면은 안내를 보여 준다). */
export const weekly = cache(async (): Promise<Snapshot | null> => {
  await connection();
  return kept("선수 자료", readSnapshot);
});

/** 이번 주 자료가 왜 없는지: 늦었거나(loading), 오류가 났거나(error), 아직 비어 있다(empty) */
export const whyEmpty = async (): Promise<DataState> => (await weekly(), failed.get("선수 자료") ?? "empty");
/** 날짜마다 정해 둔 오늘의 경기 */
export const pins = cache(async (): Promise<Pins> => {
  const s = await weekly();
  return (s && (await kept("오늘의 대진", () => readPins(s)))) ?? {};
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
  const s = await weekly(), v = s && (await kept("AI별 언급 수", readVotes));
  return v && v.week === s.week ? v : null;
});
/** 주별 팀 전력. 못 읽으면 빈 목록 */
export const powers = cache((): Promise<PowerWeek[]> => kept("주별 전력", readPower).then((x) => x ?? []));
/** 부문마다 물은 질문 */
export const asks = cache((): Promise<Asks> => kept("질문", readAsks).then((x) => x ?? {}));
/** 질문마다 AI가 꺼낸 브랜드. 다른 주의 것이면 null */
export const answers = cache(async (): Promise<Answers | null> => {
  const s = await weekly(), a = s && (await kept("질문별 답", readAnswers));
  return a && a.week === s.week ? a : null;
});
/** 오늘의 경기 전국 순위(누구인지 가리지 않은 것). 못 읽으면 null */
export const board = cache((day: string): Promise<Board | null> => soon("오늘의 순위", () => boardOf({ device: null, account: null }, day), null));
