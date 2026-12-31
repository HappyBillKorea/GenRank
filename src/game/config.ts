// 게임 이름은 여기 한 곳만 바꾸면 화면·메타 태그·공유 카드·앱 이름이 모두 바뀐다.
export const GAME_NAME = "랭크몬 감독";
export const TAGLINE = "브랜드 팀의 감독이 되는 게임";
/** 첫 화면에서 게임을 소개하는 한 줄 */
export const PITCH_LINE = "유니클로냐 무신사냐로 동료와 갈린 점심시간, 순위표 대신 AI가 브랜드를 보는 눈이 능력치가 된 선수들을 직접 지휘해 판가름하세요";
/** 검색 결과와 공유 카드의 제목과 설명 */
export const PAGE_TITLE = `${GAME_NAME} — AI 브랜드 순위가 선수 능력치가 되는 감독 게임`;
export const DESCRIPTION = "점심시간에 동료와 유니클로냐 무신사냐로 말이 갈린 30대 직장인을 위한 1분 판가름. ChatGPT·Gemini 등 AI가 추천하는 브랜드 순위를 축구 선수 능력치로 바꾼 감독 게임입니다. 데이터 출처: GenRank.com";
export const SOURCE = "출처: GenRank.com";
/** 결과 카드에 적는 주소 */
export const SITE_NAME = "wonkrw.com";
export const DISCLAIMER = "브랜드와 무관한 비공식 게임";

// ── 조정하는 값 ──
/** 처음 고를 수 있는 팀의 실제 카테고리 카드 수 */
export const MIN_START_CARDS = 8;
/** 뽑기 · 도감 · 상대로 나오는 팀의 실제 카드 수 */
export const MIN_TEAM_CARDS = 3;
/** 임대 영입 한도 */
export const MAX_LOANS = 2;
/** 경기 시간(초). 90분을 이 시간으로 압축한다. */
export const MATCH_SECONDS = 60;
export const COOLDOWN_SECONDS = 10;
export const MAX_SUBS = 3;
export const BENCH_SIZE = 5;
export const SQUAD_SIZE = 10;

export type Pos = "FW" | "MF" | "DF" | "GK";
export const POS_NAME: Record<Pos, string> = { FW: "공격수", MF: "미드필더", DF: "수비수", GK: "골키퍼" };
export const POS_SHORT: Record<Pos, string> = { FW: "공", MF: "미", DF: "수", GK: "골" };
/** 어느 포메이션이든 짤 수 있게 포지션마다 갖추는 최소 인원. 모자라면 유소년으로 채운다. */
export const SQUAD_MIN: Record<Pos, number> = { FW: 2, MF: 2, DF: 2, GK: 1 };
/** 유소년 기본 능력치의 가운데 값(번호에 따라 -2~+2) */
export const YOUTH_BASE = 50;
/** 유소년이 경기에서 쓰는 체력. 측정값이 아니라 카드에는 보여 주지 않는다. */
export const YOUTH_STAMINA = 60;

// ── 변수 능력치 ──
/** 패스가 최고가 되는 인용 출처(사이트) 수 */
export const SOURCES_FULL = 20;
/** 성장성을 견주는 주 간격 */
export const GROWTH_WEEKS = 4;
export type Trait = "all" | "special" | "chem";
export const TRAIT_NAME: Record<Trait, string> = { all: "올라운더", special: "스페셜리스트", chem: "케미 좋음" };
/** 경기 계산에서 변수 능력치와 특성이 미치는 크기. README 표와 같은 값이다. */
export const EFFECT = {
  /** 공격력 - 수비력 1점마다 득점 확률 */
  power: 0.007,
  /** 찬스 메이킹이 75보다 1 높을 때마다 득점 확률 */
  chance: 0.0025,
  /** 패스 평균이 75보다 1 높을 때마다 공격권 확률 */
  passShare: 0.006,
  /** 두 팀 패스 평균이 75보다 1 높을 때마다 공격 간격이 줄어드는 초 */
  passTempo: 0.03,
  /** 성장성이 70보다 10 높을 때마다 공격력·수비력 */
  growth: 1,
  /** 스페셜리스트가 슛할 때 득점 확률 */
  special: 0.04,
  /** 케미 좋은 선수의 공격력·수비력 */
  chem: 3,
  /** 올라운더의 체력 소모 배율 */
  allDrain: 0.75,
};

/**
 * 카테고리 → 포지션. 키 앞부분이 가장 길게 맞는 줄을 쓴다. 맞는 줄이 없으면 미드필더.
 * 키는 GenRank GET /categories 의 key 그대로다(2026-12-23 확인).
 */
export const POSITION_MAP: [prefix: string, pos: Pos][] = [
  // 외식 · 식품 · 쇼핑 · 패션 · 뷰티 · 주방 = 공격수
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
  ["products-home-cookware", "FW"],
  ["products-home-tableware", "FW"],
  ["products-home-coffee-machines", "FW"],
  ["products-home-appliances-small", "FW"],
  // 콘텐츠 · 여행 · 문화 · 소셜 = 미드필더
  ["content", "MF"],
  ["events", "MF"],
  ["places", "MF"],
  ["services-travel", "MF"],
  ["software-entertainment", "MF"],
  ["software-social", "MF"],
  // 금융 · 통신 · 자동차 · 렌탈과 큰 가전 = 수비수
  ["services-financial", "DF"],
  ["software-finance", "DF"],
  ["services-telecom", "DF"],
  ["services-auto", "DF"],
  ["products-vehicles", "DF"],
  ["services-rental", "DF"],
  ["products-home-appliances-major", "DF"],
  ["products-home-vacuums", "DF"],
  // 공공 · 물류 · 보안 · 전산 · 집 안 설비 등 인프라 성격 = 골키퍼
  ["orgs-government", "GK"],
  ["orgs-nonprofit", "GK"],
  ["services-logistics", "GK"],
  ["services-auto-ev-charging", "GK"],
  ["services-home-security", "GK"],
  ["services-hosting", "GK"],
  ["software-security", "GK"],
  ["software-productivity-storage", "GK"],
  ["software-lifestyle-search", "GK"],
  ["software-lifestyle-navigation", "GK"],
  ["products-electronics-smarthome", "GK"],
  ["products-electronics-networking", "GK"],
  ["products-home-air", "GK"],
  ["products-home-storage", "GK"],
  ["products-home-lighting", "GK"],
];
export function positionOf(key: string): Pos {
  let best: [string, Pos] | null = null;
  for (const m of POSITION_MAP) if ((key === m[0] || key.startsWith(m[0] + "-")) && m[0].length > (best?.[0].length ?? 0)) best = m;
  return best?.[1] ?? "MF";
}

/** 선수단을 만드는 카테고리와 그 상징 그림(public/art). 이름은 GenRank 응답의 name_ko 를 쓴다. */
export const CATEGORIES: { key: string; art: string }[] = [
  { key: "places-cafes", art: "places-cafes" },
  { key: "products-beauty-makeup", art: "software-ecommerce-shopping" },
  { key: "products-fashion-accessories", art: "products-fashion-bags" },
  { key: "products-fashion-activewear", art: "products-fashion-activewear" },
  { key: "products-fashion-bags", art: "products-fashion-bags" },
  { key: "products-fashion-casual", art: "products-fashion-shoes" },
  { key: "products-fashion-denim", art: "products-fashion-activewear" },
  { key: "products-fashion-eyewear", art: "content-gaming-mobile" },
  { key: "products-fashion-luggage", art: "products-fashion-bags" },
  { key: "products-fashion-outerwear", art: "products-fashion-shoes" },
  { key: "products-fashion-suits", art: "software-ecommerce-shopping" },
  { key: "products-fashion-underwear", art: "products-fashion-activewear" },
  { key: "products-home-cookware", art: "services-restaurant-brands" },
  { key: "products-home-tableware", art: "products-food-snacks" },
  { key: "services-restaurant-brands", art: "services-restaurant-brands" },
  { key: "software-ecommerce-shopping", art: "software-ecommerce-shopping" },
  { key: "orgs-brands", art: "services-financial-insurance" },
  { key: "products-baby-nursery", art: "places-entertainment" },
  { key: "products-baby-toys", art: "places-entertainment" },
  { key: "products-home-decor", art: "services-travel-booking" },
  { key: "products-sports-team", art: "products-fashion-shoes" },
  { key: "services-travel-booking", art: "services-travel-booking" },
  { key: "software-ai-assistants", art: "content-gaming-pc" },
  { key: "software-ai-image", art: "content-film-korean" },
  { key: "software-ai-meetings", art: "services-telecom-mobile" },
  { key: "software-ai-writing", art: "content-webtoons" },
  { key: "software-education-languages", art: "services-travel-airlines" },
  { key: "software-education-study", art: "content-webtoons" },
  { key: "software-entertainment-live", art: "content-film-korean" },
  { key: "software-entertainment-musicstreaming", art: "content-gaming-mobile" },
  { key: "software-entertainment-videostreaming", art: "software-entertainment-videostreaming" },
  { key: "software-lifestyle-translation", art: "services-travel-airlines" },
  { key: "products-home-appliances-major", art: "products-vehicles-ev" },
  { key: "services-financial-advisors", art: "services-financial-investing" },
  { key: "services-financial-banks", art: "services-financial-banks" },
  { key: "services-financial-insurance", art: "services-financial-insurance" },
  { key: "services-financial-loans", art: "services-financial-investing" },
  { key: "services-financial-payments", art: "services-financial-payments" },
  { key: "services-rental", art: "products-vehicles-cars" },
  { key: "services-telecom-mobile", art: "services-telecom-mobile" },
  { key: "software-finance-budgeting", art: "services-financial-payments" },
  { key: "software-finance-tax", art: "services-financial-banks" },
  { key: "orgs-government", art: "orgs-government" },
  { key: "products-electronics-smarthome", art: "services-home-security" },
  { key: "products-home-air", art: "services-auto-ev-charging" },
  { key: "products-home-storage", art: "services-logistics-courier" },
  { key: "services-hosting", art: "services-hosting" },
  { key: "services-logistics-courier", art: "services-logistics-courier" },
  { key: "software-lifestyle-search", art: "services-hosting" },
  { key: "software-security-spam", art: "services-home-security" },
];
/** 카테고리마다 받아 두는 순위(AI 언급 수를 한 번에 받을 수 있는 최대) */
export const TRACK_PER_CATEGORY = 50;

export type Rarity = "legend" | "epic" | "rare" | "common" | "youth";
export const RARITY_NAME: Record<Rarity, string> = { legend: "전설", epic: "영웅", rare: "희귀", common: "일반", youth: "유소년" };

/** 선수층 등급: 실제 카테고리 카드 수로 정한다 */
export type Depth = "elite" | "thick" | "mid" | "thin";
export const DEPTHS: Depth[] = ["elite", "thick", "mid", "thin"];
export const DEPTH_NAME: Record<Depth, string> = { elite: "초호화", thick: "두꺼움", mid: "보통", thin: "얇음" };
export const DEPTH_MIN: Record<Depth, number> = { elite: 8, thick: 6, mid: 4, thin: MIN_TEAM_CARDS };
/** 팀 뽑기 확률(%). 선수층이 두꺼울수록 드물다. */
export const TEAM_ODDS: Record<Depth, number> = { elite: 3, thick: 12, mid: 30, thin: 55 };

export const PULL_COST = 100;
export const DUPLICATE_COINS = 20;
export const LOAN_COST: Record<Rarity, number> = { legend: 150, epic: 100, rare: 60, common: 30, youth: 0 };
export const REWARD = { win: 100, draw: 40, loss: 20, perGoal: 10 };
export const DERBY_COINS = 30;

export const TIERS = ["브랜드리그", "시티리그", "내셔널리그", "챔피언스리그"];
/** 승부처: 우리 공격 직전에 고르는 순간. 경기 시계가 이 시각(초)을 지난 뒤 첫 우리 공격에 나온다. */
export const CLUTCH_AT = [13, 40];
/** 고르는 데 주는 실제 시간(초). 그동안 경기 시계는 CLUTCH_SLOW 배로 느려진다. 고르지 않으면 아무 효과도 없다. */
export const CLUTCH_SECONDS = 5;
export const CLUTCH_SLOW = 0.12;
/** 상대 약점을 공략하는 선발로 나가면 경기 내내 더해지는 득점 확률 */
export const PLAN_BONUS = 0.05;
/** 시즌 보스(전력이 가장 센 상대)를 처음 이겼을 때의 코인 */
export const BOSS_COINS = 100;
/** 오늘의 경기를 처음 마쳤을 때의 코인 */
/** 첫 화면에 적는 다시 올 이유 */
export const COME_BACK = "내일 오면 새 대진과 새 순위표가, 매주 새 측정이 나오면 달라진 선수 능력치가 기다려요";
export const DAILY_COINS = 50;
/** 이번 주 급상승 선수의 수와 임대 할인 배율 */
export const RISERS = 3;
export const RISER_PRICE = 0.5;
/** 한 시즌에 팀마다 치르는 경기 수 */
export const SEASON_GAMES = 10;
/** 8팀 가운데 이 순위까지 승격, 이 순위부터 강등 */
export const PROMOTE_TO = 2;
export const DEMOTE_FROM = 7;
/** 리그 등급별 상대 구간. 모든 팀을 센 순서로 세웠을 때 어디부터 어디까지에서 시즌 상대 7팀을 고르는지(0 = 가장 센 팀) */
export const RIVAL_WINDOW: [from: number, to: number][] = [[0.25, 0.75], [0.12, 0.5], [0.04, 0.3], [0, 0.12]];
