import { HEADLINE, SERVICE_NAME } from "@/config/site";
import { ogImage, OG_SIZE } from "@/lib/og";

export const alt = `${SERVICE_NAME} — ${HEADLINE}`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({
    eyebrow: SERVICE_NAME,
    title: HEADLINE,
    lines: ["AI 추천 순위는 품질 순위가 아닙니다.", "추천의 근거가 얼마나 단단한지 검증합니다."],
    foot: "유모차 · 무선 이어폰 · 부모님 선물, 사기 전날 밤에",
  });
}
