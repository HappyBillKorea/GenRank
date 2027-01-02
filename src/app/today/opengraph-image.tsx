import { dailyOf } from "@/game/daily";
import { weekText } from "@/game/ui/text";
import { pins, weekly } from "@/site/data";
import { picture } from "@/site/og";

export const size = { width: 1200, height: 630 }, contentType = "image/png", alt = "오늘의 경기";
export default async function Image() {
  const s = await weekly();
  if (!s) return picture({ top: "매일 자정에 새로", title: "누구나 같은 팀으로", big: "오늘의 경기", note: "하루 한 판, 전국 감독 순위" });
  const d = dailyOf(s, Date.now(), await pins());
  return picture({ top: `${Number(d.day.slice(5, 7))}월 ${Number(d.day.slice(8, 10))}일 오늘의 경기`, title: d.mine.name, big: `대 ${d.rival.name}`, note: `누구나 ${d.mine.name} 감독으로 하루 한 판 · ${weekText(s.week)}` });
}
