// 카테고리 프리페치 배치. Railway Cron 으로 매일 1회 실행한다: `npm run prefetch`
// (하루 배치 예산 안에서 오래된 카테고리부터 갱신 → 카테고리별 주 1회 새로고침)
import { runPrefetchBatch } from "../src/lib/categories";
import { prisma } from "../src/lib/db";

runPrefetchBatch({ force: process.argv.includes("--force"), pauseMs: process.env.PREFETCH_PAUSE_MS ? Number(process.env.PREFETCH_PAUSE_MS) : undefined })
  .then((log) => console.log(log.join("\n")))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
