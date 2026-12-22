import { NextResponse, type NextRequest } from "next/server";
import { getCheck, recheck } from "@/lib/checks";
import { GRADE_LABEL } from "@/lib/sim/risk";

// 저장한 검증 목록(브라우저에 있는 id)을 지금 저장된 GenRank 자료로 다시 계산해 돌려준다. GenRank 를 새로 부르지 않는다.
export async function GET(req: NextRequest) {
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter((x) => /^[a-z0-9]{6,16}$/.test(x)).slice(0, 30);
  const checks: Record<string, unknown> = {};
  for (const id of ids) {
    const check = await getCheck(id);
    if (!check) continue;
    const r = await recheck(check, () => false);
    const focus = r?.rows.filter((x) => !check.pickedId || x.key === check.pickedId) ?? [];
    checks[id] = {
      title: check.categoryName,
      week: r?.bundle?.weekStart ?? null,
      thenWeek: check.snapshot.week,
      changes: focus.slice(0, 3).map((x) => ({ name: x.name, then: x.then?.score ?? null, now: x.now.score, grade: GRADE_LABEL[x.now.grade] })),
    };
  }
  return NextResponse.json({ checks });
}
