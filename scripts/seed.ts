// 초기 수집(시드): `npm run seed`
// 카테고리·지역 목록을 동기화하고, 음식 카테고리 표(src/config/food.ts)에 적힌 GenRank 카테고리의
// 순위 자료를 지금 바로 수집해 category_cache 에 넣는다(카테고리마다 2회 호출).
// - 이미 캐시가 있는 카테고리는 건너뛴다(다시 실행해도 호출이 늘지 않는다).
// - 분당 한도를 넘지 않게 간격을 두고, 하루 한도에서 단골집 조회 몫(GENRANK_SEED_RESERVE)은 남긴다.
// - 429·예산 소진이면 재시도 없이 멈추고, 다음 실행에서 이어서 수집한다.
import { getPrefetchStatus, runPrefetchBatch, summarizeStatus } from "../src/lib/categories";
import { prisma } from "../src/lib/db";

runPrefetchBatch({ bucket: "seed", trigger: "seed-script" })
  .then(async (log) => {
    console.log(log.join("\n"));
    console.log(summarizeStatus(await getPrefetchStatus()));
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
