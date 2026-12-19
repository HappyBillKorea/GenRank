import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Map, Store, Users } from "lucide-react";
import { searchCategoryOptions } from "@/lib/categories";
import { feedItems } from "@/lib/dangol-feed";
import { DONG_TOTAL, regionChoices } from "@/lib/regions";
import { dongChoices, findDong } from "@/lib/regions-dong";
import { issueFormToken } from "@/lib/ratelimit";
import { DangolForm } from "@/components/dangol/DangolForm";
import { DangolNav } from "@/components/dangol/DangolNav";
import { LiveFeed } from "@/components/dangol/LiveFeed";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

// 화면은 항상 DB에 저장된 자료로 그린다. 방문만으로는 GenRank 를 부르지 않는다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "단골집 지도 · AI는 내 단골집을 알까?",
  description: "내 단골집 이름을 넣으면 AI가 아는 집인지 바로 알려 드려요. 찍힌 단골집은 동네 지도에 쌓여요.",
};

export default async function DangolHome({ searchParams }: { searchParams: Promise<{ dong?: string }> }) {
  const sp = await searchParams;
  const [presets, feed, dong] = await Promise.all([searchCategoryOptions(""), feedItems(5), findDong(sp.dong)]);
  // 지도에서 "이 동에 단골집 찍기"로 들어오면 지역을 미리 골라 둔다
  const initial = dong ? { sido: dong.sido.code, sgg: dong.sigungu.code, dong: dong.code, dongs: await dongChoices(dong.sigungu.code) } : null;
  // 순위 자료가 있는 업종만 고르기 쉽게 앞에 보여 준다(없는 업종도 검색해서 고를 수 있다)
  const withData = presets.filter((p) => p.weekStart);

  return (
    <>
      <SiteHeader />
      <DangolNav current="find" />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-5">
        <p className="eyebrow">단골집 지도</p>
        <h1 className="mt-0.5 text-[28px] font-extrabold leading-[1.3] tracking-tight text-ink">
          AI는 <span className="text-point">내 단골집</span>을 알까요?
        </h1>
        <p className="mt-2 text-[16px] leading-relaxed text-sub">
          단골집 이름을 넣으면 AI가 아는 집인지 바로 알려 드려요. {dong ? `지금 ${dong.label}에 찍으려는 중이에요.` : "찍힌 단골집은 동네 지도에 쌓여요."}
        </p>

        <section id="find" className="mt-4 scroll-mt-4">
          <DangolForm presets={withData.length > 0 ? withData : presets} regions={regionChoices()} token={issueFormToken()} initial={initial} />
        </section>

        <section className="mt-9" aria-labelledby="feed-title">
          <div className="flex items-end justify-between gap-3">
            <h2 id="feed-title" className="text-xl font-extrabold text-ink">
              방금 찍힌 단골집
            </h2>
            <p className="text-[13px] font-bold text-brand-dark" data-dangol-stats>
              {feed.shops > 0 ? `지금까지 ${feed.shops.toLocaleString("ko-KR")}곳 · ${feed.dongs.toLocaleString("ko-KR")}개 동` : `전국 ${DONG_TOTAL.toLocaleString("ko-KR")}개 동이 아직 비어 있어요`}
            </p>
          </div>
          <div className="mt-3">
            <LiveFeed initial={feed} take={5} ctaHref="#find" />
          </div>
        </section>

        <section className="mt-6 grid grid-cols-1 gap-2.5">
          <Link href="/dangol/people" className="flex min-h-16 items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-card">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Users size={22} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-extrabold text-ink">다른 사람들 단골집은 어디일까?</span>
              <span className="block text-[13px] text-sub">단골 랭킹 · 숨은 보석 · AI 1위와 단골 1위</span>
            </span>
            <ArrowRight size={18} className="shrink-0 text-brand" aria-hidden />
          </Link>
          <Link href="/dangol/map" className="flex min-h-16 items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-card">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Map size={22} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-extrabold text-ink">단골집 지도 보기</span>
              <span className="block text-[13px] text-sub">
                {feed.dongs > 0 ? `전국 ${DONG_TOTAL.toLocaleString("ko-KR")}개 동 가운데 ${feed.dongs.toLocaleString("ko-KR")}곳에 찍혔어요` : "아직 아무도 안 찍은 동네가 가득해요"}
              </span>
            </span>
            <ArrowRight size={18} className="shrink-0 text-brand" aria-hidden />
          </Link>
          <Link href="/#check" className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-canvas px-4 py-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-brand">
              <Store size={22} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-extrabold text-ink">가게 사장님이신가요?</span>
              <span className="block text-[13px] text-sub">우리 가게가 AI 추천에 나오는지 무료로 확인해 보세요</span>
            </span>
            <ArrowRight size={18} className="shrink-0 text-brand" aria-hidden />
          </Link>
        </section>
      </main>
      <SiteFooter withCta />
    </>
  );
}
