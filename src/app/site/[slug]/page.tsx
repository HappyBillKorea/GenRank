import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Phone } from "lucide-react";
import { getCategoryOption } from "@/lib/categories";
import { prisma } from "@/lib/db";
import { BusinessSections, hasDialablePhone, telHref } from "@/components/BusinessSections";
import { StickyCta } from "@/components/StickyCta";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  const b = await prisma.business.findUnique({ where: { slug }, include: { faqItems: { orderBy: { sortOrder: "asc" } } } });
  // 계약 후 전환(published)된 홈페이지만 공개한다.
  return b && b.status === "published" ? b : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const b = await load((await params).slug);
  if (!b) return { title: "페이지를 찾을 수 없습니다", robots: { index: false, follow: false } };
  return {
    title: { absolute: b.tagline ? `${b.name} — ${b.tagline}` : b.name },
    description: (b.intro ?? b.tagline ?? b.name).slice(0, 150),
    robots: { index: true, follow: true }, // 전환 시 noindex 해제
  };
}

export default async function SitePage({ params }: Props) {
  const b = await load((await params).slug);
  if (!b) notFound();
  const category = b.categoryKey ? await getCategoryOption(b.categoryKey) : null;
  const faqs = b.faqItems.filter((f) => f.question.trim() && f.answer.trim());
  const callable = hasDialablePhone(b.phone);
  const jsonLd =
    faqs.length > 0
      ? JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
        }).replace(/</g, "\\u003c")
      : null;

  // 실제 홈페이지: 점검·가격·신청 블록 없이, 자주 묻는 질문을 정식 섹션으로 싣는다.
  return (
    <>
      <main>
        <BusinessSections b={b} categoryHint={category?.name} />
        {faqs.length > 0 && (
          <section aria-labelledby="sec-faq" className="mx-auto w-full max-w-2xl px-5 pb-10">
            <h2 id="sec-faq" className="text-[22px] font-extrabold text-ink">
              자주 묻는 질문
            </h2>
            <dl className="mt-3 space-y-3">
              {faqs.map((f) => (
                <div key={f.id} className="card !p-4">
                  <dt className="flex gap-2 text-[17px] font-bold leading-snug text-ink">
                    <span className="text-brand">Q</span>
                    {f.question}
                  </dt>
                  <dd className="mt-2 whitespace-pre-line pl-6 text-base text-ink/85">{f.answer}</dd>
                </div>
              ))}
            </dl>
            {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />}
          </section>
        )}
      </main>
      <footer className={`mt-auto border-t border-line py-7 text-center text-sm text-sub ${callable ? "pb-28" : ""}`}>© {b.name}</footer>
      {callable && (
        <StickyCta>
          <a href={telHref(b.phone!)} className="btn btn-primary w-full">
            <Phone size={20} aria-hidden />
            전화하기
          </a>
        </StickyCta>
      )}
    </>
  );
}
