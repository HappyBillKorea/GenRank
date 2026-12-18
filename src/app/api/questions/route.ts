import { NextRequest, NextResponse } from "next/server";
import { faqCandidates } from "@/lib/categories";

// 업종의 FAQ 후보 질문. 카테고리 캐시(DB)에서만 읽는다 (GenRank 호출 없음).
export async function GET(req: NextRequest) {
  const key = (req.nextUrl.searchParams.get("key") ?? "").slice(0, 200);
  return NextResponse.json({ questions: key ? await faqCandidates(key) : [] });
}
