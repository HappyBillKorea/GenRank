// 카테고리 리그: 어느 부문이 어느 리그인지. 팀은 그 리그의 부문 선수가 한 명이라도 있으면 나갈 수 있다.
export type LeagueKey = "open" | "fashion" | "life" | "money" | "tech";
/** cats: GenRank 카테고리 키의 앞부분 */
export const LEAGUES: { key: LeagueKey; name: string; about: string; cats: string[] }[] = [
  { key: "fashion", name: "패션·뷰티", about: "의류, 잡화, 메이크업", cats: ["products-fashion", "products-beauty"] },
  { key: "life", name: "생활·쇼핑", about: "카페, 외식, 가구, 가전, 쇼핑, 여행", cats: ["places-cafes", "services-restaurant", "products-home", "products-baby", "products-sports", "software-ecommerce", "services-logistics", "services-rental", "services-travel"] },
  { key: "money", name: "금융", about: "은행, 결제, 대출, 보험, 가계부", cats: ["services-financial", "software-finance", "orgs-government"] },
  { key: "tech", name: "AI·테크", about: "AI 도구, 학습 앱, 통신, 스트리밍", cats: ["software-ai", "software-education", "software-lifestyle", "software-security", "software-entertainment", "services-hosting", "services-telecom", "products-electronics"] },
  { key: "open", name: "오픈", about: "부문과 상관없이 모든 브랜드 팀", cats: [] },
];
export const isLeague = (k: unknown): k is LeagueKey => LEAGUES.some((l) => l.key === k);
export const leagueName = (k: LeagueKey | undefined) => `${LEAGUES.find((l) => l.key === (k ?? "open"))!.name} 리그`;
const inside = (cat: string, k: LeagueKey) => LEAGUES.find((l) => l.key === k)!.cats.some((c) => cat === c || cat.startsWith(`${c}-`));
export const countIn = (cards: { cat: string }[], k: LeagueKey) => (k === "open" ? cards.length : cards.filter((c) => inside(c.cat, k)).length);
export const canJoin = (cards: { cat: string }[], k: LeagueKey) => k === "open" || countIn(cards, k) > 0;
/** 처음 나가는 리그: 선수가 가장 많은 리그 */
export const homeLeague = (cards: { cat: string }[]): LeagueKey => LEAGUES.filter((l) => l.key !== "open").map((l) => ({ key: l.key, n: countIn(cards, l.key) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0]?.key ?? "open";
