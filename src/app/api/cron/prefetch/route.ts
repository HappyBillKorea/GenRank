import { after, NextRequest, NextResponse } from "next/server";
import { runPrefetchBatch } from "@/lib/categories";
import { safeEqual } from "@/lib/ratelimit";

export const maxDuration = 300;

// 카테고리 프리페치 배치를 HTTP 로 실행한다 (외부 스케줄러용).
// Railway 에서는 크론 서비스로 `npm run prefetch` 를 직접 실행하는 방식을 권장한다.
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  after(async () => {
    const log = await runPrefetchBatch().catch((e) => [`실패: ${(e as Error).message}`]);
    console.log("[prefetch]", log.join(" | "));
  });
  return NextResponse.json({ started: true }, { status: 202 });
}
