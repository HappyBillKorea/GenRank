// 소상공인 주요 카테고리 초기 목록.
// keyword 로 GenRank /categories 를 검색해 category key 를 확정한 뒤 매주 프리페치한다.
// 운영 중 추가/제외는 관리자 화면(/admin/operations)에서 한다.
export const INITIAL_PREFETCH_KEYWORDS: string[] = [
  "미용실",
  "음식점",
  "카페",
  "학원",
  "치과",
  "네일",
  "헬스장",
];

export const REGIONS: string[] = [
  "서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종",
  "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주",
];
