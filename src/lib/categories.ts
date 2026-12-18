import "server-only";
import { prisma } from "@/lib/db";
import { INITIAL_PREFETCH_KEYWORDS } from "@/config/categories";
import { LIMITS } from "@/config/site";
import { Bucket, canSpend, getBudget } from "@/lib/genrank/budget";
import { genrankGet, GenRankNotFound, GenRankUnavailable } from "@/lib/genrank/client";
import {
  CategoriesResponse, CitationSummary, normalizeCitations, normalizeQuestions, normalizeRankings,
  QuestionRow, RankingRow, RegionsResponse,
} from "@/lib/genrank/normalize";

const DAY = 24 * 60 * 60 * 1000;

async function getState<T>(key: string): Promise<T | null> {
  const row = await prisma.appState.findUnique({ where: { key } });
  return (row?.value as T) ?? null;
}
async function setState(key: string, value: unknown) {
  await prisma.appState.upsert({ where: { key }, create: { key, value: value as object }, update: { value: value as object } });
}

// ── 카테고리 목록: GET /categories 1회로 전체(상위 3곳 포함) 동기화 ──
export async function syncCategoryList(bucket: Bucket): Promise<number> {
  let offset = 0, count = 0;
  for (;;) {
    const raw = await genrankGet("/categories", { limit: "1000", offset: String(offset) }, { bucket, purpose: "category_list" });
    const parsed = CategoriesResponse.extend({ total: CategoriesResponse.shape.categories.element.shape.level }).parse(raw);
    for (const c of parsed.categories) {
      const data = {
        nameKo: c.name_ko || c.key,
        level: c.level ?? 0,
        parentKey: c.parent_key ?? null,
        brands: c.brands ?? 0,
        questions: c.questions ?? 0,
        leaders: (c.leaders ?? []).map((l) => ({ name: l.name })),
        syncedAt: new Date(),
      };
      await prisma.category.upsert({ where: { key: c.key }, create: { key: c.key, ...data }, update: data });
    }
    count += parsed.categories.length;
    offset += parsed.categories.length;
    if (parsed.categories.length === 0 || offset >= (parsed.total ?? 0)) break;
  }
  await setState("categories_synced_at", new Date().toISOString());
  return count;
}

export async function syncRegions(bucket: Bucket): Promise<number> {
  const raw = await genrankGet("/regions", {}, { bucket, purpose: "region_list" });
  const parsed = RegionsResponse.parse(raw);
  for (const r of parsed.regions) {
    const data = { slug: r.slug, level: r.level, parentId: r.parent_id ?? null, nameKo: r.name_ko || r.slug, syncedAt: new Date() };
    await prisma.region.upsert({ where: { id: r.id }, create: { id: r.id, ...data }, update: data });
  }
  await setState("regions_synced_at", new Date().toISOString());
  return parsed.regions.length;
}

/** 초기 프리페치 키워드를 동기화된 카테고리 이름과 맞춰 프리페치 대상으로 표시한다(최초 1회). */
export async function seedPrefetchTargets(bucket: Bucket): Promise<string[]> {
  if (await getState<boolean>("prefetch_seeded")) return [];
  const unresolved: string[] = [];
  for (const kw of INITIAL_PREFETCH_KEYWORDS) {
    const local =
      (await prisma.category.findFirst({ where: { nameKo: kw }, orderBy: { brands: "desc" } })) ??
      (await prisma.category.findFirst({ where: { nameKo: { contains: kw } }, orderBy: { brands: "desc" } }));
    let key = local?.key;
    if (!key) {
      // 이름으로 못 찾으면 GenRank 카테고리 검색(질문 문구 매치 포함)으로 1회 확인한다.
      try {
        const raw = await genrankGet("/categories", { q: kw, limit: "10" }, { bucket, purpose: `category_search:${kw}` });
        const order = ["exact", "name", "question"];
        const best = CategoriesResponse.parse(raw).categories
          .filter((c) => c.match)
          .sort((a, b) => order.indexOf(a.match!.kind) - order.indexOf(b.match!.kind) || (b.match!.score ?? 0) - (a.match!.score ?? 0))[0];
        key = best?.key;
      } catch (e) {
        if (!(e instanceof GenRankUnavailable) && !(e instanceof GenRankNotFound)) throw e;
      }
    }
    if (key && (await prisma.category.findUnique({ where: { key } }))) await prisma.category.update({ where: { key }, data: { prefetch: true } });
    else unresolved.push(kw);
  }
  await setState("prefetch_seeded", true);
  await setState("prefetch_unresolved", unresolved);
  return unresolved;
}

// ── 카테고리 캐시: rankings / questions / citations (3회 호출) ──
export async function fetchCategoryCache(key: string, bucket: Bucket): Promise<void> {
  if (!canSpend(await getBudget(), bucket, 3)) throw new GenRankUnavailable("budget");
  const enc = encodeURIComponent(key);
  const rankings = await genrankGet(`/categories/${enc}/rankings`, { limit: "20" }, { bucket, purpose: `category_rankings:${key}` });
  const optional = async (path: string, params: Record<string, string>, purpose: string) => {
    try {
      return await genrankGet(path, params, { bucket, purpose });
    } catch (e) {
      if (e instanceof GenRankNotFound) return {};
      throw e;
    }
  };
  const questions = await optional(`/categories/${enc}/questions`, { limit: "50" }, `category_questions:${key}`);
  const citations = await optional(`/categories/${enc}/citations`, { limit: "10", urls: "0" }, `category_citations:${key}`);
  const weekStart = normalizeRankings(rankings).weekStart ?? normalizeCitations(citations).weekStart;
  const data = { rankings: rankings as object, questions: questions as object, citations: citations as object, weekStart, fetchedAt: new Date() };
  await prisma.categoryCache.upsert({ where: { categoryKey: key }, create: { categoryKey: key, ...data }, update: data });
}

export type CategoryView = {
  key: string;
  name: string;
  /** cache: 주간 캐시, leaders: 카테고리 목록의 상위 3곳만 있음 */
  source: "cache" | "leaders";
  weekStart: string | null;
  top3: { rank: number; name: string }[];
  rankings: RankingRow[];
  questions: QuestionRow[];
  citations: CitationSummary;
};

/** 화면용 카테고리 데이터. 항상 DB(캐시)에서만 읽는다. GenRank 호출 0건. */
export async function getCategoryView(key: string): Promise<CategoryView | null> {
  const [cat, cache] = await Promise.all([
    prisma.category.findUnique({ where: { key } }),
    prisma.categoryCache.findUnique({ where: { categoryKey: key } }),
  ]);
  if (!cat && !cache) return null;
  const name = cat?.nameKo ?? key;
  if (cache) {
    const r = normalizeRankings(cache.rankings);
    const citations = normalizeCitations(cache.citations);
    if (r.rows.length > 0)
      return {
        key, name, source: "cache", weekStart: cache.weekStart ?? r.weekStart,
        top3: r.rows.slice(0, 3).map((x) => ({ rank: x.rank, name: x.name })),
        rankings: r.rows, questions: normalizeQuestions(cache.questions), citations,
      };
  }
  const leaders = ((cat?.leaders as { name: string }[] | null) ?? []).slice(0, 3);
  return {
    key, name, source: "leaders", weekStart: null,
    top3: leaders.map((l, i) => ({ rank: i + 1, name: l.name })),
    rankings: [], questions: [], citations: { weekStart: null, types: [], domains: [] },
  };
}

/** 캐시에 없는 카테고리는 이때 1회 수집한다. 예산 소진/429 등으로 못 가져오면 있는 데이터로 대체한다. */
export async function ensureCategoryView(key: string, bucket: Bucket): Promise<CategoryView | null> {
  const cached = await prisma.categoryCache.findUnique({ where: { categoryKey: key }, select: { categoryKey: true } });
  if (!cached && (await prisma.category.findUnique({ where: { key } }))) {
    try {
      await fetchCategoryCache(key, bucket);
    } catch (e) {
      if (!(e instanceof GenRankUnavailable) && !(e instanceof GenRankNotFound)) throw e;
    }
  }
  return getCategoryView(key);
}

/** 선택 업종 + 하위 + 상위 카테고리 key 집합 (업체의 소속 카테고리 대조용) */
export async function categoryFamily(key: string): Promise<Set<string>> {
  const all = await prisma.category.findMany({ select: { key: true, parentKey: true } });
  const parent = new Map(all.map((c) => [c.key, c.parentKey]));
  const fam = new Set<string>([key]);
  for (let p = parent.get(key); p && !fam.has(p); p = parent.get(p)) fam.add(p);
  let grew = true;
  const down = new Set<string>([key]);
  while (grew) {
    grew = false;
    for (const c of all) if (c.parentKey && down.has(c.parentKey) && !down.has(c.key)) { down.add(c.key); grew = true; }
  }
  for (const k of down) fam.add(k);
  return fam;
}

export type CategoryOption = { key: string; name: string; path: string; top3: string[]; weekStart: string | null };

/** 업종 선택지에 상위 3곳(주간 캐시 우선, 없으면 카테고리 목록의 leaders)을 붙인다. GenRank 호출 0건. */
async function toOptions(rows: { key: string; nameKo: string; parentKey: string | null; leaders: unknown }[]): Promise<CategoryOption[]> {
  const [parents, caches] = await Promise.all([
    prisma.category.findMany({ where: { key: { in: rows.map((r) => r.parentKey).filter((k): k is string => !!k) } } }),
    prisma.categoryCache.findMany({ where: { categoryKey: { in: rows.map((r) => r.key) } } }),
  ]);
  const pname = new Map(parents.map((p) => [p.key, p.nameKo]));
  const cache = new Map(caches.map((c) => [c.categoryKey, c]));
  return rows.map((r) => {
    const c = cache.get(r.key);
    const ranked = c ? normalizeRankings(c.rankings) : null;
    const parent = r.parentKey ? pname.get(r.parentKey) : null;
    return {
      key: r.key,
      name: r.nameKo,
      path: parent ? `${parent} › ${r.nameKo}` : r.nameKo,
      top3: ranked && ranked.rows.length > 0
        ? ranked.rows.slice(0, 3).map((x) => x.name)
        : ((r.leaders as { name: string }[] | null) ?? []).slice(0, 3).map((l) => l.name),
      weekStart: ranked && ranked.rows.length > 0 ? (c!.weekStart ?? ranked.weekStart) : null,
    };
  });
}

/** 업종 검색: 동기화된 카테고리 목록(DB)에서만 찾는다. 검색어가 없으면 프리페치 대상 업종. */
export async function searchCategoryOptions(q: string): Promise<CategoryOption[]> {
  const term = q.trim();
  const where = term
    ? { brands: { gt: 0 }, OR: [{ nameKo: { contains: term, mode: "insensitive" as const } }, { key: { contains: term.toLowerCase() } }] }
    : { prefetch: true };
  const rows = await prisma.category.findMany({ where, orderBy: [{ prefetch: "desc" }, { brands: "desc" }, { key: "asc" }], take: 12 });
  return toOptions(rows);
}

export async function getCategoryOption(key: string): Promise<CategoryOption | null> {
  const row = await prisma.category.findUnique({ where: { key } });
  return row ? (await toOptions([row]))[0] : null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 프리페치 배치. 매일 1회 실행하면(크론) 하루 배치 예산(약 15건) 안에서
 * 가장 오래된 카테고리부터 갱신해, 각 카테고리가 주 1회 새로고침된다.
 */
export async function runPrefetchBatch(opts: { bucket?: Bucket; force?: boolean; pauseMs?: number } = {}) {
  const bucket = opts.bucket ?? "batch";
  const pause = opts.pauseMs ?? 7000; // 분당 10회 제한을 넘지 않게 간격을 둔다
  const log: string[] = [];
  const stale = (iso: string | null) => !iso || Date.now() - new Date(iso).getTime() > LIMITS.categoryCacheDays * DAY;
  try {
    if (opts.force || stale(await getState<string>("categories_synced_at"))) {
      log.push(`카테고리 목록 동기화: ${await syncCategoryList(bucket)}개`);
      await sleep(pause);
    }
    const unresolved = await seedPrefetchTargets(bucket);
    if (unresolved.length) log.push(`카테고리를 찾지 못한 키워드: ${unresolved.join(", ")}`);
    if (opts.force || stale(await getState<string>("regions_synced_at"))) {
      log.push(`지역 목록 동기화: ${await syncRegions(bucket)}개`);
      await sleep(pause);
    }
    const targets = await prisma.category.findMany({ where: { prefetch: true } });
    const caches = await prisma.categoryCache.findMany({ where: { categoryKey: { in: targets.map((t) => t.key) } }, select: { categoryKey: true, fetchedAt: true } });
    const fetchedAt = new Map(caches.map((c) => [c.categoryKey, c.fetchedAt.getTime()]));
    const due = targets
      .filter((t) => opts.force || !fetchedAt.has(t.key) || Date.now() - fetchedAt.get(t.key)! > (LIMITS.categoryCacheDays - 1) * DAY)
      .sort((a, b) => (fetchedAt.get(a.key) ?? 0) - (fetchedAt.get(b.key) ?? 0));
    for (const t of due) {
      await fetchCategoryCache(t.key, bucket);
      log.push(`수집 완료: ${t.nameKo} (${t.key})`);
      await sleep(pause * 3);
    }
    if (due.length === 0) log.push("새로고침할 카테고리가 없습니다.");
  } catch (e) {
    if (e instanceof GenRankUnavailable) log.push(`중단: ${e.reason === "budget" ? "오늘 배치 호출 예산 소진(남은 카테고리는 다음 실행에서 이어서 수집)" : e.reason === "rate_limited" ? "429 응답 — 재시도하지 않고 종료" : e.message}`);
    else throw e;
  }
  return log;
}

/** FAQ 후보 질문: 다른 업체끼리 비교하는 질문은 뒤로 미룬다. */
export async function faqCandidates(key: string, limit = 12): Promise<{ id: string; text: string }[]> {
  const all = (await getCategoryView(key))?.questions ?? [];
  return [...all.filter((q) => q.intent !== "compare"), ...all.filter((q) => q.intent === "compare")].slice(0, limit).map((q) => ({ id: q.id, text: q.text }));
}
