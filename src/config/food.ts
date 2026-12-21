// 단골집 지도의 카테고리. 식당·음식 10가지뿐이다(화면에는 이 순서로 보여 준다. "그 외"는 두지 않는다).
// 서버·클라이언트 공용(DB·API 접근 없음).
//
// ── GenRank 카테고리와 맞추는 표 ──
// 우리 카테고리는 사람들이 음식점을 부르는 말이고, GenRank 카테고리는 GenRank가 순위를 내는 단위다. 둘은 다르다.
// - genrank: 이 카테고리의 AI 전국 순위를 가져올 GenRank 카테고리 key. 맞는 것이 없으면 null.
//   null 인 카테고리는 순위를 보여 주지 않는다(가게 이름 검색으로 "AI가 아는 집인지"만 알려 준다). 순위를 지어내지 않는다.
// - broader: 딱 맞는 GenRank 카테고리가 없어 더 넓은 분류에 맞춘 경우(국밥·해장 → 한식당).
//   순위를 적을 때는 늘 GenRank 카테고리 이름으로 적는다("한식당 전국 3위"). 우리 이름으로 바꿔 적지 않는다.
// GenRank 카테고리 이름은 2026-12-21 GenRank 카테고리 목록(GET /categories)에서 확인한 것이다.
export type FoodCategory = {
  /** 저장하는 값 */
  key: string;
  /** 화면에 보이는 이름 */
  name: string;
  /** 문장에 넣는 말: "AI가 모르는 치킨집" */
  noun: string;
  genrank: string | null;
  /** GenRank 카테고리 이름(목록을 아직 못 받았을 때만 쓴다. 받은 뒤에는 저장된 이름을 쓴다) */
  genrankName: string | null;
  broader?: boolean;
};

export const FOOD_CATEGORIES: FoodCategory[] = [
  { key: "food-korean", name: "한식", noun: "한식집", genrank: "places-dining-korean", genrankName: "한식당" },
  { key: "food-grill", name: "고기·구이", noun: "고깃집", genrank: null, genrankName: null },
  { key: "food-chicken", name: "치킨", noun: "치킨집", genrank: null, genrankName: null },
  { key: "food-chinese", name: "중식", noun: "중국집", genrank: "places-dining-chinese", genrankName: "중식당" },
  { key: "food-japanese", name: "일식·초밥", noun: "일식집", genrank: "places-dining-japanese", genrankName: "일식당" },
  { key: "food-western", name: "양식·파스타", noun: "양식집", genrank: "places-dining-western", genrankName: "양식당" },
  { key: "food-bunsik", name: "분식", noun: "분식집", genrank: null, genrankName: null },
  { key: "food-cafe", name: "카페·디저트", noun: "카페", genrank: "places-cafes", genrankName: "카페 및 베이커리" },
  { key: "food-bar", name: "술집·포차", noun: "술집", genrank: null, genrankName: null },
  { key: "food-gukbap", name: "국밥·해장", noun: "국밥집", genrank: "places-dining-korean", genrankName: "한식당", broader: true },
];

export const FOOD_KEYS: string[] = FOOD_CATEGORIES.map((c) => c.key);
const BY_KEY = new Map(FOOD_CATEGORIES.map((c) => [c.key, c]));

/** 우리 카테고리. 10가지에 없는 값이면 null (그 값으로는 단골집을 올릴 수 없다) */
export const foodCategory = (key: string | null | undefined): FoodCategory | null => (key ? (BY_KEY.get(key) ?? null) : null);

/** 매주 순위를 받아 두는 GenRank 카테고리 (표에 적힌 것만, 겹치는 것은 한 번) */
export const FOOD_GENRANK_KEYS: string[] = [...new Set(FOOD_CATEGORIES.map((c) => c.genrank).filter((k): k is string => !!k))];

/**
 * GenRank가 음식 쪽으로 분류하는 카테고리인지 (식당·카페·외식 프랜차이즈·음식 배달·식품).
 * 가게 이름 검색에서 나온 가게가 음식점이 아닌 것(미용실·학원 등)을 가려내는 데 쓴다.
 */
const FOOD_GENRANK_PREFIXES = ["places-dining", "places-cafes", "services-restaurant", "services-food", "products-food"];
export const isFoodGenrankKey = (key: string) => FOOD_GENRANK_PREFIXES.some((p) => key === p || key.startsWith(`${p}-`));

/**
 * 음식점이 아닌 가게 이름을 가려내는 말. 가게 이름이 이 말로 끝나면(뒤에 "○○점"이 붙어도) 받지 않는다.
 * 음식점 이름에도 쓰이는 말(화원·은행·서점·주유소·마트·호텔 등)은 넣지 않았다.
 * 이름 중간에만 들어간 경우("학원앞분식", "세탁소옆집")는 음식점일 수 있어 막지 않는다.
 */
export const NON_FOOD_ENDINGS = [
  "미용실", "머리방", "헤어", "헤어샵", "헤어살롱", "바버샵", "이발소", "네일", "네일샵", "네일아트", "속눈썹", "왁싱", "피부관리", "에스테틱",
  "피부과", "성형외과", "치과", "한의원", "의원", "병원", "약국", "학원", "교습소", "공부방", "어린이집", "유치원",
  "헬스", "헬스장", "휘트니스", "피트니스", "필라테스", "요가", "태권도", "체육관", "세탁소", "빨래방", "부동산", "공인중개사", "공인중개사사무소",
  "안경", "안경원", "안경점", "꽃집", "카센터", "정비소", "세차장", "모텔", "피시방", "pc방", "당구장", "노래방", "인테리어", "철물점",
];

/** 위 목록 가운데 가르치는 곳. 앞에 음식 말이 붙어도("커피학원", "제과학원") 음식점이 아니다. */
export const SCHOOL_ENDINGS = ["학원", "교습소", "공부방", "어린이집", "유치원"];

/**
 * 이름에 이 말이 함께 들어 있으면 음식점으로 본다("카페 병원", "학원앞분식 본점"). 위 목록에 걸려도 막지 않는다.
 * 음식점을 잘못 막는 일을 줄이려는 것이다.
 */
export const FOOD_NAME_WORDS = [
  "식당", "밥", "분식", "국수", "냉면", "국밥", "해장", "찌개", "구이", "갈비", "고기", "삼겹", "곱창", "족발", "보쌈", "치킨", "통닭", "닭",
  "횟집", "초밥", "스시", "돈까스", "돈가스", "라멘", "우동", "반점", "짬뽕", "짜장", "마라", "파스타", "피자", "버거", "스테이크", "브런치",
  "떡볶이", "순대", "만두", "카페", "커피", "빵", "베이커리", "제과", "디저트", "케이크", "포차", "주점", "술집", "호프", "맥주", "막걸리", "이자카야", "맛집",
];

// ── 조사 ──
/** 마지막 글자의 받침 번호(0 = 받침 없음, 8 = ㄹ). 한글이 아니면 0 */
function batchim(word: string): number {
  const code = word.charCodeAt(word.length - 1);
  return code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 : 0;
}
/** "치킨집을" / "카페를" */
export const eul = (word: string) => `${word}${batchim(word) ? "을" : "를"}`;
/** "치킨집이" / "카페가" */
export const iga = (word: string) => `${word}${batchim(word) ? "이" : "가"}`;
/** "치킨집이에요" / "카페예요" */
export const ieyo = (word: string) => `${word}${batchim(word) ? "이에요" : "예요"}`;
/** "치킨은" / "카페·디저트는". quote 를 주면 낱말을 따옴표로 감싼다: ‘모의살롱’은 */
export const eun = (word: string, quote = false) => `${quote ? `‘${word}’` : word}${batchim(word) ? "은" : "는"}`;
/** "한식당으로" / "미용실로" / "카페로" (따옴표로 감싼다) */
export const euro = (word: string) => `‘${word}’${batchim(word) && batchim(word) !== 8 ? "으로" : "로"}`;
