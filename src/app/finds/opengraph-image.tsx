import { picture } from "@/site/og";

export const size = { width: 1200, height: 630 }, contentType = "image/png", alt = "랭크몬 감독";
export default function Image() {
  return picture({ top: "매주 새로", title: "AI 추천 순위에서 찾은", big: "이번 주 발견", note: "50개 부문을 한데 모아야 보이는 사실" });
}
