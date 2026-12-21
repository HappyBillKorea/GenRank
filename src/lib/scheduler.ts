import "server-only";
import { getPrefetchStatus, runPrefetchBatch, summarizeStatus } from "@/lib/categories";
import { dangolStats, legacyShopsByCategory } from "@/lib/dangol";

// 서버가 떠 있는 동안 주기적으로 수집 배치를 확인한다.
// 배치는 캐시가 없거나 6일 넘은 카테고리만 수집하므로, 자주 확인해도 카테고리마다 주 1회만 호출된다.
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

/**
 * 단골집이 몇 곳 공개돼 있고, 음식 카테고리가 아니라서 공개 화면에서 뺀 예전 자료가 몇 곳인지 서버 기록에 남긴다.
 * 자료는 지우지 않는다(관리자 화면 "음식점이 아닌 기존 가게"에서 볼 수 있다). GenRank 는 호출하지 않는다.
 */
async function logDangolCounts() {
  const [open, legacy] = await Promise.all([dangolStats(), legacyShopsByCategory()]);
  const total = legacy.reduce((n, c) => n + c.count, 0);
  // 어느 예전 카테고리의 자료인지도 함께 남긴다(카테고리 key 와 수만. 가게 이름은 남기지 않는다)
  const by = legacy.length > 0 ? ` · 예전 카테고리별: ${legacy.map((c) => `${c.categoryKey} ${c.count}곳`).join(", ")}` : "";
  console.log(`[dangol:startup] 공개 중인 음식점 단골집 ${open.shops}곳 · 음식 카테고리가 아니라서 공개 화면에서 뺀 기존 단골집 ${total}곳 (삭제하지 않음)${by}`);
}

/** 서버 시작 직후 1회(캐시가 비어 있으면 초기 수집), 이후 6시간마다 확인한다. */
export function startScheduler() {
  if (g.__prefetchScheduler) return;
  g.__prefetchScheduler = true;
  const tick = (trigger: string) => {
    runScheduled(trigger).catch((e) => console.error(`[prefetch:${trigger}] 실패: ${(e as Error).message}`));
  };
  logDangolCounts().catch((e) => console.error(`[dangol:startup] 실패: ${(e as Error).message}`));
  setTimeout(() => tick("startup"), FIRST_RUN_AFTER_MS).unref();
  setInterval(() => tick("schedule"), CHECK_EVERY_MS).unref();
}
