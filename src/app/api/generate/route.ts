import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin } from "@/lib/auth";
import { faqCandidates, getCategoryView } from "@/lib/categories";
import { ExtractError } from "@/lib/extract";
import { generateFromUrl } from "@/lib/generate";
import { checkBot, consumeIpLimit } from "@/lib/ratelimit";

const Body = z.object({
  url: z.string().trim().min(4).max(500),
  name: z.string().trim().min(1).max(60),
  categoryKey: z.string().max(200).nullish(),
  token: z.string().optional(),
  hp: z.string().optional(),
});

const FALLBACK = "아래 '직접 입력'으로 내용을 적어 주시면 그대로 시안을 만들어 드립니다.";

// 링크 → 본문 추출 → Claude 문구 생성. 실패해도 직접 입력으로 이어갈 수 있게 메시지만 돌려준다.
export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: `링크와 가게 이름을 확인해 주세요. ${FALLBACK}` }, { status: 400 });
  const { url, name, categoryKey, token, hp } = parsed.data;

  if (!(await isAdmin())) {
    if (!checkBot(token, hp)) return NextResponse.json({ ok: false, message: "요청을 확인하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요." }, { status: 400 });
    if (!(await consumeIpLimit("generate")))
      return NextResponse.json({ ok: false, message: `오늘 자동 문구 생성 횟수를 모두 사용하셨습니다. ${FALLBACK}` }, { status: 429 });
  }

  const view = categoryKey ? await getCategoryView(categoryKey) : null;
  const questions = categoryKey ? await faqCandidates(categoryKey, 20) : [];

  try {
    const result = await generateFromUrl(url, { businessName: name, categoryName: view?.name, questions });
    return NextResponse.json({ ok: true, url: result.url, content: result.content, cached: result.cached });
  } catch (e) {
    const reason = e instanceof ExtractError ? e.message : "문구를 자동으로 만들지 못했습니다.";
    if (!(e instanceof ExtractError)) console.error("[generate]", (e as Error).message);
    return NextResponse.json({ ok: false, message: `${reason} ${FALLBACK}` });
  }
}
