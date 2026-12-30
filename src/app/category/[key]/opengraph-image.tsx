import { teamsOf } from "@/game/stats";
import { weekText } from "@/game/ui/text";
import { weekly } from "@/site/data";
import { picture } from "@/site/og";

export const size = { width: 1200, height: 630 }, contentType = "image/png", alt = "부문 순위";
export default async function Image({ params }: { params: Promise<{ key: string }> }) {
  const s = await weekly(), { key } = await params, c = s?.cats.find((x) => x.key === key);
  if (!s || !c) return picture({ top: "부문 순위", title: "AI가 떠올린", big: "브랜드 순위", note: "부문마다 비교해 보세요" });
  const cards = [...teamsOf(s).values()].flatMap((t) => t.cards.filter((x) => x.cat === key)).sort((a, b) => a.rank - b.rank);
  return picture({ top: weekText(s.week), title: c.name, big: cards[0] ? `${cards[0].team} ${cards[0].rank}위` : "순위", note: cards.slice(1, 4).map((x) => `${x.team} ${x.rank}위`).join(" · ") });
}
