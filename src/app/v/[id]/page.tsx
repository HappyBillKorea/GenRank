import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ExternalLink } from "lucide-react";
import { GradeChip, Meter } from "@/components/Risk";
import { Scenes } from "@/components/Scenes";
import { VoteBox } from "@/components/VoteBox";
import { DIFFERENCE } from "@/config/site";
import { categoryPath } from "@/lib/catalog";
import { getCheck, recheck, voteSummary } from "@/lib/checks";
import { budgetLabel, conditionsQuery, purposeLabel } from "@/lib/sim/conditions";
import { brandPage, categoryPage, weekLabel } from "@/lib/sim/links";
import { GRADE_LABEL } from "@/lib/sim/risk";
import { buildScenes } from "@/lib/sim/scenes";
import { mayFetchForVisitor, visitor } from "@/lib/visitor";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const check = await getCheck(id);
  if (!check) return { title: "검증을 찾지 못했어요" };
  const picked = check.snapshot.rows.find((r) => r.key === check.pickedId);
  const title = `${picked?.name ?? check.categoryName}, 사도 될까?`;
  return {
    title,
    description: `${check.categoryName} 구매 전 후회 위험도 검증 결과예요. GenRank.com 측정 자료로 계산한 위험도와 후회할 수 있는 장면을 보고 의견을 남겨 주세요.`,
    openGraph: { title, url: `/v/${id}` },
  };
}

export default async function CheckPage({ params }: Props) {
  const { id } = await params;
  const check = await getCheck(id);
  if (!check) notFound();
  const v = await visitor();
  const [re, summary] = await Promise.all([recheck(check, () => (v.bot ? false : mayFetchForVisitor())), voteSummary(check.id)]);
  const cond = check.conditions;
  const pickedNow = re?.rows.find((x) => x.key === check.pickedId) ?? null;
  const pickedThen = check.snapshot.rows.find((x) => x.key === check.pickedId) ?? null;
  const name = pickedNow?.name ?? pickedThen?.name ?? check.categoryName;
  const c = re?.bundle?.candidates.find((x) => x.key === check.pickedId) ?? null;
  const scenes = c && pickedNow && re?.bundle ? buildScenes(c, pickedNow.now, re.bundle, cond) : [];
  const simHref = `${re?.entry ? categoryPath(re.entry) : "/"}${conditionsQuery(cond, { pick: check.pickedId })}`;
  const sameWeek = re?.bundle?.weekStart === check.snapshot.week;

  return (
    <main className="wrap grid grid-cols-1 gap-10 py-8 sm:py-12">
      <header className="grid gap-2">
        <p className="eyebrow">{check.categoryName} 구매 전 검증</p>
        <h1 className="text-[30px] leading-[1.2] font-extrabold tracking-[-0.03em] sm:text-[40px]">{name}, 사도 될까?</h1>
        <p className="text-[15px] text-sub">
          {[budgetLabel(cond.budget) && `예산 ${budgetLabel(cond.budget)}`, purposeLabel(cond), check.snapshot.question && `목적 질문 ‘${check.snapshot.question}’`].filter(Boolean).join(" · ") || "조건 없이 검증"}
        </p>
      </header>

      {pickedNow && (
        <section className="panel grid gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <GradeChip grade={pickedNow.now.grade} />
            <p className="text-[30px] leading-none font-extrabold tabular-nums">
              {pickedNow.now.score ?? "–"}
              <span className="text-[14px] font-medium text-sub"> / 100</span>
            </p>
          </div>
          <Meter score={pickedNow.now.score} grade={pickedNow.now.grade} />
          <p className="leading-relaxed">{pickedNow.now.summary}</p>
          <p className="text-[14px] text-sub">
            {sameWeek
              ? `저장할 때와 같은 ${weekLabel(check.snapshot.week)} 자료예요.`
              : `저장할 때(${weekLabel(check.snapshot.week)}) ${pickedThen?.score ?? "–"}점 ${pickedThen ? GRADE_LABEL[pickedThen.grade] : ""} → 지금(${weekLabel(re?.bundle?.weekStart ?? null)}) ${pickedNow.now.score ?? "–"}점 ${GRADE_LABEL[pickedNow.now.grade]}`}
          </p>
        </section>
      )}
      {!re?.bundle && <p className="panel p-5 text-sub">{re?.reason ?? "지금 GenRank 자료를 읽지 못했어요."} 저장할 때 계산한 결과만 보여 드려요.</p>}

      <section className="border-y border-ink py-5">
        <p className="text-[19px] font-extrabold">{DIFFERENCE.first}</p>
        <p className="mt-1">{DIFFERENCE.second}</p>
      </section>

      <section className="grid gap-4">
        <h2 className="h-section">이 의견을 물어봤어요</h2>
        <VoteBox checkId={check.id} initial={summary} question={`${name}, 사도 될까요?`} />
      </section>

      {scenes.length > 0 && (
        <section className="grid gap-4">
          <h2 className="h-section">산 뒤 후회할 수 있는 장면</h2>
          <Scenes scenes={scenes} brand={name} />
        </section>
      )}

      <section className="grid gap-3">
        <h2 className="h-section">같이 견준 후보</h2>
        <ul className="grid gap-2">
          {(re?.rows ?? check.snapshot.rows.map((x) => ({ key: x.key, name: x.name, then: x, now: null }))).map((x) => (
            <li key={x.key} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2 text-[15px]">
              <span className="font-semibold">{x.name}</span>
              <span className="text-sub">
                {x.then ? `저장 때 ${x.then.score ?? "–"}점` : "저장 때 없음"}
                {x.now ? (
                  <>
                    {" "}
                    <ArrowRight size={13} className="inline" aria-hidden /> 지금 {x.now.score ?? "–"}점 {GRADE_LABEL[x.now.grade]}
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-[14px] text-sub">
          {weekLabel(re?.bundle?.weekStart ?? check.snapshot.week)} · 출처:{" "}
          <a className="link" href={categoryPage(check.categoryKey)} target="_blank" rel="noopener">
            GenRank.com {check.categoryName} <ExternalLink size={12} className="inline" aria-hidden />
          </a>
          {c && (c.slug || c.id) && (
            <>
              {" · "}
              <a className="link" href={brandPage((c.slug || c.id)!)} target="_blank" rel="noopener">
                GenRank {c.name} 페이지
              </a>
            </>
          )}
        </p>
      </section>

      <p>
        <Link className="btn btn-quiet" href={simHref}>
          조건을 바꿔 직접 해 보기
        </Link>
      </p>
    </main>
  );
}
