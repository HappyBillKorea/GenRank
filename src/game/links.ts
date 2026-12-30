// 자료마다 붙이는 주소. GenRank 쪽 주소 형식: /ko-kr/c/{부문 키}, /ko-kr/e/{브랜드 slug}, /ko-kr/q/{질문 slug}
import { teamsOf, type BrandTeam, type Snapshot } from "./stats";

const GENRANK = "https://www.genrank.com/ko-kr";
export const genrankCategory = (key: string) => `${GENRANK}/c/${encodeURIComponent(key)}`;
/** 브랜드 slug 를 받지 못했으면 null. 주소를 짐작해서 만들지 않는다. */
export const genrankBrand = (slug: string | null | undefined) => (slug ? `${GENRANK}/e/${encodeURIComponent(slug)}` : null);
export const genrankQuestion = (slug: string) => `${GENRANK}/q/${encodeURIComponent(slug)}`;

type Named = Pick<BrandTeam, "id" | "slug">;
const part = (t: Named) => encodeURIComponent(t.slug || t.id);
export const brandPath = (t: Named) => `/brand/${part(t)}`;
export const versusPath = (a: Named, b: Named) => `/versus/${part(a)}/${part(b)}`;
export const questionPath = (slug: string) => `/question/${encodeURIComponent(slug)}`;
export const categoryPath = (key: string) => `/category/${key}`;

/** 주소에 적힌 이름(slug 또는 id)으로 팀을 찾는다. */
export function findTeam(s: Snapshot, name: string): BrandTeam | null {
  let key = name;
  try {
    key = decodeURIComponent(name);
  } catch {
    /* 잘못 적힌 주소 */
  }
  const teams = teamsOf(s);
  return teams.get(key) ?? [...teams.values()].find((t) => t.slug === key) ?? null;
}
