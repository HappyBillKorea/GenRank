import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { categoryDuels, gemsByCategory, topByCategory, topDangol } from "@/lib/dangol";
import { FIND_HREF } from "@/lib/dangol-core";
import { feedItems } from "@/lib/dangol-feed";
import { DangolNav } from "@/components/dangol/DangolNav";
import { DuelCards, FeedBlock, GemBlock, RankingBlock } from "@/components/dangol/PeopleBoard";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { StickyCta } from "@/components/StickyCta";

// 저장된 단골집 자료만 읽는다(GenRank 호출 0건). 예시나 가짜 항목은 넣지 않는다. 비어 있으면 비어 있다고 보여 준다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "다른 사람들 단골집",
  description: "방금 찍힌 단골집, 가장 많이 찍힌 단골집, AI가 아직 모르는 숨은 보석을 음식 종류별로 모아 보여 드려요.",
  robots: { index: false, follow: true }, // 방문자가 입력한 가게 이름이 보이는 화면
};

/** 메인의 피드·랭킹·숨은 보석을 더 길게 보는 화면 + 음식 종류별 "AI 1위 vs 단골 1위" */
export default async function DangolPeople() {
  const [feed, top, topCat, gems, duels] = await Promise.all([feedItems(12), topDangol(10), topByCategory(10), gemsByCategory(10), categoryDuels(6)]);

  return (
    <>
      <SiteHeader />
      <DangolNav current="people" />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-5">
        <p className="eyebrow">단골집 지도</p>
        <h1 className="mt-0.5 text-[26px] font-extrabold leading-snug tracking-tight text-ink">다른 사람들 단골집은 어디일까?</h1>

        <div className="mt-6">
          <RankingBlock top={top} byCategory={topCat} shops={feed.shops} level={2} />
        </div>
        <div className="mt-9">
          <DuelCards duels={duels} level={2} />
        </div>
        <div className="mt-9">
          <GemBlock gems={gems} level={2} />
        </div>
        <div className="mt-9">
          <FeedBlock feed={feed} take={12} level={2} ctaHref={FIND_HREF} />
        </div>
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
