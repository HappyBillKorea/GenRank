import { findTeam } from "@/game/links";
import { teamPower } from "@/game/save";
import { weekText } from "@/game/ui/text";
import { weekly } from "@/site/data";
import { picture } from "@/site/og";

export const size = { width: 1200, height: 630 }, contentType = "image/png", alt = "브랜드 팀 전력";
export default async function Image({ params }: { params: Promise<{ name: string }> }) {
  const s = await weekly(), t = s && findTeam(s, (await params).name);
  if (!t) return picture({ top: "브랜드 팀", title: "AI 추천 순위로 만든", big: "브랜드 축구팀", note: "골라서 바로 붙여 보세요" });
  return picture({ top: weekText(s.week), title: t.name, big: `팀 전력 ${teamPower(t)}`, note: `AI가 ${t.cards.length}개 부문에서 떠올린 브랜드. 가장 높은 순위는 ${t.cards[0].label} ${t.cards[0].rank}위` });
}
