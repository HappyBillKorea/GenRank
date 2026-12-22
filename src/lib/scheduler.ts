import "server-only";
import { refreshBundle } from "@/lib/bundle";
import { featuredEntries, getCatalog } from "@/lib/catalog";
import { latestRun } from "@/lib/genrank/cache";
import { getBudget, waitForMinuteWindow } from "@/lib/genrank/budget";

// 서버가 떠 있는 동안 3시간마다 GenRank 측정 상태(/runs)를 확인한다.
// 새 주 측정이 끝났으면 제품군 목록과 먼저 보여 줄 제품군들의 자료를 다시 읽어 저장해 둔다.
// 이미 이번 주 저장본이 있으면 GenRank 를 부르지 않는다(cachedGet 이 저장 시각으로 판단).
const CHECK_EVERY_MS = 3 * 60 * 60 * 1000;
const FIRST_RUN_AFTER_MS = 15_000;
const g = globalThis as { __grScheduler?: boolean; __grRunning?: boolean };

export async function runRefresh(trigger: string): Promise<string[]> {
  const log: string[] = [];
  if (!process.env.GENRANK_API_KEY) return ["GENRANK_API_KEY 가 없어 갱신을 건너뜁니다."];
  if (g.__grRunning) return ["이미 갱신 중이에요."];
  g.__grRunning = true;
  try {
    const run = await latestRun({ allowFetch: true, bucket: "batch" });
    log.push(`최신 측정 주 ${run?.week ?? "?"} (완료 ${run?.completedAt ?? "?"})`);
    const catalog = await getCatalog(true, "batch", run);
    log.push(`제품군 ${catalog.entries.length}개${catalog.stale ? " (지난 주 저장본)" : ""}${catalog.error ? ` · ${catalog.error}` : ""}`);
    const featured = featuredEntries(catalog.entries);
    log.push(`먼저 보여 줄 제품군: ${featured.map((e) => `${e.name}(${e.key})`).join(", ") || "없음"}`);
    for (const e of featured) {
      if (!(await waitForMinuteWindow(8))) {
        log.push(`${e.name}: 분당 한도 대기 시간 초과로 다음 확인 때로 미룸`);
        break;
      }
      const r = await refreshBundle(e, "batch");
      log.push(
        r.kind === "ok"
          ? `${e.name}: 후보 ${r.bundle.candidates.length} · 질문 ${r.bundle.questions.length} · AI ${r.bundle.surfaces.length}곳 · ${r.bundle.weekStart} 주${r.bundle.problems.length ? ` · 빠짐 ${r.bundle.problems.length}` : ""}`
          : `${e.name}: ${r.reason}`,
      );
    }
    const b = await getBudget();
    log.push(`오늘 GenRank 호출 ${b.usedToday}/${b.dayLimit} (갱신 ${b.usedBatch} · 방문자 ${b.usedVisit}) · 이번 달 ${b.usedMonth}/${b.monthLimit}`);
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
  setTimeout(() => tick("startup"), FIRST_RUN_AFTER_MS).unref();
  setInterval(() => tick("schedule"), CHECK_EVERY_MS).unref();
}
