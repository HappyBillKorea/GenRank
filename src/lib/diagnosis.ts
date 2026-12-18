import "server-only";
import { prisma } from "@/lib/db";
import { LIMITS } from "@/config/site";
import { Bucket, canSpend, getBudget } from "@/lib/genrank/budget";
import { genrankGet, GenRankNotFound, GenRankUnavailable } from "@/lib/genrank/client";
import { normalizeOverview, OverviewSummary, pickEntity, SearchEntity } from "@/lib/genrank/normalize";
import { categoryFamily, ensureCategoryView, getCategoryView, resolveKeyword } from "@/lib/categories";
import { isKeywordKey, keywordOf } from "@/lib/category-key";

const DAY = 24 * 60 * 60 * 1000;

/**
 * 1단계 진단. 캐시된 업종이면 GenRank 호출 0건.
 * - 캐시가 없는 업종은 이때 1회 수집해 캐시에 넣는다(순위·질문·참고 사이트 3회 호출).
 * - 목록에서 고르지 못한 업종(kw:이름)은 카테고리로 먼저 맞춰 본다.
 * - 수집하지 못해도 진단 기록은 남긴다. 결과 화면이 "자료 준비 중"으로 안내하고 신청은 받는다.
 * @returns 존재하지 않는 업종 key 이면 null
 */
export async function createDiagnosis(input: { name: string; categoryKey: string; region?: string | null; regionId?: string | null; bucket?: Bucket }) {
  const bucket = input.bucket ?? "user";
  let key = input.categoryKey;
  if (isKeywordKey(key)) {
    const kw = keywordOf(key);
    if (!kw) return null;
    key = (await resolveKeyword(kw, bucket)).key ?? key;
  }
  const view = isKeywordKey(key) ? null : await ensureCategoryView(key, bucket);
  if (!view && !isKeywordKey(key)) return null;
  return prisma.diagnosis.create({
    data: {
      searchName: input.name,
      categoryKey: key,
      region: input.region || null,
      regionId: input.regionId || null,
      stage: 1,
      topCompetitors: view?.top3 ?? [],
      weekStart: view?.weekStart ?? null,
    },
  });
}

/**
 * 순위 자료 없이 만들어진 진단을, 그 사이 수집된 자료로 채운다. DB만 읽는다(GenRank 호출 0건).
 * 결과 화면을 다시 열면 자료가 들어온 만큼 보이게 하기 위한 것.
 */
export async function fillDiagnosisFromCache<T extends { id: string; categoryKey: string; topCompetitors: unknown }>(d: T): Promise<T> {
  if (Array.isArray(d.topCompetitors) && d.topCompetitors.length > 0) return d;
  let key = d.categoryKey;
  if (isKeywordKey(key)) {
    key = (await resolveKeyword(keywordOf(key), null)).key ?? key;
    if (isKeywordKey(key)) return d;
  }
  const view = await getCategoryView(key);
  if (key === d.categoryKey && (!view || view.top3.length === 0)) return d;
  const data = { categoryKey: key, ...(view && view.top3.length > 0 ? { topCompetitors: view.top3, weekStart: view.weekStart } : {}) };
  await prisma.diagnosis.update({ where: { id: d.id }, data });
  return { ...d, ...data };
}

type CachedLookup = { search: unknown; entity: SearchEntity | null; overview: unknown | null };

export type DetailOutcome = "done" | "deferred";

/**
 * 2단계 상세: 업체 검색(+overview). 상호+카테고리(+지역) 조합으로 7일 캐시.
 * 예산 소진·429 시에는 재시도 없이 "deferred" 를 돌려주고, 호출부는 신청 안내로 연결한다.
 */
export async function runDetail(diagnosisId: string, bucket: Bucket = "user"): Promise<DetailOutcome> {
  const d = await prisma.diagnosis.findUnique({ where: { id: diagnosisId } });
  if (!d) throw new Error("diagnosis not found");
  if (d.stage === 2) return "done";

  const searchKey = ["ko", d.categoryKey, d.regionId ?? "", d.searchName.replace(/\s+/g, "").toLowerCase()].join("|");
  const family = await categoryFamily(d.categoryKey);
  const cached = await prisma.entitySearchCache.findUnique({ where: { searchKey } });
  let lookup: CachedLookup | null =
    cached && Date.now() - cached.fetchedAt.getTime() < LIMITS.entityCacheDays * DAY ? (cached.result as CachedLookup) : null;

  try {
    if (!lookup) {
      if (!canSpend(await getBudget(), bucket, 2)) return "deferred";
      const search = await genrankGet(
        "/entities/search",
        { q: d.searchName.slice(0, 100), region_id: d.regionId ?? undefined, limit: "10" },
        { bucket, purpose: "entity_search" },
      );
      lookup = { search, entity: pickEntity(search, d.searchName, family), overview: null };
    }
    if (lookup.entity && !lookup.overview) {
      try {
        lookup.overview = await genrankGet(`/entities/${encodeURIComponent(lookup.entity.id)}/overview`, {}, { bucket, purpose: "entity_overview" });
      } catch (e) {
        // overview 를 못 받아도 검색 결과의 4주 요약(score_summary)으로 결과를 보여준다.
        if (!(e instanceof GenRankUnavailable) && !(e instanceof GenRankNotFound)) throw e;
      }
    }
  } catch (e) {
    if (e instanceof GenRankUnavailable) return "deferred";
    throw e;
  }

  await prisma.entitySearchCache.upsert({
    where: { searchKey },
    create: { searchKey, result: lookup as object },
    update: cached && cached.result && (cached.result as CachedLookup).overview === lookup.overview ? {} : { result: lookup as object, fetchedAt: new Date() },
  });

  const ov = lookup.overview ? normalizeOverview(lookup.overview, d.categoryKey, family) : null;
  await prisma.diagnosis.update({
    where: { id: d.id },
    data: {
      stage: 2,
      entityFound: !!lookup.entity,
      entityId: lookup.entity?.id ?? null,
      rank: ov?.categoryRank?.rank ?? null,
      mentionRate4w: ov?.inclusionRate4w ?? lookup.entity?.score_summary?.inclusion_rate_4w ?? null,
      rawResponse: lookup as object,
    },
  });
  return "done";
}

export type DetailView = {
  found: boolean;
  entityName: string | null;
  overview: OverviewSummary | null;
  trials4w: number | null;
  mentions4w: number | null;
  regionNames: Record<string, string>;
};

/** 저장된 2단계 결과를 화면용으로 푼다. */
export async function getDetailView(d: { stage: number; entityFound: boolean | null; categoryKey: string; rawResponse: unknown }): Promise<DetailView | null> {
  if (d.stage !== 2) return null;
  const lookup = d.rawResponse as CachedLookup | null;
  if (!d.entityFound || !lookup?.entity) return { found: false, entityName: null, overview: null, trials4w: null, mentions4w: null, regionNames: {} };
  const ov = lookup.overview ? normalizeOverview(lookup.overview, d.categoryKey, await categoryFamily(d.categoryKey)) : null;
  const ids = (ov?.regionRanks ?? []).map((r) => r.regionId).filter((x): x is string => !!x);
  const regions = ids.length ? await prisma.region.findMany({ where: { id: { in: ids } } }) : [];
  return {
    found: true,
    entityName: lookup.entity.name,
    overview: ov,
    trials4w: ov?.trials4w ?? lookup.entity.score_summary?.trials_4w ?? null,
    mentions4w: ov?.mentions4w ?? lookup.entity.score_summary?.mentions_4w ?? null,
    regionNames: Object.fromEntries(regions.map((r) => [r.id, r.nameKo])),
  };
}
