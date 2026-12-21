import { Award, Flag, Gem, Search, Sparkles, type LucideIcon } from "lucide-react";
import { dangolStory, dangolTitle, firstBadge, gemBadge, isRanked, type DangolView } from "@/lib/dangol-core";

type V = Pick<DangolView, "name" | "status" | "rank" | "coverage" | "categoryKey" | "categoryName" | "rankCategory" | "mentions4w" | "trials4w" | "questions" | "firstInDong" | "dongName">;

function look(v: V): { box: string; icon: string; sub: string; Icon: LucideIcon } {
  if (v.status === "known")
    return v.rank != null && v.rank <= 3
      ? { box: "bg-brand text-white shadow-card", icon: "bg-white/15 text-white", sub: "text-white/85", Icon: Award }
      : { box: "bg-brand-soft text-brand-dark", icon: "bg-white text-brand", sub: "text-brand-dark/80", Icon: Sparkles };
  // 모르는 집은 놀리지 않고 자랑하는 말투로: 나만 아는 보석
  if (v.status === "unknown") return { box: "border-2 border-brand bg-white text-ink shadow-card", icon: "bg-brand text-white", sub: "text-sub", Icon: Gem };
  return { box: "border-2 border-dashed border-mute bg-white/60 text-ink", icon: "bg-brand-soft text-brand", sub: "text-sub", Icon: Search };
}

/**
 * 단골집 결과의 큰 상자: 칭호, 한줄평(두 문장), 순위, 배지(보석 · 첫 등록).
 * 메인 화면의 결과 카드(뒷면)와 단골집 상세 화면이 함께 쓴다. 저장된 자료에서 나온 문구만 보여 준다.
 * - AI 순위권(전국 10위 안): "AI도 인정한 국밥집이에요. 줄 서기 전에 가세요." + 순위("한식당 전국 2위")
 * - AI가 모르는 집: "AI는 이 치킨집을 아직 몰라요. 동네 사람들만 아는 집이에요." + 보석 배지
 * - 그 동에 처음 찍힌 집: "○○동 첫 단골 등록" 배지
 * 한줄평은 순위와 횟수를 보고 우리가 붙인 풀이다(AI가 한 말이 아니다). 이 상자를 쓰는 화면이 그 설명을 함께 적는다.
 */
export function ResultHero({ v, className = "" }: { v: V; className?: string }) {
  const story = dangolStory(v);
  const title = dangolTitle(v);
  const first = firstBadge(v);
  const gem = gemBadge(v);
  const s = look(v);
  const strong = v.status === "known" && v.rank != null && v.rank <= 3;

  return (
    <section aria-label="단골집 결과" data-dangol-status={v.status} className={`rounded-[20px] p-4 ${s.box} ${className}`}>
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
      <div className="mt-3" data-dangol-review={story.review ?? ""}>
        {story.review && <p className={`text-[13px] font-bold ${s.sub}`}>한줄평</p>}
        <p className="break-keep text-[20px] font-extrabold leading-snug" data-dangol-headline>
          {story.headline}
        </p>
        {story.brag && (
          <p className={`break-keep text-[22px] font-extrabold leading-snug ${strong ? "" : "text-brand"}`} data-dangol-brag>
            {story.brag}
          </p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {story.rankLine && (
          <p
            data-dangol-rank={v.rank ?? ""}
            className={`inline-flex items-center rounded-full px-3 py-1.5 text-sm font-extrabold ${v.rank != null ? (isRanked(v) ? "bg-point text-white" : strong ? "bg-white/15 text-white" : "bg-white text-brand-dark") : "bg-white/70 text-sub"}`}
          >
            {story.rankLine}
          </p>
        )}
        {gem && (
          <p data-gem-badge className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-sm font-extrabold text-white">
            <Gem size={15} strokeWidth={2.6} aria-hidden />
            {gem}
          </p>
        )}
        {first && (
          <p data-first-badge className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-sm font-extrabold text-white">
            <Flag size={15} strokeWidth={2.6} aria-hidden />
            {first}
          </p>
        )}
      </div>
    </section>
  );
}
