import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileSearch, Heart, LayoutTemplate, Send } from "lucide-react";
import { REGIONS } from "@/config/categories";
import { SITE } from "@/config/site";
import { prisma } from "@/lib/db";
import { getCategoryOption, getCategoryView, searchCategoryOptions } from "@/lib/categories";
import { issueFormToken } from "@/lib/ratelimit";
import { DiagnosisForm } from "@/components/DiagnosisForm";
import { Podium } from "@/components/Podium";
import { PricingBlock } from "@/components/PricingBlock";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";

// 사장님용 가게 확인의 첫 화면. (메인은 단골집 지도이고, 이 화면은 메인 아래쪽 카드와 단골집 결과 화면의 링크로 들어온다)
// 화면은 항상 DB(캐시)에 저장된 데이터로 그린다. 방문이 GenRank 호출로 이어지지 않는다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} — AI가 추천하는 가게에 우리 가게가 있을까?` },
  description: "AI에게 추천을 물으면, 사장님 가게 대신 다른 가게 이름이 나옵니다. AI가 추천하는 가게들 사이에 우리 가게가 있는지 무료로 확인해 보세요.",
};

const STEPS = [
  { icon: FileSearch, title: "무료로 확인", body: "가게 이름과 업종만 넣으면, AI가 추천하는 가게들을 바로 보여드려요." },
  { icon: LayoutTemplate, title: "시안 받아보기", body: "블로그 링크나 간단한 정보만 주시면 홈페이지 시안을 만들어 드려요." },
  { icon: Send, title: "마음에 들면 신청", body: "시안을 보고 결정하세요. 신청하시면 확인 후 연락드립니다." },
];

export default async function OwnerHome({ searchParams }: { searchParams: Promise<{ name?: string; cat?: string }> }) {
  const sp = await searchParams;
  const [presets, regionRows, exampleCache, initialCategory] = await Promise.all([
    searchCategoryOptions(""),
    prisma.region.findMany({ where: { level: { in: ["sido", "sigungu"] } }, orderBy: { nameKo: "asc" } }),
    prisma.categoryCache.findFirst({ orderBy: { fetchedAt: "asc" } }),
    // 단골집 화면의 "이 가게 사장님이신가요?"로 들어오면 가게 이름과 업종을 미리 채워 둔다
    typeof sp.cat === "string" && sp.cat ? getCategoryOption(sp.cat.slice(0, 200)) : null,
  ]);
  const initialName = typeof sp.name === "string" ? sp.name.trim().slice(0, 60) : "";
  // 순위표 예시: 프리페치된 대표 업종 중 첫 번째(없으면 가장 먼저 수집된 캐시)
  const exampleKey = presets.find((p) => p.weekStart)?.key ?? exampleCache?.categoryKey;
  const example = exampleKey ? await getCategoryView(exampleKey) : null;
  const hasExample = !!example && example.rankings.length > 0;
  const regions = regionRows.map((r) => ({ id: r.id, name: r.nameKo, level: r.level, parentId: r.parentId }));

  return (
    <>
      <SiteHeader owner />
      <main>
        <section className="mx-auto grid grid-cols-1 max-w-5xl gap-5 px-5 pb-10 pt-3 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pt-14">
          <div className="lg:pt-4">
            <h1 className="text-[26px] font-extrabold leading-[1.32] tracking-tight text-ink sm:text-4xl sm:leading-[1.3] lg:text-[44px]">
              AI에게 추천을 물으면, 사장님 가게 대신 <span className="text-point">다른 가게 이름</span>이 나옵니다.
            </h1>
            <p className="mt-2.5 text-[15px] leading-relaxed text-sub sm:text-lg">ChatGPT가 추천하는 가게들 사이에 사장님 가게가 있는지, 무료로 확인해 보세요.</p>
          </div>
          <div id="check" className="scroll-mt-4">
            {/* 입력 폼은 수집된 자료가 없어도 항상 보여준다. 자료가 없으면 순위표 자리만 "준비 중"으로 표시한다. */}
            <DiagnosisForm presets={presets} regions={regions} fallbackRegions={REGIONS} token={issueFormToken()} initialName={initialName} initialCategory={initialCategory} />
          </div>
        </section>

        {/* 일반 방문자용 입구: 단골집 지도 */}
        <section className="mx-auto max-w-5xl px-5">
          <Link href="/" className="flex min-h-16 items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-card" data-dangol-entry>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Heart size={22} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-extrabold text-ink">손님이신가요? AI는 내 단골집을 알까?</span>
              <span className="block text-[13px] text-sub">단골집 이름을 찍어 보고, 동네 단골집 지도도 구경해 보세요</span>
            </span>
            <ArrowRight size={18} className="shrink-0 text-brand" aria-hidden />
          </Link>
        </section>

        <section className="mx-auto max-w-5xl px-5 py-12">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-center lg:gap-12">
            <div>
              <p className="eyebrow">예를 들면</p>
              <h2 className="mt-1 text-2xl font-extrabold leading-snug text-ink sm:text-3xl">
                “{hasExample ? example!.name : "우리 동네 가게"} 추천해 줘”
                <br />
                AI는 {hasExample ? "이 가게들을" : "몇 곳의 이름만"} 말해요.
              </h2>
              <p className="mt-3 text-base text-sub">
                손님은 이제 검색창 대신 AI에게 물어봅니다. AI는 몇 곳의 이름만 골라 답하고, 거기에 없는 가게는 선택지에도 오르지 못합니다.
              </p>
            </div>
            <div>
              {hasExample ? (
                <>
                  <Podium rows={example!.rankings.slice(0, 5).map((r) => ({ rank: r.rank, name: r.name }))} mine={{ name: "사장님 가게", state: "unknown" }} />
                  <SourceNote weekStart={example!.weekStart} national className="mt-3" />
                </>
              ) : (
                <Podium rows={[]} emptyHint="위에서 가게 이름과 업종을 넣으면 바로 확인해 드려요." />
              )}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-5 py-12">
          <h2 className="text-2xl font-extrabold text-ink sm:text-3xl">이렇게 진행돼요</h2>
          <ol className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="card flex gap-4 sm:block">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                  <s.icon size={24} aria-hidden />
                </span>
                <div className="sm:mt-4">
                  <h3 className="text-lg font-extrabold text-ink">
                    <span className="mr-1.5 text-point-dark">{i + 1}</span>
                    {s.title}
                  </h3>
                  <p className="mt-0.5 text-[15px] text-sub">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-5xl px-5 py-12">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-center lg:gap-12">
            <div>
              <h2 className="text-2xl font-extrabold text-ink sm:text-3xl">가격은 딱 하나예요</h2>
              <p className="mt-3 text-base text-sub">확인은 무료이고, 홈페이지는 시안을 먼저 보신 뒤에 결정하시면 됩니다.</p>
            </div>
            <PricingBlock />
          </div>
        </section>
      </main>
      <SiteFooter withCta owner />
    </>
  );
}
