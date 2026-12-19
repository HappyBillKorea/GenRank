import { NextResponse } from "next/server";
import { feedItems } from "@/lib/dangol-feed";

export const dynamic = "force-dynamic";

/** 실시간 피드: 방금 찍힌 단골집. 저장된 자료만 읽는다(GenRank 호출 0건). 누가 찍었는지는 애초에 저장하지 않는다. */
export async function GET() {
  return NextResponse.json(await feedItems(), { headers: { "Cache-Control": "no-store" } });
}
