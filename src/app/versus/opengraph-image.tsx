import { picture } from "@/site/og";

export const size = { width: 1200, height: 630 }, contentType = "image/png", alt = "랭크몬 감독";
export default function Image() {
  return picture({ top: "브랜드 맞대결", title: "어느 브랜드가", big: "이길까?", note: "두 브랜드를 골라 100판 붙여 보세요" });
}
