// 화면마다 다른 제목. 그 화면의 <title> 과, 첫 화면에서 그 화면으로 가는 링크가 같은 글을 쓴다.
import { teamPower } from "@/game/save";
import type { BrandTeam } from "@/game/stats";

export const brandTitle = (t: BrandTeam) => `${t.name} 팀 전력 ${teamPower(t)}, AI가 ${t.cards.length}개 부문에서 떠올린 브랜드`;
export const categoryTitle = (name: string) => `${name}, AI가 떠올린 브랜드 순위`;
export const versusTitle = (a: string, b: string, v: { win: number; draw: number; loss: number }, games: number) => `${a} 대 ${b}, ${games}판 붙이면 ${v.win}승 ${v.draw}무 ${v.loss}패`;
export const questionTitle = (text: string) => `"${text}" AI의 답에 나온 브랜드`;
