import "server-only";
import { getPrefetchStatus, runPrefetchBatch, summarizeStatus } from "@/lib/categories";

// 서버가 떠 있는 동안 주기적으로 수집 배치를 확인한다.
// 배치는 캐시가 없거나 6일 넘은 업종만 수집하므로, 자주 확인해도 업종마다 주 1회만 호출된다.
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const FIRST_RUN_AFTER_MS = 15_000;

const g = globalThis as { __prefetchScheduler?: boolean };

export async function runScheduled(trigger: string) {
  if (!process.env.GENRANK_API_KEY) {
    console.log(`[prefetch:${trigger}] GENRANK_API_KEY 가 없어 수집을 건너뜁니다.`);
    return;
  }
  const log = await runPrefetchBatch({ trigger });
  console.log(`[prefetch:${trigger}] ${log.join(" | ")}`);
  console.log(`[prefetch:${trigger}] ${summarizeStatus(await getPrefetchStatus())}`);
}

/** 서버 시작 직후 1회(캐시가 비어 있으면 초기 수집), 이후 6시간마다 확인한다. */
export function startScheduler() {
  if (g.__prefetchScheduler) return;
  g.__prefetchScheduler = true;
  const tick = (trigger: string) => {
    runScheduled(trigger).catch((e) => console.error(`[prefetch:${trigger}] 실패: ${(e as Error).message}`));
  };
  setTimeout(() => tick("startup"), FIRST_RUN_AFTER_MS).unref();
  setInterval(() => tick("schedule"), CHECK_EVERY_MS).unref();
}
