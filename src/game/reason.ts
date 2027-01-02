// 진 이유 한 줄. 두 팀이 경기를 시작할 때의 능력치를 견줘 가장 크게 밀린 GenRank 변수를 말하고, 그 변수가 가장 낮은 선수의 부문으로 링크를 건다.
import type { Match, Team } from "./engine";
import { eun } from "./ko";
import { genrankCategory } from "./links";
import { statsOf, type CardData } from "./stats";
import { gaugesOf } from "./versus";

export type Loss = { text: string; label: string; href: string };
const WORD: Record<string, { name: string; of: (c: CardData) => number | null; then: string }> = {
  체력: { name: "언급률", of: (c) => statsOf(c).sta, then: "체력이 낮으면 후반에 능력치가 먼저 떨어져요." },
  패스: { name: "참고한 사이트 수", of: (c) => statsOf(c).pass, then: "패스가 낮으면 공격 기회를 덜 얻어요." },
  찬스: { name: "질문 등장률", of: (c) => statsOf(c).chance, then: "찬스가 낮으면 공격이 골이 될 확률이 떨어져요." },
  공격: { name: "공격 자리의 부문 순위", of: (c) => statsOf(c).atk, then: "공격이 낮으면 슛이 골이 될 확률이 떨어져요." },
  수비: { name: "수비 자리의 부문 순위", of: (c) => statsOf(c).def, then: "수비가 낮으면 상대 슛이 골이 될 확률이 올라가요." },
};
/** late: 후반에 내준 골 수(한 경기일 때만) */
export function lossOf(loser: Team, winner: Team, late?: number): Loss | null {
  const g = gaugesOf(loser, winner).filter((x) => x.a < x.b).sort((p, q) => q.b - q.a - (p.b - p.a))[0], real = loser.field.map((p) => p.card).filter((c) => !c.youth);
  if (!real.length) return null;
  const w = g && WORD[g.name], weak = w ? [...real].filter((c) => w.of(c) != null).sort((a, b) => w.of(a)! - w.of(b)!)[0] : real[0], card = weak ?? real[0];
  const text = g ? `${eun(loser.name)} ${w.name}(${g.name} ${g.a} 대 ${g.b})에서 가장 크게 밀렸어요. ${g.name === "체력" && late ? `지친 후반에 ${late}골을 내줬어요.` : w.then}` : `${eun(loser.name)} 어느 능력치에서도 밀리지 않았어요. 이번 판은 승부처와 골 결정에서 갈렸어요.`;
  return { text, label: `${loser.name} ${card.label} 부문 GenRank 순위`, href: genrankCategory(card.cat) };
}
/** 끝난 경기에서 진 팀의 이유. 비겼으면 null */
export function lossIn(start: Match, end: Match): Loss | null {
  const { home, away } = end.score;
  if (home === away) return null;
  const lost = home < away ? "home" : "away", won = lost === "home" ? "away" : "home";
  return lossOf(start[lost], start[won], end.goals.filter((g) => g.side === won && g.t >= 30).length);
}
