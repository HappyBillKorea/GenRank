import type { NextRequest } from "next/server";
import { json } from "@/lib/account/http";
import { placeOf } from "@/lib/daily";

/** 이 감독 평점이 최근 4주 경기 가운데 몇 번째인지. 결과 카드의 "상위 N%"에 쓴다. */
export async function GET(req: NextRequest) {
  const rating = Number(req.nextUrl.searchParams.get("rating"));
  if (!(rating >= 1 && rating <= 10)) return json({ error: "rating" }, 400);
  try {
    return json(await placeOf(rating));
  } catch (e) {
    console.error(`[standing] ${(e as Error).name}`);
    return json({ error: "server" }, 503);
  }
}
