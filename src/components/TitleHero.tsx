import { Award, Equal, Sparkles, Sprout, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { TITLE_LABEL, titleMessage, titleTier, type RankChange, type Standing, type TitleTier } from "@/lib/fun";

const STYLE: Record<TitleTier, { box: string; icon: string; sub: string; Icon: LucideIcon }> = {
  regular: { box: "bg-brand text-white shadow-card", icon: "bg-white/15 text-white", sub: "text-white/85", Icon: Award },
  known: { box: "bg-brand-soft text-brand-dark", icon: "bg-white text-brand", sub: "text-brand-dark/80", Icon: Sparkles },
  // "아직 없음"은 회색 점선으로. 놀리지 않고, 이제 시작이라는 뜻으로 새싹을 쓴다.
  undiscovered: { box: "border-2 border-dashed border-mute bg-white/60 text-ink", icon: "bg-brand-soft text-brand", sub: "text-sub", Icon: Sprout },
};

const CHANGE_ICON: Record<RankChange["kind"], LucideIcon> = { up: TrendingUp, new: TrendingUp, down: TrendingDown, out: TrendingDown, same: Equal };

/**
 * 가게 칭호. 결과 화면 맨 위에 크게 보여 준다.
 * 칭호는 확인된 순위(standing)로만 정한다. 순위 자료가 없으면 이 컴포넌트를 그리지 않는다.
 * change 는 지난 기록과 비교한 한 줄(지난 기록이 없으면 null 이라 보이지 않는다).
 */
export function TitleHero({ shopName, categoryName, standing, change }: { shopName: string; categoryName: string; standing: Standing; change: RankChange | null }) {
  const tier = titleTier(standing.rank);
  const s = STYLE[tier];
  const ChangeIcon = change ? CHANGE_ICON[change.kind] : null;
  return (
    <section aria-label="가게 칭호" className={`animate-rise rounded-[20px] p-4 ${s.box}`}>
      <div className="flex items-center gap-3.5">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${s.icon}`}>
          <s.Icon size={28} strokeWidth={2.2} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className={`truncate text-[13px] font-bold ${s.sub}`}>{shopName}</p>
          <p className="text-[26px] font-extrabold leading-tight tracking-tight" data-title-tier={tier}>
            {TITLE_LABEL[tier]}
          </p>
        </div>
      </div>
      <p className={`mt-2.5 text-[15px] leading-snug ${s.sub}`}>{titleMessage(standing, categoryName)}</p>
      {change && ChangeIcon && (
        <p
          data-rank-change={change.kind}
          className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-extrabold ${
            tier === "regular" ? "bg-white text-brand-dark" : change.kind === "up" || change.kind === "new" ? "bg-brand text-white" : "bg-point-soft text-point-dark"
          }`}
        >
          <ChangeIcon size={16} strokeWidth={2.6} aria-hidden />
          {change.text}
        </p>
      )}
    </section>
  );
}
