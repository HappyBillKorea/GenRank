// 서버와 브라우저가 함께 쓰는 글과 그림 주소
import { headcount } from "../save";
import type { BrandTeam } from "../stats";
import { artKey } from "./art";

/** 카테고리를 상징하는 선수 그림. 유소년은 무늬 없는 회색 선수다. */
export const artOf = (cat: string, small?: boolean) => `/art/${artKey(cat)}${small ? "-s" : ""}.webp`;
/** "실제 선수 8명 · 유소년 4명". 선수층이 나오는 모든 화면이 이 글을 쓴다. */
export const countText = (real: number, youth: number, loan = 0) => [`실제 선수 ${real}명`, loan > 0 && `임대 ${loan}명`, `유소년 ${youth}명`].filter(Boolean).join(" · ");
export const teamCount = (t: BrandTeam) => { const n = headcount(t.cards, t.id, t.name); return countText(n.real, n.youth); };
export const weekText = (w: string) => `${Number(w.slice(5, 7))}월 ${Number(w.slice(8, 10))}일 주 측정`;
