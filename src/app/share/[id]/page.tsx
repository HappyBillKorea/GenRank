import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getShareCard } from "@/lib/share";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { SourceNote } from "@/components/SourceNote";
import { StickyCta } from "@/components/StickyCta";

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
  const card = await getShareCard(id);
  if (!card) return { title: "AI 추천 확인 결과", robots: { index: false, follow: false } };
  const base = await origin();
  const title = `‘${card.shopName}’ · ${card.title}`;
  const description = "AI에게 추천을 물으면, 우리 가게 이름이 나올까요? 무료로 확인해 보세요.";
  const image = base ? [{ url: `${base}/share/${id}/card?wide=1`, width: 1200, height: 630, alt: title }] : undefined;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", locale: "ko_KR", images: image },
    twitter: { card: "summary_large_image", title, description, images: image?.map((i) => i.url) },
  };
}

/** 공유 링크를 받은 사람이 보는 화면: 카드 한 장과 "내 가게도 확인하기". 저장된 결과만 읽는다. */
export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await getShareCard(id);
  if (!card) notFound();
  return (
    <>
      <SiteHeader owner />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-3">
        <p className="eyebrow">{card.categoryName} · AI 추천 확인 결과</p>
        <h1 className="mt-0.5 text-[26px] font-extrabold leading-snug tracking-tight text-ink">
          ‘{card.shopName}’
          <br />
          {card.title}
        </h1>
        {/* eslint-disable-next-line @next/next/no-img-element -- 서버가 요청 때마다 그리는 카드 이미지라 최적화 대상이 아니다 */}
        <img src={`/share/${id}/card`} alt={`${card.shopName} · ${card.title}`} width={1080} height={1080} className="mt-4 aspect-square w-full rounded-[20px] bg-white shadow-card" />
        <SourceNote weekStart={card.weekStart} national className="mt-3" />
        <section className="mt-8 rounded-[20px] bg-brand-soft p-5">
          <h2 className="text-xl font-extrabold leading-snug text-brand-dark">AI에게 추천을 물으면, 우리 가게 이름이 나올까요?</h2>
          <p className="mt-1.5 text-[15px] text-brand-dark/80">가게 이름과 업종만 넣으면, AI가 추천하는 가게들을 바로 보여 드려요. 무료예요.</p>
        </section>
      </main>
      <SiteFooter withCta owner />
      <StickyCta>
        <Link href="/owner" className="btn btn-primary w-full">
          내 가게도 무료로 확인하기
          <ArrowRight size={20} aria-hidden />
        </Link>
      </StickyCta>
    </>
  );
}
