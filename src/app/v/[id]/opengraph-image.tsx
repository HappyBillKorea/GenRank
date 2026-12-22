import { SERVICE_NAME } from "@/config/site";
import { getCheck } from "@/lib/checks";
import { ogImage, OG_SIZE } from "@/lib/og";
import { GRADE_LABEL } from "@/lib/sim/risk";

export const alt = "이 제품, 사도 될까? 구매 전 검증";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = await getCheck(id);
  const row = check?.snapshot.rows.find((r) => r.key === check.pickedId) ?? null;
  const name = row?.name ?? check?.categoryName ?? "이 제품";
  return ogImage({
    eyebrow: `${SERVICE_NAME} · ${check?.categoryName ?? ""}`,
    title: `${name}, 사도 될까?`,
    lines: [
      row && row.score != null ? `후회 위험 ${GRADE_LABEL[row.grade]} · ${row.score}점 / 100` : "후회 위험도 검증 결과",
      "의견을 남겨 주세요: 사도 돼요 · 조금 더 알아봐요 · 다른 걸 사요",
    ],
    foot: check?.snapshot.week ? `${check.snapshot.week} 주 측정 자료` : "GenRank 측정 자료",
  });
}
