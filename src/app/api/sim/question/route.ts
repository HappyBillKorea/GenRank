import { NextResponse, type NextRequest } from "next/server";
import { activeQuestions, categoryParts, questionResult, readOpts } from "@/lib/bundle";
import { findEntry, getCatalog } from "@/lib/catalog";
import { mayFetchForVisitor } from "@/lib/visitor";

// 시뮬레이터에서 목적 질문을 바꿨을 때, 그 질문의 결과(cells_4w)를 돌려준다.
// GenRank 호출은 서버에서만 한다. 이번 주 저장본이 있으면 그대로 쓰고, 없을 때만 방문자 한도 안에서 한 번 부른다.
export async function GET(req: NextRequest) {
  const cat = req.nextUrl.searchParams.get("cat") ?? "";
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const entry = findEntry((await getCatalog()).entries, cat);
  if (!entry) return NextResponse.json({ ok: false, error: "제품군을 찾지 못했어요." }, { status: 404 });
  const o = await readOpts(false);
  const { qs } = await categoryParts(entry.key, o);
  const list = activeQuestions(qs);
  if (!list?.some((x) => x.slug === q)) return NextResponse.json({ ok: false, error: "이 제품군 질문이 아니에요." }, { status: 400 });

  let { r, result } = await questionResult(q, o);
  if (!result || (r.kind === "ok" && r.stale)) {
    if (await mayFetchForVisitor()) ({ r, result } = await questionResult(q, { ...o, allowFetch: true }));
  }
  if (!result)
    return NextResponse.json({
      ok: false,
      error: r.kind === "missing" ? `이 질문 결과를 받지 못했어요(${r.error}). 잠시 뒤 다시 골라 보세요.` : "아직 측정 데이터가 없어요. GenRank에 이 질문 결과가 없어요.",
    });
  return NextResponse.json({ ok: true, result, stale: r.kind === "ok" && r.stale });
}
