import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { analyzeProduct } from "@/lib/product/analyze";
import { take, visitor } from "@/lib/visitor";

const Body = z.object({ text: z.string().min(1).max(3000), html: z.string().max(200_000).optional(), name: z.string().max(200).optional(), price: z.number().positive().max(1e9).optional() });

// 첫 화면에 붙여 넣은 제품 링크를 읽어 결과 화면 주소를 돌려준다.
export async function POST(req: NextRequest) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, error: "제품 링크를 붙여 넣어 주세요." }, { status: 400 });
  const v = await visitor();
  if (v.bot || !take(`link:${v.key}`, 30, 60 * 60 * 1000)) return NextResponse.json({ ok: false, error: "잠깐 사이에 너무 많이 확인했어요. 조금 뒤 다시 눌러 주세요." }, { status: 429 });
  return NextResponse.json(await analyzeProduct(body.data.text, { html: body.data.html, name: body.data.name, priceWon: body.data.price }));
}
