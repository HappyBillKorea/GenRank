// 게임 이름은 여기 한 곳만 바꾸면 화면·메타 태그·공유 카드·앱 이름이 모두 바뀐다.
export const GAME_NAME = "랭크몬 감독";
export const TAGLINE = "브랜드를 뽑아 감독이 되는 게임";
export const DESCRIPTION = "브랜드가 선수가 되는 감독 게임. 카드를 뽑아 팀을 짜고, 자동으로 진행되는 경기에 교체와 포메이션 변경으로 개입하세요. 선수 능력치는 GenRank.com 측정 자료로 매주 바뀝니다.";
export const SOURCE = "출처: GenRank.com";
export const DISCLAIMER = "브랜드와 무관한 비공식 게임";

export type Pos = "FW" | "MF" | "DF" | "GK";
export const POS_NAME: Record<Pos, string> = { FW: "공격수", MF: "미드필더", DF: "수비수", GK: "골키퍼" };
export const POS_SHORT: Record<Pos, string> = { FW: "공", MF: "미", DF: "수", GK: "골" };

/**
 * 카테고리 → 포지션. 키 앞부분이 가장 길게 맞는 줄을 쓴다. 맞는 줄이 없으면 미드필더.
 * 키는 GenRank GET /categories 의 key 그대로다(2026-12-23 확인).
 */
export const POSITION_MAP: [prefix: string, pos: Pos][] = [
  // 외식 · 쇼핑 · 패션 = 공격수
  ["services-restaurant", "FW"],
  ["services-food", "FW"],
  ["services-retail", "FW"],
  ["places-dining", "FW"],
  ["places-cafes", "FW"],
  ["places-shopping", "FW"],
  ["products-food", "FW"],
  ["products-fashion", "FW"],
  ["products-beauty", "FW"],
  ["software-ecommerce", "FW"],
  // 영화 · 게임 · 여행 · 문화 = 미드필더
  ["content", "MF"],
  ["events", "MF"],
  ["places", "MF"],
  ["services-travel", "MF"],
  ["software-entertainment", "MF"],
  // 은행 · 보험 · 통신 · 자동차 = 수비수
  ["services-financial", "DF"],
  ["services-telecom", "DF"],
  ["services-auto", "DF"],
  ["products-vehicles", "DF"],
  // 공공 · 인프라 = 골키퍼
  ["orgs-government", "GK"],
  ["orgs-nonprofit", "GK"],
  ["services-logistics", "GK"],
  ["services-auto-ev-charging", "GK"],
  ["services-home-security", "GK"],
  ["services-hosting", "GK"],
  ["software-security", "GK"],
];
export function positionOf(key: string): Pos {
  let best: [string, Pos] | null = null;
  for (const m of POSITION_MAP) if ((key === m[0] || key.startsWith(m[0] + "-")) && m[0].length > (best?.[0].length ?? 0)) best = m;
  return best?.[1] ?? "MF";
}

/** 선수단으로 쓰는 카테고리. 이름은 GenRank 응답의 name_ko 를 쓴다. 실존 인물(people) 카테고리는 쓰지 않는다. */
export const SQUAD_CATEGORIES = [
  "services-restaurant-brands", "places-cafes", "products-food-instant", "products-food-snacks", "software-ecommerce-shopping", "products-fashion-shoes", "products-fashion-activewear", "products-fashion-bags",
  "content-gaming-mobile", "content-gaming-pc", "content-film-korean", "content-webtoons", "software-entertainment-videostreaming", "services-travel-airlines", "services-travel-booking", "places-entertainment",
  "services-financial-banks", "services-financial-insurance", "services-financial-investing", "services-financial-payments", "services-telecom-mobile", "products-vehicles-cars", "products-vehicles-ev",
  "orgs-government", "services-logistics-courier", "services-auto-ev-charging", "services-home-security", "services-hosting",
];
/** 카테고리마다 뽑기에 나오는 상위 브랜드 수 */
export const POOL_PER_CATEGORY = 10;
/** 순위권에서 밀려난 내 선수를 따라가려고 함께 받아 두는 순위 */
export const TRACK_PER_CATEGORY = 50;

export type Rarity = "legend" | "epic" | "rare" | "common";
export const RARITIES: Rarity[] = ["legend", "epic", "rare", "common"];
export const RARITY_NAME: Record<Rarity, string> = { legend: "전설", epic: "영웅", rare: "희귀", common: "일반" };
/** 뽑기 확률(%) */
export const ODDS: Record<Rarity, number> = { legend: 3, epic: 12, rare: 30, common: 55 };

export const PULL_COST = 100;
export const DUPLICATE_COINS = 20;
export const REWARD = { win: 100, draw: 40, loss: 20, perGoal: 10 };

export const TIERS = ["동네리그", "시티리그", "내셔널리그", "챔피언스리그"];
/** 승격 포인트가 다 차면 승격, 강등 포인트가 다 차면 강등 */
export const PROMOTE_AT = 9;
export const DEMOTE_AT = 4;
/** 리그 등급별 상대 선수의 희귀도 비중(%). 위로 갈수록 상위 순위 브랜드가 많다. */
export const RIVAL_MIX: Record<Rarity, number>[] = [
  { legend: 2, epic: 8, rare: 30, common: 60 },
  { legend: 8, epic: 24, rare: 38, common: 30 },
  { legend: 22, epic: 38, rare: 28, common: 12 },
  { legend: 48, epic: 36, rare: 12, common: 4 },
];
export const RIVAL_NAMES = [
  ["골목 유나이티드", "공터 FC", "약수터 원더러스", "놀이터 시티"],
  ["중앙로 시티", "강변 유나이티드", "역전 FC", "신시가지 로버스"],
  ["대륙횡단 FC", "국도 원정대", "팔도 올스타", "한마루 유나이티드"],
  ["골든컵 FC", "블랙타이 유나이티드", "왕좌 시티", "피날레 FC"],
];
