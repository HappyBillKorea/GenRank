// GenRank.com 페이지 주소. 확인된 형식만 쓴다:
//   카테고리 https://www.genrank.com/ko-kr/c/{카테고리 key}
//   브랜드   https://www.genrank.com/ko-kr/e/{브랜드 slug}
// 질문 한 개짜리 페이지 주소 형식은 확인하지 못해서, 질문 근거는 그 질문별 결과가 실린 브랜드 페이지로 잇는다.
const BASE = "https://www.genrank.com/ko-kr";

export const genrankHome = `${BASE}`;
export const categoryPage = (key: string) => `${BASE}/c/${encodeURIComponent(key)}`;
export const brandPage = (slugOrId: string) => `${BASE}/e/${encodeURIComponent(slugOrId)}`;
export const methodologyPage = "https://www.genrank.com/methodology?hl=ko";

/** 측정 주 표시: "2026-12-20 주" (GenRank의 week_start: 그 주가 시작하는 일요일) */
export const weekLabel = (w: string | null) => (w ? `${w} 주 측정` : "측정 주 정보 없음");
