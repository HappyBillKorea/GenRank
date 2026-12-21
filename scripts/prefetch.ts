// 수집 배치를 직접 실행한다: `npm run prefetch` (--force 를 붙이면 전부 새로 수집)
// 운영에서는 서버가 6시간마다 같은 배치를 확인하므로(src/lib/scheduler.ts) 따로 돌릴 필요가 없다.
// 외부 크론으로 돌리고 싶을 때만 쓴다. 캐시가 없거나 6일 넘은 카테고리만 수집한다.
import { runPrefetchBatch } from "../src/lib/categories";
import { prisma } from "../src/lib/db";

runPrefetchBatch({ force: process.argv.includes("--force"), trigger: "prefetch-script" })
  .then((log) => console.log(log.join("\n")))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
