import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { factsOf, type Fact } from "@/game/facts";
import { readExtra, readSnapshot, readVotes } from "@/game/server";
import { NO_EXTRA } from "@/game/table";
import type { Snapshot } from "@/game/stats";
import type { Votes } from "@/game/votes";

const WAIT = 5_000;
/** 화면이 읽는 이번 주 자료. DB 가 늦거나 멈추면 기다리지 않고 null 을 준다(화면은 안내를 보여 준다). */
export const weekly = cache(async (): Promise<Snapshot | null> => {
  await connection();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`${WAIT / 1000}초 안에 응답 없음`)), WAIT); });
  try {
    return await Promise.race([readSnapshot(), late]);
  } catch (e) {
    console.error(`[game] 선수 자료를 읽지 못함: ${(e as Error).message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
});

/** 이번 주 발견. 따로 셈해 둔 자료를 못 읽으면 스냅샷만으로 찾는다. */
export const finds = cache(async (): Promise<Fact[]> => {
  const s = await weekly();
  return s ? factsOf(s, await readExtra().catch(() => NO_EXTRA)) : [];
});
/** 이번 주 AI별 언급 수. 아직 없거나 다른 주의 것이면 null */
export const votes = cache(async (): Promise<Votes | null> => {
  const s = await weekly(), v = s && (await readVotes().catch(() => null));
  return v && v.week === s.week ? v : null;
});
