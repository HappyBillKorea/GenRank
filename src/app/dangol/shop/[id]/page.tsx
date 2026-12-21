import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getDangol } from "@/lib/dangol";
import { dangolStory, dangolTitle, FIND_HREF, REVIEW_NOTE, statusLabel, townHref } from "@/lib/dangol-core";
import { sigunguDongTiles } from "@/lib/dangol-map";
import { findSigungu, MAP_ATTRIBUTION, sigunguLabel } from "@/lib/regions";
import { AiBadge } from "@/components/dangol/AiBadge";
import { DangolNav } from "@/components/dangol/DangolNav";
import { ResultHero } from "@/components/dangol/ResultHero";
import { DongTileMap } from "@/components/dangol/TileMap";
import { ShareCard } from "@/components/ShareCard";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";
import { StickyCta } from "@/components/StickyCta";

// 저장된 단골집 자료만 읽는다. 이 화면을 여는 것만으로는 GenRank 를 부르지 않고, 조회 횟수도 오르지 않는다.
export const dynamic = "force-dynamic";

/** 링크 미리보기(카카오톡 등)는 이미지 주소가 전체 주소여야 한다. 요청이 들어온 주소를 그대로 쓴다. */
async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return null;
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const v = await getDangol(id);
  // 방문자가 입력한 가게 이름이 그대로 보이는 화면이라 검색에는 올리지 않는다
  if (!v) return { title: "단골집 결과", robots: { index: false, follow: false } };
  const base = await origin();
  const title = `‘${v.name}’ · ${dangolTitle(v)}`;
  const description = "AI는 내 단골집을 알까? 단골집 이름을 넣으면 바로 알려 드려요.";
  const image = base ? [{ url: `${base}/dangol/shop/${id}/card?wide=1`, width: 1200, height: 630, alt: title }] : undefined;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", locale: "ko_KR", images: image },
    twitter: { card: "summary_large_image", title, description, images: image?.map((i) => i.url) },
  };
}

export default async function DangolShopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getDangol(id);
  if (!v) notFound();
  const story = dangolStory(v);
  const title = dangolTitle(v);
  const sgg = findSigungu(v.sggCode);
  const map = sgg ? await sigunguDongTiles(sgg) : null;

  return (
    <>
      <SiteHeader />
      <DangolNav current={null} />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-5">
        <p className="eyebrow">
          {v.categoryName} · {v.regionName}
        </p>
        <h1 className="mt-0.5 break-keep text-[26px] font-extrabold leading-snug tracking-tight text-ink">‘{v.name}’</h1>

        <ResultHero v={v} className="animate-rise mt-3" />

        {/* 단골집 정보: 가게 이름 · 업종 · 지역 · AI 인식 상태 · 단골 수 (저장하는 것은 이것뿐이다) */}
        <dl className="card mt-4 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2.5 !p-4 text-[15px]" data-dangol-info>
          <dt className="font-bold text-sub">가게 이름</dt>
          <dd className="min-w-0 break-keep font-extrabold text-ink">{v.name}</dd>
          <dt className="font-bold text-sub">업종</dt>
          <dd className="font-bold text-ink">{v.categoryName}</dd>
          <dt className="font-bold text-sub">지역</dt>
          <dd className="font-bold text-ink">{v.regionName}</dd>
          <dt className="font-bold text-sub">AI 인식</dt>
          <dd className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold text-ink" data-dangol-ai={statusLabel(v)}>
            <AiBadge status={v.status} />
            {v.rank != null && <span>전국 {v.rank}위</span>}
          </dd>
          <dt className="font-bold text-sub">단골 수</dt>
          <dd className="font-bold text-ink" data-dangol-lookups={v.lookups}>
            <strong className="text-lg font-extrabold text-brand-dark">{v.lookups}번</strong> 찍혔어요
          </dd>
        </dl>

        <section className="card mt-4" aria-labelledby="review-title">
          <h2 id="review-title" className="eyebrow">
            {story.review ? "한줄평" : "확인한 내용"}
          </h2>
          {story.review && (
            <p className="mt-1 text-[21px] font-extrabold leading-snug text-ink" data-dangol-review>
              “{story.review}”
            </p>
          )}
          {story.facts.length > 0 && (
            <ul className="mt-2 space-y-1 text-[15px] text-ink" data-dangol-facts>
              {story.facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
          {story.review && <p className="mt-3 text-[13px] leading-relaxed text-sub">{REVIEW_NOTE}</p>}
          <SourceNote weekStart={v.weekStart} national={v.rank != null} className="mt-1.5" />
        </section>

        <section id="share" className="mt-8 scroll-mt-4" aria-labelledby="share-title">
          <h2 id="share-title" className="text-xl font-extrabold text-ink">
            이 단골집 자랑하기
          </h2>
          <p className="mb-3 mt-0.5 text-[15px] text-sub">카드 한 장으로 친구에게 알려 보세요.</p>
          <ShareCard
            sharePath={`/dangol/shop/${v.id}`}
            imagePath={`/dangol/shop/${v.id}/card`}
            title={`‘${v.name}’ · ${title}`}
            text="내 단골집이 지도에 떴어요. AI는 내 단골집을 알까?"
            fileName="dangol-card.png"
          />
        </section>

        {map && sgg && (
          <section className="mt-8" aria-labelledby="map-title">
            <h2 id="map-title" className="text-xl font-extrabold text-ink">
              이 단골집이 찍힌 동네
            </h2>
            <p className="mt-0.5 text-[15px] text-sub">
              {sigunguLabel(sgg)} 지도예요. 점이 찍힌 곳이 {v.dongName}이에요.
            </p>
            <div className="mt-3">
              <DongTileMap box={map.box} tiles={map.tiles} label={`${sigunguLabel(sgg)} 단골집 지도`} mine={v.regionCode} mineShopId={v.id} />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-sub">{MAP_ATTRIBUTION}</p>
            <Link href={townHref(sgg.code, v.regionCode)} className="link mt-2 inline-flex min-h-11 items-center gap-1 text-[15px]" data-town-link>
              {sigunguLabel(sgg)} 동네 페이지 · 단골 목록과 숨은 보석
              <ArrowRight size={16} aria-hidden />
            </Link>
          </section>
        )}
      </main>
      <SiteFooter withCta />
      <StickyCta>
        <Link href={FIND_HREF} className="btn btn-primary w-full">
          내 단골집도 찍어보기
          <ArrowRight size={20} aria-hidden />
        </Link>
      </StickyCta>
    </>
  );
}
