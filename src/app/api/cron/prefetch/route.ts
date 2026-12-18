import { after, NextRequest, NextResponse } from "next/server";
import { runPrefetchBatch } from "@/lib/categories";
import { safeEqual } from "@/lib/ratelimit";

export const maxDuration = 300;

// 수집 배치를 HTTP 로 실행한다 (외부 스케줄러용, 선택).
// 서버가 6시간마다 같은 배치를 스스로 확인하므로(src/lib/scheduler.ts) 꼭 필요하지는 않다.
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  after(async () => {
    const log = await runPrefetchBatch({ trigger: "cron-endpoint" }).catch((e) => [`실패: ${(e as Error).message}`]);
    console.log("[prefetch]", log.join(" | "));
  });
  return NextResponse.json({ started: true }, { status: 202 });
}
