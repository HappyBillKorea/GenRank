import { NextRequest, NextResponse } from "next/server";
import { searchCategoryOptions } from "@/lib/categories";

// 업종 검색. DB에 동기화된 카테고리 목록만 조회한다 (GenRank 호출 없음).
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 50);
  return NextResponse.json({ options: await searchCategoryOptions(q) });
}
