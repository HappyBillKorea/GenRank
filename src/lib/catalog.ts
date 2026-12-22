import "server-only";
import { cache } from "react";
import { FEATURED_NAMES } from "@/config/site";
import { cachedGet, latestRun, type LatestRun } from "@/lib/genrank/cache";
import type { Bucket } from "@/lib/genrank/budget";
import { CategoriesResponse } from "@/lib/genrank/schemas";

// 제품군 목록: GET /categories 한 번(주 1회)으로 받은 GenRank 카테고리 중 제품(products…) 갈래만 쓴다.
// 주소(/category/유모차)는 카테고리 한국어 이름에서 띄어쓰기를 뺀 것이다. 같은 이름이 둘 이상이면 브랜드가 많은 쪽이 이름 주소를 쓰고
// 나머지는 카테고리 key 를 주소로 쓴다.

export type CatalogEntry = {
  key: string;
  name: string;
  slug: string;
  level: number;
  parentKey: string | null;
  brands: number;
  questions: number;
};
export type Catalog = { entries: CatalogEntry[]; fetchedAt: string | null; stale: boolean; error: string | null };

export const normName = (s: string) => s.replace(/\s+/g, "").toLowerCase();

export function buildCatalog(raw: unknown): CatalogEntry[] {
  const p = CategoriesResponse.safeParse(raw);
  if (!p.success) return [];
  const rows = p.data.categories
    .filter((c) => (c.key === "products" || c.key.startsWith("products-")) && c.key !== "products" && c.name_ko && (c.brands ?? 0) > 0)
    .map((c) => ({
      key: c.key,
      name: c.name_ko!.trim(),
      slug: normName(c.name_ko!),
      level: c.level ?? 0,
      parentKey: c.parent_key ?? null,
      brands: c.brands ?? 0,
      questions: c.questions ?? 0,
    }));
  const best = new Map<string, CatalogEntry>();
  for (const r of rows) {
    const cur = best.get(r.slug);
    if (!cur || r.brands > cur.brands) best.set(r.slug, r);
  }
  return rows.map((r) => (best.get(r.slug) === r ? r : { ...r, slug: r.key })).sort((a, b) => a.name.localeCompare(b.name, "ko"));
}

/** 한 요청 안에서는 한 번만 읽는다. */
export const getCatalog = cache(async (allowFetch = false, bucket: Bucket = "visit", run?: LatestRun | null): Promise<Catalog> => {
  const r = await cachedGet("/categories", { limit: "1000" }, { allowFetch, bucket, purpose: "categories", run: run === undefined ? await latestRun() : run });
  if (r.kind === "ok") return { entries: buildCatalog(r.body), fetchedAt: r.fetchedAt.toISOString(), stale: r.stale, error: r.error ?? null };
  return { entries: [], fetchedAt: null, stale: false, error: r.kind === "missing" ? r.error : "GenRank 제품군 목록이 비어 있어요" };
});

export function findEntry(entries: CatalogEntry[], slugOrKey: string): CatalogEntry | null {
  let s = slugOrKey;
  try {
    s = decodeURIComponent(slugOrKey);
  } catch {
    /* 이미 풀린 값 */
  }
  const n = normName(s);
  return entries.find((e) => e.key === s) ?? entries.find((e) => normName(e.slug) === n) ?? entries.find((e) => normName(e.name) === n) ?? null;
}

// 사람들이 흔히 부르는 이름 → GenRank 제품군 이름(띄어쓰기 뺀 것). GenRank에 없는 제품군을 만들지 않고, 있는 제품군으로 안내만 한다.
// 이름의 한 부분과 같은 말(예: 유모차 → "유모차 및 카시트", 로봇청소기 → "청소기 및 로봇청소기")은 따로 적지 않아도 찾는다.
const ALIASES: Record<string, string> = {
  무선이어폰: "오디오및헤드폰",
  이어폰: "오디오및헤드폰",
  블루투스이어폰: "오디오및헤드폰",
  헤드셋: "오디오및헤드폰",
  안마의자: "마사지및리커버리기기",
  안마기: "마사지및리커버리기기",
  마사지기: "마사지및리커버리기기",
  전기면도기: "면도및그루밍",
  면도기: "면도및그루밍",
  에어컨: "공기청정기및냉난방가전",
  모니터: "tv및디스플레이",
  휴대폰: "스마트폰및태블릿",
  핸드폰: "스마트폰및태블릿",
};
const parts = (name: string) => normName(name).split(/및|,|·|\//).filter((x) => x.length >= 2);

export type Resolved = { entry: CatalogEntry; via: "exact" | "part" | "alias" };

/** 주소·입력한 이름으로 제품군 찾기: 같은 이름·key → 이름의 한 부분이 같은 제품군 → 흔히 부르는 이름 순. */
export function resolveEntry(entries: CatalogEntry[], slugOrKey: string): Resolved | null {
  const exact = findEntry(entries, slugOrKey);
  if (exact) return { entry: exact, via: "exact" };
  let s = slugOrKey;
  try {
    s = decodeURIComponent(slugOrKey);
  } catch {
    /* 이미 풀린 값 */
  }
  const n = normName(s);
  if (n.length < 2) return null;
  const part = entries.filter((e) => parts(e.name).includes(n)).sort((a, b) => a.level - b.level || b.brands - a.brands)[0];
  if (part) return { entry: part, via: "part" };
  const target = ALIASES[n];
  const alias = target ? entries.find((e) => normName(e.name) === target) : undefined;
  return alias ? { entry: alias, via: "alias" } : null;
}

/** 검색창에서 이 제품군을 찾게 해 줄 다른 이름(이름의 부분 + 흔히 부르는 이름) */
export function searchWords(e: CatalogEntry): string[] {
  const n = normName(e.name);
  return [...new Set([...parts(e.name), ...Object.keys(ALIASES).filter((k) => ALIASES[k] === n)])];
}

/** 화면에 먼저 보여 줄 제품군: 설정한 이름으로 resolveEntry 해서 찾는다(못 찾으면 건너뛴다). */
export function featuredEntries(entries: CatalogEntry[]): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const name of FEATURED_NAMES) {
    const hit = resolveEntry(entries, name)?.entry;
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out;
}

export const categoryPath = (e: Pick<CatalogEntry, "slug">) => `/category/${encodeURIComponent(e.slug)}`;
