import type { NextRequest } from "next/server";
import { current, json } from "@/lib/account/http";
import { ranking } from "@/lib/account/sync";

/** 전체 감독 순위. 로그인하지 않아도 볼 수 있다. ?league= 이 있으면 그 리그의 순위 */
export async function GET(req: NextRequest) {
  try {
    const me = await current();
    return json(await ranking(me?.id ?? null, req.nextUrl.searchParams.get("league")));
  } catch (e) {
    console.error(`[ranking] 순위를 읽지 못함: ${(e as Error).name}`);
    return json({ error: "server" }, 503);
  }
}
