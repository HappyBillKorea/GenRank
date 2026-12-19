import "server-only";
import { prisma } from "@/lib/db";
import { LIMITS } from "@/config/site";
import { Bucket, canSpend, getBudget } from "@/lib/genrank/budget";
import { genrankGet, GenRankNotFound, GenRankUnavailable } from "@/lib/genrank/client";
import { noteOverviewShape } from "@/lib/genrank/shape";
import { cleanWebsite, normalizeOverview, OverviewSummary, pickEntity, SearchEntity } from "@/lib/genrank/normalize";
import { categoryFamily, ensureCategoryView, getCategoryView, resolveKeyword } from "@/lib/categories";
import { isKeywordKey, keywordOf } from "@/lib/category-key";
import { compactName, findListedRank, rankChange, RankChange, Standing } from "@/lib/fun";

const DAY = 24 * 60 * 60 * 1000;

// ── 가게별 주간 순위 기록 (가게 이름+업종 기준). 다시 확인했을 때 지난 기록과 비교하는 데 쓴다. ──
/**
 * coverage: 순위를 확인한 범위(상위 몇 곳). null 이면 업체 조회로 전체를 확인한 것.
 * 같은 주에 이미 업체 조회로 확인한 기록이 있으면, 순위 목록만 본 기록으로 덮어쓰지 않는다.
 */
async function recordShopRank(r: { name: string; categoryKey: string; weekStart: string | null; rank: number | null; coverage: number | null }) {
  const nameKey = compactName(r.name);
  if (!r.weekStart || !nameKey || isKeywordKey(r.categoryKey)) return;
  const where = { nameKey_categoryKey_weekStart: { nameKey, categoryKey: r.categoryKey, weekStart: r.weekStart } };
  try {
    const cur = await prisma.shopRank.findUnique({ where });
    if (cur && cur.coverage == null && r.coverage != null) return;
    const data = { name: r.name, rank: r.rank, coverage: r.coverage };
    await prisma.shopRank.upsert({ where, create: { nameKey, categoryKey: r.categoryKey, weekStart: r.weekStart, ...data }, update: data });
  } catch (e) {
    // 기록은 부가 기능이다. 저장에 실패해도 확인 결과는 그대로 보여준다.
    console.error("[shop-rank] 기록 실패:", (e as Error).message);
  }
}

/**
 * 사장님 가게에 대해 지금까지 확인된 것(칭호의 근거)과, 지난 기록과 비교한 한 줄. 저장된 값만 읽는다(GenRank 호출 0건).
 * - standing 이 null 이면 근거가 되는 순위 자료가 없다는 뜻이다. 화면은 칭호를 붙이지 않는다.
 * - change 는 이번 주차보다 앞선 가장 최근 기록과 비교한다. 지난 기록이 없거나 비교할 수 없으면 null.
 */
export async function getShopStanding(d: {
  searchName: string; categoryKey: string; weekStart: string | null; stage: number; rank: number | null; entityFound: boolean | null;
}): Promise<{ standing: Standing | null; change: RankChange | null }> {
  const nameKey = compactName(d.searchName);
  const [cur, prev] = d.weekStart && nameKey
    ? await Promise.all([
        prisma.shopRank.findUnique({ where: { nameKey_categoryKey_weekStart: { nameKey, categoryKey: d.categoryKey, weekStart: d.weekStart } } }),
        prisma.shopRank.findFirst({ where: { nameKey, categoryKey: d.categoryKey, weekStart: { lt: d.weekStart } }, orderBy: { weekStart: "desc" } }),
      ])
    : [null, null];
  const rank = d.rank ?? cur?.rank ?? null;
  const standing: Standing | null =
    rank != null ? { rank, found: true, coverage: cur?.coverage ?? null }
    : d.stage === 2 ? { rank: null, found: !!d.entityFound, coverage: null }
    : cur ? { rank: null, found: null, coverage: cur.coverage }
    : null;
  return { standing, change: cur && prev ? rankChange(prev, cur) : null };
}

/**
 * 1단계 진단. 캐시된 업종이면 GenRank 호출 0건.
 * - 캐시가 없는 업종은 이때 1회 수집해 캐시에 넣는다(순위·질문·참고 사이트 3회 + 1위 가게 정보 1회).
 * - 가게 이름이 저장된 순위 목록에 그대로 있으면 그 순위를 함께 적어 둔다(호출 0건).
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
  const ranked = view?.source === "cache" ? view : null;
  const rank = ranked ? findListedRank(input.name, ranked.rankings) : null;
  const d = await prisma.diagnosis.create({
    data: {
      searchName: input.name,
      categoryKey: key,
      region: input.region || null,
      regionId: input.regionId || null,
      stage: 1,
      rank,
      topCompetitors: view?.top3 ?? [],
      weekStart: view?.weekStart ?? null,
    },
  });
  if (ranked) await recordShopRank({ name: input.name, categoryKey: key, weekStart: ranked.weekStart, rank, coverage: ranked.rankings.length });
  return d;
}

/**
 * 순위 자료 없이 만들어진 진단을, 그 사이 수집된 자료로 채운다. DB만 읽는다(GenRank 호출 0건).
 * 결과 화면을 다시 열면 자료가 들어온 만큼 보이게 하기 위한 것.
 */
export async function fillDiagnosisFromCache<T extends { id: string; searchName: string; categoryKey: string; rank: number | null; topCompetitors: unknown }>(d: T): Promise<T> {
  if (Array.isArray(d.topCompetitors) && d.topCompetitors.length > 0) return d;
  let key = d.categoryKey;
  if (isKeywordKey(key)) {
    key = (await resolveKeyword(keywordOf(key), null)).key ?? key;
    if (isKeywordKey(key)) return d;
  }
  const view = await getCategoryView(key);
  if (key === d.categoryKey && (!view || view.top3.length === 0)) return d;
  const ranked = view?.source === "cache" ? view : null;
  const rank = ranked ? findListedRank(d.searchName, ranked.rankings) : null;
  const data = {
    categoryKey: key,
    ...(view && view.top3.length > 0 ? { topCompetitors: view.top3, weekStart: view.weekStart } : {}),
    ...(ranked && d.rank == null ? { rank } : {}),
  };
  await prisma.diagnosis.update({ where: { id: d.id }, data });
  if (ranked) await recordShopRank({ name: d.searchName, categoryKey: key, weekStart: ranked.weekStart, rank: d.rank ?? rank, coverage: ranked.rankings.length });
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
        await noteOverviewShape(lookup.overview);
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
  // 업체 조회로 확인한 순위를 기록한다. 선택한 업종의 순위일 때만(상·하위 업종의 순위는 섞지 않는다),
  // 그리고 순위 목록에서 이미 확인한 순위를 "없음"으로 덮어쓰지 않는다.
  const exact = ov?.categoryRank?.key === d.categoryKey ? ov.categoryRank.rank : null;
  if (exact != null || (d.rank == null && (!lookup.entity || (ov && !ov.categoryRank))))
    await recordShopRank({ name: d.searchName, categoryKey: d.categoryKey, weekStart: d.weekStart, rank: exact, coverage: null });
  await prisma.diagnosis.update({
    where: { id: d.id },
    data: {
      stage: 2,
      entityFound: !!lookup.entity,
      entityId: lookup.entity?.id ?? null,
      rank: ov?.categoryRank?.rank ?? d.rank,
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
  /** 공개 정보에 적힌 홈페이지 주소 (없으면 null = 확인 안 됨) */
  website: string | null;
  regionNames: Record<string, string>;
};

/** 저장된 2단계 결과를 화면용으로 푼다. */
export async function getDetailView(d: { stage: number; entityFound: boolean | null; categoryKey: string; rawResponse: unknown }): Promise<DetailView | null> {
  if (d.stage !== 2) return null;
  const lookup = d.rawResponse as CachedLookup | null;
  if (!d.entityFound || !lookup?.entity) return { found: false, entityName: null, overview: null, trials4w: null, mentions4w: null, website: null, regionNames: {} };
  const ov = lookup.overview ? normalizeOverview(lookup.overview, d.categoryKey, await categoryFamily(d.categoryKey)) : null;
  const ids = (ov?.regionRanks ?? []).map((r) => r.regionId).filter((x): x is string => !!x);
  const regions = ids.length ? await prisma.region.findMany({ where: { id: { in: ids } } }) : [];
  return {
    found: true,
    entityName: lookup.entity.name,
    overview: ov,
    trials4w: ov?.trials4w ?? lookup.entity.score_summary?.trials_4w ?? null,
    mentions4w: ov?.mentions4w ?? lookup.entity.score_summary?.mentions_4w ?? null,
    website: ov?.website ?? cleanWebsite(lookup.entity.website),
    regionNames: Object.fromEntries(regions.map((r) => [r.id, r.nameKo])),
  };
}
