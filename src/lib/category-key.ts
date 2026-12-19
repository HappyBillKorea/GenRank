// 업종 선택값. 서버·클라이언트 공용(DB·API 접근 없음).
//
// 업종 목록을 아직 못 받아 왔거나 목록에서 찾지 못한 업종은 "kw:<입력한 이름>" 형태로 다룬다.
// 이 값은 폼을 제출할 때 서버가 GenRank 카테고리로 한 번 맞춰 본다.
export const KEYWORD_PREFIX = "kw:";

export const isKeywordKey = (key: string) => key.startsWith(KEYWORD_PREFIX);
export const keywordOf = (key: string) => key.slice(KEYWORD_PREFIX.length).trim();

export type CategoryOption = { key: string; name: string; path: string; top3: string[]; weekStart: string | null };

/** 순위 자료가 아직 없는 업종 선택지 */
export function keywordOption(name: string): CategoryOption {
  const n = name.trim().slice(0, 40);
  return { key: KEYWORD_PREFIX + n, name: n, path: n, top3: [], weekStart: null };
}

/**
 * 업종 이름으로 카테고리를 고른다: 같은 이름 → 그 이름으로 시작 → 이름을 포함. 같은 조건이면 업체 수가 많은 쪽.
 * ("카페"는 "스터디카페 및 독서실"보다 "카페 및 베이커리"에 연결된다.)
 */
export function pickCategoryByName<T extends { nameKo: string; brands: number }>(keyword: string, cats: T[]): T | null {
  const kw = keyword.trim();
  if (!kw) return null;
  const rank = (c: T) => (c.nameKo === kw ? 0 : c.nameKo.startsWith(kw) ? 1 : c.nameKo.includes(kw) ? 2 : 3);
  return cats.filter((c) => rank(c) < 3).sort((a, b) => rank(a) - rank(b) || b.brands - a.brands)[0] ?? null;
}
