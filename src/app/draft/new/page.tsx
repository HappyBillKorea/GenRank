import type { Metadata } from "next";
import { createSelfDraft } from "@/app/actions";
import { prisma } from "@/lib/db";
import { faqCandidates, getCategoryOption, searchCategoryOptions } from "@/lib/categories";
import { emptyDraft } from "@/lib/draft-schema";
import { issueFormToken } from "@/lib/ratelimit";
import { DraftEditor } from "@/components/DraftEditor";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "홈페이지 시안 만들기", robots: { index: false, follow: false } };

export default async function NewDraftPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d: diagnosisId } = await searchParams;
  const diagnosis = diagnosisId ? await prisma.diagnosis.findUnique({ where: { id: diagnosisId } }) : null;
  const [category, presets, candidates] = await Promise.all([
    diagnosis ? getCategoryOption(diagnosis.categoryKey) : null,
    searchCategoryOptions(""),
    diagnosis ? faqCandidates(diagnosis.categoryKey) : [],
  ]);
  const initial = { ...emptyDraft(diagnosis?.searchName ?? ""), categoryKey: category?.key ?? null, region: diagnosis?.region ?? null };

  return (
    <>
      <SiteHeader owner />
      <main className="mx-auto w-full max-w-xl px-5 pb-10 pt-3">
        <h1 className="text-[26px] font-extrabold leading-snug tracking-tight text-ink">내 가게 홈페이지 시안 만들기</h1>
        <p className="mb-5 mt-1.5 text-[15px] text-sub">시안은 무료예요. 먼저 보시고, 제작은 그다음에 결정하세요.</p>
        <DraftEditor
          mode="self"
          initial={initial}
          initialCategory={category}
          lockCategory={!!category}
          categoryPresets={presets}
          faqCandidates={candidates}
          token={issueFormToken()}
          diagnosisId={diagnosis?.id ?? null}
          save={createSelfDraft}
        />
      </main>
      <SiteFooter withCta owner />
    </>
  );
}
