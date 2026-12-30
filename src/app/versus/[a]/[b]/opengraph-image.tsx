import { findTeam } from "@/game/links";
import { versus, VERSUS_GAMES } from "@/game/versus";
import { weekText } from "@/game/ui/text";
import { weekly } from "@/site/data";
import { picture } from "@/site/og";

export const size = { width: 1200, height: 630 }, contentType = "image/png", alt = "브랜드 맞대결 결과";
export default async function Image({ params }: { params: Promise<{ a: string; b: string }> }) {
  const s = await weekly(), p = await params, a = s && findTeam(s, p.a), b = s && findTeam(s, p.b);
  if (!a || !b || a.id === b.id) return picture({ top: "브랜드 맞대결", title: "어느 브랜드가", big: "이길까?", note: "두 브랜드를 골라 붙여 보세요" });
  const v = versus(s, a, b);
  return picture({ top: weekText(s.week), title: `${a.name} 대 ${b.name}`, big: `${v.win}승 ${v.draw}무 ${v.loss}패`, note: `AI 추천 순위로 만든 팀끼리 ${VERSUS_GAMES}판 붙인 결과` });
}
