import "server-only";
import { purgeAccounts } from "@/lib/account/auth";
import { purgeChallenges } from "@/lib/challenge";
import { purgeEntries } from "@/lib/daily";
import { refreshGame } from "@/game/server";
import { latestRun } from "@/lib/genrank/cache";
import { getBudget } from "@/lib/genrank/budget";

// 서버가 떠 있는 동안 3시간마다 GenRank 측정 상태(/runs)를 확인하고, 새 주 측정이 끝났을 때만 선수단 자료를 다시 받는다.
// 이미 이번 주 저장본이 있으면 GenRank 를 부르지 않는다(cachedGet 이 저장 시각으로 판단).
const CHECK_EVERY_MS = 3 * 60 * 60 * 1000;
const FIRST_RUN_AFTER_MS = 3_000;
const g = globalThis as { __grScheduler?: boolean; __grRunning?: boolean };

export async function runRefresh(trigger: string): Promise<string[]> {
  if (!process.env.GENRANK_API_KEY) return ["GENRANK_API_KEY 가 없어 갱신을 건너뜁니다."];
  if (g.__grRunning) return ["이미 갱신 중이에요."];
  g.__grRunning = true;
  const log: string[] = [];
  try {
    const run = await latestRun({ allowFetch: true, bucket: "batch" });
    log.push(`최신 측정 주 ${run?.week ?? "?"} (완료 ${run?.completedAt ?? "?"})`);
    log.push(await refreshGame(run));
    const b = await getBudget();
    log.push(`오늘 GenRank 호출 ${b.usedToday}/${b.dayLimit} · 이번 달 ${b.usedMonth}/${b.monthLimit}`);
  } finally {
    g.__grRunning = false;
  }
  console.log(`[refresh:${trigger}] ${log.join(" | ")}`);
  return log;
}

export function startScheduler() {
  if (g.__grScheduler) return;
  g.__grScheduler = true;
  const tick = (trigger: string) => runRefresh(trigger).catch((e) => console.error(`[refresh:${trigger}] 실패: ${(e as Error).message}`));
  const clean = () => purgeEntries().then(() => purgeChallenges()).then(() => purgeAccounts()).then((n) => { if (n) console.log(`[account] 보관 기간이 지난 계정 ${n}개를 지움`); }).catch((e) => console.error(`[account] 정리 실패: ${(e as Error).name}`));
  setTimeout(() => void clean(), FIRST_RUN_AFTER_MS).unref();
  setInterval(() => void clean(), CHECK_EVERY_MS).unref();
  setTimeout(() => tick("startup"), FIRST_RUN_AFTER_MS).unref();
  setInterval(() => tick("schedule"), CHECK_EVERY_MS).unref();
}
