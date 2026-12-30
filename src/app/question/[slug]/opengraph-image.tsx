import { weekText } from "@/game/ui/text";
import { answers, asks, weekly } from "@/site/data";
import { picture } from "@/site/og";

export const size = { width: 1200, height: 630 }, contentType = "image/png", alt = "AI에게 물은 질문";
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const [s, all, told, { slug }] = await Promise.all([weekly(), asks(), answers(), params]), text = Object.values(all).flat().find(([x]) => x === slug)?.[1], a = told?.q[slug];
  if (!s || !text) return picture({ top: "AI에게 물은 질문", title: "AI가 가장 많이 꺼낸", big: "브랜드는?", note: "질문마다 답이 달라요" });
  return picture({ top: weekText(s.week), title: text, big: a ? a.rows[0][1] : "답은?", note: a ? a.rows.slice(0, 3).map(([, n, k]) => `${n} ${a.trials}번 중 ${k}번`).join(" · ") : "AI에게 실제로 물은 질문" });
}
