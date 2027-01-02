import { weekText } from "@/game/ui/text";
import { readChallenge } from "@/lib/challenge";
import { picture } from "@/site/og";

export const size = { width: 1200, height: 630 }, contentType = "image/png", alt = "같은 조건으로 도전하기";
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const c = await readChallenge((await params).id).catch(() => null);
  if (!c) return picture({ top: "친구가 보낸 도전", title: "같은 선수, 같은 난수", big: "이길 수 있을까?", note: "1분이면 끝나는 감독 게임" });
  return picture({ top: weekText(c.week), title: `${c.start.home.name} 대 ${c.start.away.name}`, big: `${c.us} : ${c.them}`, note: `감독 평점 ${c.rating.toFixed(1)} · 같은 선수, 같은 상대, 같은 난수로 도전하세요` });
}
