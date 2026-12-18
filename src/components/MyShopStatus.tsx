import type { DetailView } from "@/lib/diagnosis";
import { outOfTen } from "@/lib/plain";
import { MineRow } from "./Podium";

export { outOfTen };

const n = (v: number) => v.toLocaleString("ko-KR");

/**
 * "사장님 가게" 카드. 확인 전·AI 답변에 없음은 회색 점선으로, 확인된 순위는 뱃지로 보여준다.
 * children 에는 카드 안에 넣을 동작(순위 자세히 보기 등)을 넘긴다.
 */
export function MyShopStatus({
  name,
  categoryName,
  stage,
  detail,
  deferred = false,
  dataPending = false,
  children,
}: {
  name: string;
  categoryName: string;
  stage: number;
  detail: DetailView | null;
  deferred?: boolean;
  /** 이 업종의 순위 자료가 아직 없을 때 */
  dataPending?: boolean;
  children?: React.ReactNode;
}) {
  if (stage !== 2 || !detail) {
    if (deferred)
      return (
        <MineRow mine={{ name, state: "unknown", caption: "확인 신청이 접수됐어요" }}>
          <p className="mt-3 text-[15px] text-sub">지금은 바로 조회하기 어려워, 결과를 정리해 남겨 주신 연락처로 상세 결과지를 보내드릴게요.</p>
        </MineRow>
      );
    return (
      <MineRow mine={{ name, state: "unknown" }}>
        <p className="mt-3 text-[15px] text-sub">
          {dataPending
            ? "이 업종의 순위 자료가 준비되면 사장님 가게도 함께 확인해 드려요."
            : children
              ? "위 가게들 사이에 사장님 가게가 있는지 확인해 보세요."
              : "사장님 가게가 AI 답변에 나오는지는 상담 때 함께 확인해 드려요."}
        </p>
        {children && <div className="mt-4">{children}</div>}
      </MineRow>
    );
  }

  if (!detail.found)
    return (
      <MineRow mine={{ name, state: "absent" }}>
        <p className="mt-3 text-[15px] text-sub">
          이번 집계에서 ‘{name}’ 이름으로 AI가 답한 기록을 찾지 못했어요. 가게 이름이 다르게 알려져 있다면 결과가 달라질 수 있어요.
        </p>
        {children && <div className="mt-4">{children}</div>}
      </MineRow>
    );

  const ov = detail.overview;
  const cr = ov?.categoryRank ?? null;
  const hasCounts = detail.trials4w != null && detail.mentions4w != null && detail.trials4w > 0;
  return (
    <MineRow
      mine={{
        name,
        state: "found",
        badge: cr ? `${n(cr.rank)}위` : "등장",
        caption: cr ? `전국 ${n(cr.rank)}위${cr.total ? ` · ${cr.name ?? categoryName} ${n(cr.total)}곳 중` : ""}` : `${categoryName} 순위에는 아직 없어요`,
      }}
    >
      <div className="mt-3 space-y-1.5 text-[15px] text-sub">
        {hasCounts && (
          <p>
            <b className="text-lg text-ink">AI 답변 {outOfTen(detail.mentions4w!, detail.trials4w!)} 등장</b>
            <span className="block text-[13px]">
              최근 4주 동안 AI에게 {n(detail.trials4w!)}번 물었을 때 {n(detail.mentions4w!)}번 이름이 나왔어요.
            </span>
          </p>
        )}
        {ov &&
          ov.regionRanks.slice(0, 3).map((r, i) => (
            <p key={i}>
              지역 순위: {(r.regionId && detail.regionNames[r.regionId]) || r.regionSlug || "지역"} <b className="text-ink">{n(r.rank)}위</b>
              {r.weekStart ? ` (${r.weekStart} 주 기준)` : ""}
            </p>
          ))}
        {detail.entityName && detail.entityName !== name && <p className="text-[13px]">조회된 이름: {detail.entityName}</p>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </MineRow>
  );
}
