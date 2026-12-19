import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Award, Flag, Gem, Search, Share2, Sparkles, type LucideIcon } from "lucide-react";
import { getDangol } from "@/lib/dangol";
import { dangolStory, dangolTitle, firstBadge, isRanked, ownerLink, REVIEW_NOTE, type DangolView } from "@/lib/dangol-core";
import { sigunguDongTiles } from "@/lib/dangol-map";
import { findSigungu, MAP_ATTRIBUTION, sigunguLabel } from "@/lib/regions";
import { DangolNav } from "@/components/dangol/DangolNav";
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
  if (!v) return { title: "단골집 지도", robots: { index: false, follow: false } };
  const base = await origin();
  const title = `‘${v.name}’ · ${dangolTitle(v)}`;
  const description = "AI는 내 단골집을 알까요? 단골집 이름을 넣으면 바로 알려 드려요.";
  const image = base ? [{ url: `${base}/dangol/shop/${id}/card?wide=1`, width: 1200, height: 630, alt: title }] : undefined;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", locale: "ko_KR", images: image },
    twitter: { card: "summary_large_image", title, description, images: image?.map((i) => i.url) },
  };
}

function heroStyle(v: DangolView): { box: string; icon: string; sub: string; Icon: LucideIcon } {
  if (v.status === "known")
    return v.rank != null && v.rank <= 3
      ? { box: "bg-brand text-white shadow-card", icon: "bg-white/15 text-white", sub: "text-white/85", Icon: Award }
      : { box: "bg-brand-soft text-brand-dark", icon: "bg-white text-brand", sub: "text-brand-dark/80", Icon: Sparkles };
  // 모르는 집은 놀리지 않고 자랑하는 말투로: 나만 아는 보석
  if (v.status === "unknown") return { box: "border-2 border-brand bg-white text-ink shadow-card", icon: "bg-brand text-white", sub: "text-sub", Icon: Gem };
  return { box: "border-2 border-dashed border-mute bg-white/60 text-ink", icon: "bg-brand-soft text-brand", sub: "text-sub", Icon: Search };
}

export default async function DangolShopPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; again?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const v = await getDangol(id);
  if (!v) notFound();
  const story = dangolStory(v);
  const title = dangolTitle(v);
  const badge = firstBadge(v);
  const s = heroStyle(v);
  const sgg = findSigungu(v.sggCode);
  const map = sgg ? await sigunguDongTiles(sgg) : null;
  const isNew = sp.new === "1";
  const strong = v.status === "known" && v.rank != null && v.rank <= 3;

  return (
    <>
      <SiteHeader />
      <DangolNav current={null} />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-5">
        <p className="eyebrow">
          {v.categoryName} · {v.regionName}
        </p>
        <h1 className="mt-0.5 text-[24px] font-extrabold leading-snug tracking-tight text-ink">‘{v.name}’ 단골집 결과</h1>

        <section aria-label="단골집 결과" data-dangol-status={v.status} className={`animate-rise mt-3 rounded-[20px] p-4 ${s.box}`}>
          <div className="flex items-center gap-3.5">
            <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${s.icon}`}>
              <s.Icon size={28} strokeWidth={2.2} aria-hidden />
            </span>
            <div className="min-w-0">
              <p className={`truncate text-[13px] font-bold ${s.sub}`}>{v.name}</p>
              <p className="text-[25px] font-extrabold leading-tight tracking-tight" data-dangol-title>
                {title}
              </p>
            </div>
          </div>
          <p className="mt-3 text-[19px] font-extrabold leading-snug" data-dangol-headline>
            {story.headline}
          </p>
          {story.brag && (
            <p className="mt-0.5 text-[23px] font-extrabold leading-snug text-brand" data-dangol-brag>
              {story.brag}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {story.rankLine && (
              <p
                data-dangol-rank={v.rank ?? ""}
                className={`inline-flex items-center rounded-full px-3 py-1.5 text-sm font-extrabold ${v.rank != null ? (isRanked(v) ? "bg-point text-white" : strong ? "bg-white/15 text-white" : "bg-white text-brand-dark") : "bg-white/70 text-sub"}`}
              >
                {story.rankLine}
              </p>
            )}
            {badge && (
              <p data-first-badge className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-sm font-extrabold text-white">
                <Flag size={15} strokeWidth={2.6} aria-hidden />
                {badge}
              </p>
            )}
          </div>
        </section>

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

        <p className="mt-4 text-center text-[15px] text-sub" data-dangol-lookups={v.lookups}>
          이 단골집은 지금까지 <strong className="text-lg font-extrabold text-brand-dark">{v.lookups}번</strong> 찍혔어요.
          {sp.again === "1" && (
            <span className="mt-0.5 block text-[13px]" data-dangol-again>
              하루 안에 같은 집을 다시 찍으면 횟수는 그대로예요.
            </span>
          )}
        </p>

        {map && sgg && (
          <section className="mt-8" aria-labelledby="map-title">
            <h2 id="map-title" className="text-xl font-extrabold text-ink">
              {isNew ? "내 단골집이 지도에 떴어요" : "이 단골집이 찍힌 동네"}
            </h2>
            <p className="mt-0.5 text-[15px] text-sub">
              {sigunguLabel(sgg)} 지도예요. 굵은 테두리가 {v.dongName}이에요.
            </p>
            <div className="mt-3">
              <DongTileMap box={map.box} tiles={map.tiles} label={`${sigunguLabel(sgg)} 단골집 지도`} mine={v.regionCode} mineShopId={v.id} findHref="/dangol?dong=" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-sub">{MAP_ATTRIBUTION}</p>
            <Link href={`/dangol/map?r=${sgg.code}&d=${v.regionCode}`} className="link mt-2 inline-flex min-h-11 items-center text-[15px]">
              전국 단골집 지도에서 보기
            </Link>
          </section>
        )}

        <section id="share" className="mt-8 scroll-mt-4" aria-labelledby="share-title">
          <h2 id="share-title" className="text-xl font-extrabold text-ink">
            {isNew ? "내 단골집이 지도에 떴어요 · 자랑하기" : "이 단골집 자랑하기"}
          </h2>
          <p className="mb-3 mt-0.5 text-[15px] text-sub">카드 한 장으로 친구에게 알려 보세요.</p>
          <ShareCard
            sharePath={`/dangol/shop/${v.id}`}
            imagePath={`/dangol/shop/${v.id}/card`}
            title={`‘${v.name}’ · ${title}`}
            text="내 단골집이 지도에 떴어요. AI는 내 단골집을 알까요?"
            fileName="dangol-card.png"
          />
        </section>

        <p className="mt-8 rounded-[20px] bg-brand-soft p-4 text-[16px] font-bold leading-snug">
          <Link href={ownerLink(v)} className="link" data-owner-link>
            이 가게 사장님이신가요? AI가 모르는 단골집, 알리는 방법이 있어요
          </Link>
        </p>
      </main>
      <SiteFooter withCta />
      <StickyCta>
        {isNew ? (
          <a href="#share" className="btn btn-primary w-full" data-share-cta>
            <Share2 size={20} aria-hidden />
            내 단골집이 지도에 떴어요
          </a>
        ) : (
          <Link href="/dangol#find" className="btn btn-primary w-full">
            내 단골집도 찍어보기
            <ArrowRight size={20} aria-hidden />
          </Link>
        )}
      </StickyCta>
    </>
  );
}
