import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bot, Heart } from "lucide-react";
import { categoryDuels, hiddenGems, topDangol } from "@/lib/dangol";
import { FIND_HREF, OWNER_HREF } from "@/lib/dangol-core";
import { feedItems } from "@/lib/dangol-feed";
import { DangolNav } from "@/components/dangol/DangolNav";
import { PeopleBoard } from "@/components/dangol/PeopleBoard";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";
import { StickyCta } from "@/components/StickyCta";

// 저장된 단골집 자료만 읽는다(GenRank 호출 0건). 예시나 가짜 항목은 넣지 않는다. 비어 있으면 비어 있다고 보여 준다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "다른 사람들 단골집 · 단골집 지도",
  description: "방금 찍힌 단골집, 가장 많이 찍힌 단골집, AI는 모르는 숨은 보석을 모아 보여 드려요.",
  robots: { index: false, follow: true }, // 방문자가 입력한 가게 이름이 보이는 화면
};

/** 메인의 "다른 사람들 단골집"을 더 길게 보는 화면 + 업종별 "AI 1위 vs 단골 1위" */
export default async function DangolPeople() {
  const [feed, top, gems, duels] = await Promise.all([feedItems(12), topDangol(10), hiddenGems(10), categoryDuels(6)]);

  return (
    <>
      <SiteHeader />
      <DangolNav current="people" />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-5">
        <p className="eyebrow">단골집 지도</p>
        <h1 className="mt-0.5 text-[26px] font-extrabold leading-snug tracking-tight text-ink">다른 사람들 단골집은 어디일까?</h1>

        <PeopleBoard feed={feed} top={top} gems={gems} feedTake={12} level={2} ctaHref={FIND_HREF} />

        <section className="mt-9" aria-labelledby="duel-title">
          <h2 id="duel-title" className="text-xl font-extrabold text-ink">
            AI 1위 vs 단골 1위
          </h2>
          <p className="mt-0.5 text-[15px] text-sub">AI가 가장 먼저 추천하는 가게와, 사람들이 가장 많이 찍은 단골집을 업종별로 나란히 놓았어요.</p>
          {duels.length === 0 ? (
            <p className="mt-3 rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-4 text-center text-[15px] text-sub">순위 자료를 준비하고 있어요.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {duels.map((d) => (
                <li key={d.categoryKey} className="card !p-4" data-duel={d.categoryKey} data-duel-dangol={d.dangol ? "1" : "0"}>
                  <h3 className="text-[15px] font-extrabold text-brand">{d.categoryName}</h3>
                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    <div className="rounded-2xl bg-brand-soft p-3">
                      <p className="flex items-center gap-1.5 text-[13px] font-bold text-brand-dark">
                        <Bot size={15} aria-hidden />
                        AI 1위
                      </p>
                      <p className="mt-1 break-keep text-[17px] font-extrabold leading-snug text-ink">{d.ai.name}</p>
                      <p className="mt-0.5 text-[12px] text-sub">전국 1위</p>
                    </div>
                    {d.dangol ? (
                      <Link href={`/dangol/shop/${d.dangol.id}`} className="rounded-2xl bg-white p-3 ring-2 ring-brand/25">
                        <p className="flex items-center gap-1.5 text-[13px] font-bold text-brand-dark">
                          <Heart size={15} aria-hidden />
                          단골 1위
                        </p>
                        <p className="mt-1 break-keep text-[17px] font-extrabold leading-snug text-ink">{d.dangol.name}</p>
                        <p className="mt-0.5 text-[12px] text-sub">
                          {d.dangol.lookups}번 찍힘 · {d.dangol.regionName}
                        </p>
                      </Link>
                    ) : (
                      <div className="rounded-2xl border-2 border-dashed border-mute bg-white/60 p-3">
                        <p className="flex items-center gap-1.5 text-[13px] font-bold text-sub">
                          <Heart size={15} aria-hidden />
                          단골 1위
                        </p>
                        <p className="mt-1 text-[15px] font-bold leading-snug text-sub">사람들 단골 1위는 아직 정해지지 않았어요</p>
                      </div>
                    )}
                  </div>
                  {d.dangol && <p className="mt-2 text-[14px] font-bold text-ink">{d.same ? "AI도 단골도 같은 집을 골랐어요." : "AI와 단골의 선택이 달라요."}</p>}
                  <SourceNote weekStart={d.weekStart} national className="mt-2" />
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mt-8 rounded-[20px] bg-brand-soft p-4 text-[16px] font-bold leading-snug">
          <Link href={OWNER_HREF} className="link" data-owner-link>
            이 가게 사장님이신가요? AI가 모르는 단골집, 알리는 방법이 있어요
          </Link>
        </p>
      </main>
      <SiteFooter withCta />
      <StickyCta>
        <Link href={FIND_HREF} className="btn btn-primary w-full">
          내 단골집 찍어보기
          <ArrowRight size={20} aria-hidden />
        </Link>
      </StickyCta>
    </>
  );
}
