import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { activeQuestions, categoryParts, entityDetail, readOpts } from "@/lib/bundle";
import { findEntry, getCatalog } from "@/lib/catalog";
import { MatrixResponse, RankingsResponse } from "@/lib/genrank/schemas";
import { entityQuestions } from "@/lib/sim/normalize";
import { mayFetchForVisitor } from "@/lib/visitor";

// 후회 장면을 보려고 후보를 골랐을 때만 그 후보의 질문별 기록(GET /entities/{id})을 돌려준다.
// 이 제품군 순위·매트릭스에 있는 브랜드만 받는다(임의의 브랜드 조회 막기).
export async function GET(req: NextRequest) {
  const cat = req.nextUrl.searchParams.get("cat") ?? "";
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const entry = findEntry((await getCatalog()).entries, cat);
  if (!entry) return NextResponse.json({ ok: false, error: "제품군을 찾지 못했어요." }, { status: 404 });
  const o = await readOpts(false);
  const { rk, mx, qs } = await categoryParts(entry.key, o);
  const ids = new Set<string>();
  const body = (x: typeof rk | null) => (x?.kind === "ok" ? x.body : null);
  for (const r of RankingsResponse.safeParse(body(rk)).data?.rankings ?? []) ids.add(r.id);
  for (const r of MatrixResponse.safeParse(body(mx)).data?.rows ?? []) ids.add(r.id);
  if (!z.string().min(1).max(80).safeParse(id).success || !ids.has(id)) return NextResponse.json({ ok: false, error: "이 제품군 후보가 아니에요." }, { status: 400 });
  const questions = activeQuestions(qs);
  if (!questions) return NextResponse.json({ ok: false, error: "이 제품군의 질문 목록을 받지 못했어요." });

  let { r, d } = await entityDetail(id, o);
  if (!d && r.kind !== "not_found" || (r.kind === "ok" && r.stale)) {
    if (await mayFetchForVisitor()) ({ r, d } = await entityDetail(id, { ...o, allowFetch: true }));
  }
  if (r.kind === "missing") return NextResponse.json({ ok: false, error: `질문별 기록을 받지 못했어요(${r.error}).` });
  return NextResponse.json({ ok: true, detail: entityQuestions(d, new Set(questions.map((q) => q.slug))) ?? [], slug: d?.entity.slug ?? null });
}
