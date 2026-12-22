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

/** 화면에 먼저 보여 줄 제품군: 설정한 이름과 같은 이름 → 이름을 포함하는 카테고리 순으로 찾는다. */
export function featuredEntries(entries: CatalogEntry[]): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const name of FEATURED_NAMES) {
    const n = normName(name);
    const exact = entries.find((e) => normName(e.name) === n);
    const partial = entries.filter((e) => normName(e.name).includes(n)).sort((a, b) => b.brands - a.brands)[0];
    const hit = exact ?? partial;
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out;
}

export const categoryPath = (e: Pick<CatalogEntry, "slug">) => `/category/${encodeURIComponent(e.slug)}`;
