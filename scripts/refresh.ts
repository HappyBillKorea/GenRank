// 주간 갱신을 한 번 돌린다(서버의 3시간마다 확인과 같은 일). 사용: npm run refresh
import { runRefresh } from "@/lib/scheduler";

runRefresh("manual")
  .then((log) => {
    for (const l of log) console.log(l);
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
