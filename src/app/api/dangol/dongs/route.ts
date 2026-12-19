import { NextResponse } from "next/server";
import { dongChoices } from "@/lib/regions-dong";

/** 단골집 조회 폼의 "동" 선택 상자용 목록. 정적인 행정구역 자료만 읽는다. */
export async function GET(req: Request) {
  const sgg = new URL(req.url).searchParams.get("sgg") ?? "";
  const dongs = await dongChoices(sgg);
  return NextResponse.json({ dongs }, { headers: { "Cache-Control": "public, max-age=86400" } });
}
