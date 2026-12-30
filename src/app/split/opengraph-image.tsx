import { weekText } from "@/game/ui/text";
import { countOf, dividesOf } from "@/game/votes";
import { votes, weekly } from "@/site/data";
import { picture } from "@/site/og";

export const size = { width: 1200, height: 630 }, contentType = "image/png", alt = "AI 의견 갈림 지수";
export default async function Image() {
  const s = await weekly(), top = s ? dividesOf(s, await votes())[0] : undefined;
  if (!s || !top) return picture({ top: "매주 새로", title: "AI마다 다르게 추천하는", big: "의견 갈림 지수", note: "AI별 언급 수로 재요" });
  const { d, team } = top, lo = d.votes[d.votes.length - 1];
  return picture({ top: weekText(s.week), title: `AI 의견이 가장 갈린 ${team.name}`, big: `갈림 지수 ${d.index}`, note: `${d.card.label}: ${d.votes[0].name} ${countOf(d.votes[0])}, ${lo.name} ${countOf(lo)}` });
}
