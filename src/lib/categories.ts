import "server-only";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { INITIAL_PREFETCH_KEYWORDS } from "@/config/categories";
import { LIMITS } from "@/config/site";
import { noteOverviewShape } from "@/lib/genrank/shape";
import { CategoryOption, keywordOption, pickCategoryByName } from "@/lib/category-key";
import { Bucket, canSpend, getBudget, waitForMinuteWindow } from "@/lib/genrank/budget";
import { genrankGet, GenRankNotFound, GenRankUnavailable } from "@/lib/genrank/client";
import {
  CategoriesResponse, CitationSummary, normalizeCitations, normalizeOverview, normalizeQuestions, normalizeRankings,
  QuestionRow, RankingRow, RegionsResponse,
} from "@/lib/genrank/normalize";
import type { ShopFacts } from "@/lib/fun";

const DAY = 24 * 60 * 60 * 1000;

async function getState<T>(key: string): Promise<T | null> {
  const row = await prisma.appState.findUnique({ where: { key } });
  return (row?.value as T) ?? null;
}
async function setState(key: string, value: unknown) {
  await prisma.appState.upsert({ where: { key }, create: { key, value: value as object }, update: { value: value as object } });
}

type ApiCategory = ReturnType<typeof CategoriesResponse.parse>["categories"][number];

/** 문서와 다른 모양의 응답은 호출부가 "수집 실패"로 다루도록 GenRankUnavailable 로 바꾼다. */
function parseCategories(raw: unknown): { categories: ApiCategory[]; total: number | null } {
  const p = CategoriesResponse.extend({ total: z.number().nullish() }).safeParse(raw);
  if (!p.success) {
    const keys = raw && typeof raw === "object" ? Object.keys(raw as object).join(",") : typeof raw;
    throw new GenRankUnavailable("error", `카테고리 응답 형식이 문서와 다릅니다 (최상위 필드: ${keys})`);
  }
  return { categories: p.data.categories, total: p.data.total ?? null };
}

async function upsertCategories(cats: ApiCategory[]) {
  const now = new Date();
  for (let i = 0; i < cats.length; i += 100) {
    await prisma.$transaction(
      cats.slice(i, i + 100).map((c) => {
        const data = {
          nameKo: c.name_ko || c.key,
          level: c.level ?? 0,
          parentKey: c.parent_key ?? null,
          brands: c.brands ?? 0,
          questions: c.questions ?? 0,
          leaders: (c.leaders ?? []).map((l) => ({ name: l.name })),
          syncedAt: now,
        };
        return prisma.category.upsert({ where: { key: c.key }, create: { key: c.key, ...data }, update: data });
      }),
    );
  }
}

// ── 카테고리 목록: GET /categories 1회로 전체(상위 3곳 포함) 동기화 ──
export async function syncCategoryList(bucket: Bucket): Promise<number> {
  let offset = 0, count = 0;
  for (;;) {
    const raw = await genrankGet("/categories", { limit: "1000", offset: String(offset) }, { bucket, purpose: "category_list" });
    const parsed = parseCategories(raw);
    await upsertCategories(parsed.categories);
    count += parsed.categories.length;
    offset += parsed.categories.length;
    if (parsed.categories.length === 0 || offset >= (parsed.total ?? 0)) break;
  }
  if (count > 0) await setState("categories_synced_at", new Date().toISOString());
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

/**
 * 업종 이름(키워드)을 GenRank 카테고리 key 로 맞춘다.
 * 먼저 DB의 카테고리 목록에서 찾고, 없으면 bucket 이 주어진 경우에만 GenRank 카테고리 검색을 1회 호출한다.
 * checked=false 는 "확인하지 못했다"(예산·오류)는 뜻으로, 나중에 다시 시도할 수 있다.
 */
export async function resolveKeyword(keyword: string, bucket: Bucket | null): Promise<{ key: string | null; checked: boolean }> {
  const kw = keyword.trim().slice(0, 100);
  if (!kw) return { key: null, checked: true };
  const local = pickCategoryByName(
    kw,
    await prisma.category.findMany({ where: { nameKo: { contains: kw } }, select: { key: true, nameKo: true, brands: true }, orderBy: { key: "asc" } }),
  );
  if (local) return { key: local.key, checked: true };
  if (!bucket || kw.length < 2) return { key: null, checked: !!bucket };
  try {
    // 이름으로 못 찾으면 GenRank 카테고리 검색(질문 문구 매치 포함)으로 1회 확인한다.
    const raw = await genrankGet("/categories", { q: kw, limit: "10" }, { bucket, purpose: `category_search:${kw}` });
    const cats = parseCategories(raw).categories;
    await upsertCategories(cats);
    const order = ["exact", "name", "question"];
    const best = cats
      .filter((c) => c.match)
      .sort((a, b) => order.indexOf(a.match!.kind) - order.indexOf(b.match!.kind) || (b.match!.score ?? 0) - (a.match!.score ?? 0))[0];
    return { key: best?.key ?? null, checked: true };
  } catch (e) {
    if (e instanceof GenRankNotFound) return { key: null, checked: true };
    if (e instanceof GenRankUnavailable) return { key: null, checked: false };
    throw e;
  }
}

/** 초기 업종 지정 기록: 어떤 목록으로, 각 이름을 어느 카테고리에 연결했는지 (null = 찾지 못함, 항목 없음 = 아직 확인하지 못함) */
type SeedState = { keywords: string[]; keys: Record<string, string | null> };
const SEED_KEY = "prefetch_seed";

/**
 * 초기 업종 목록을 동기화된 카테고리와 맞춰 수집 대상으로 표시한다. 이미 확인한 이름은 다시 확인하지 않는다.
 * 목록이 바뀌면 예전 목록으로 자동 지정한 업종은 대상에서 빼고 새 목록으로 다시 지정한다(관리자가 직접 고른 업종은 그대로 둔다).
 * @returns 카테고리를 찾지 못한 이름
 */
export async function seedPrefetchTargets(bucket: Bucket): Promise<string[]> {
  const prev = await getState<SeedState>(SEED_KEY);
  const sameList = !!prev && prev.keywords.length === INITIAL_PREFETCH_KEYWORDS.length && prev.keywords.every((k, i) => k === INITIAL_PREFETCH_KEYWORDS[i]);
  const keys: Record<string, string | null> = sameList ? { ...prev!.keys } : {};
  if (!sameList) {
    if (prev) {
      const old = Object.values(prev.keys).filter((k): k is string => !!k);
      await prisma.category.updateMany({ where: { key: { in: old } }, data: { prefetch: false } });
    } else if (await getState<boolean>("prefetch_seeded")) {
      // 자동 지정 기록을 남기지 않던 이전 버전에서 넘어온 경우: 무엇이 자동 지정이었는지 알 수 없어 전부 다시 지정한다.
      await prisma.category.updateMany({ where: { prefetch: true }, data: { prefetch: false } });
    }
  }
  for (const kw of INITIAL_PREFETCH_KEYWORDS) {
    if (kw in keys) continue;
    const r = await resolveKeyword(kw, bucket);
    if (r.key) await prisma.category.update({ where: { key: r.key }, data: { prefetch: true } });
    if (r.checked) keys[kw] = r.key;
  }
  const unresolved = INITIAL_PREFETCH_KEYWORDS.filter((kw) => !keys[kw]);
  await setState(SEED_KEY, { keywords: INITIAL_PREFETCH_KEYWORDS, keys });
  await setState("prefetch_unresolved", unresolved);
  return unresolved;
}

// ── 카테고리 캐시: rankings / questions / citations (3회 호출) + 1위 가게 공개 정보(1회, 선택) ──
/** 순위는 한 번의 호출로 상위 100곳까지 받는다(문서상 limit 최대값). 호출 수는 그대로다. */
const RANKINGS_LIMIT = "100";

/** category_cache.leader 에 저장하는 형태. id 는 그 주 1위 가게의 id */
type StoredLeader = { id: string | null; overview?: unknown; none?: boolean };

/**
 * 그 주 1위 가게의 공개 정보(GET /entities/{id}/overview)를 1회 받아 캐시에 붙인다. "대결 카드"의 1위 쪽 자료다.
 * 없어도 화면은 "확인 안 됨"으로 그려지므로, 예산이 없거나 실패하면 그냥 비워 두고 다음 수집 때 다시 본다.
 * strict 이면 429·오류를 그대로 던진다(배치가 재시도 없이 멈추도록).
 * @returns 호출했으면 true
 */
export async function fetchLeader(key: string, bucket: Bucket, strict = false): Promise<boolean> {
  const cache = await prisma.categoryCache.findUnique({ where: { categoryKey: key }, select: { rankings: true } });
  const first = cache ? normalizeRankings(cache.rankings).rows[0] : null;
  if (!first) return false;
  const save = (leader: StoredLeader) => prisma.categoryCache.update({ where: { categoryKey: key }, data: { leader: leader as object } });
  if (!first.id) { await save({ id: null, none: true }); return false; }
  if (!canSpend(await getBudget(), bucket, 1)) return false;
  try {
    const overview = await genrankGet(`/entities/${encodeURIComponent(first.id)}/overview`, {}, { bucket, purpose: `category_leader:${key}` });
    await save({ id: first.id, overview });
    await noteOverviewShape(overview);
  } catch (e) {
    if (e instanceof GenRankNotFound) await save({ id: first.id, none: true });
    else if (strict || !(e instanceof GenRankUnavailable)) throw e;
  }
  return true;
}

/** @returns 저장한 순위 행 수 (0이면 응답에서 순위를 읽지 못한 것) */
export async function fetchCategoryCache(key: string, bucket: Bucket): Promise<number> {
  if (!canSpend(await getBudget(), bucket, 3)) throw new GenRankUnavailable("budget");
  const enc = encodeURIComponent(key);
  const rankings = await genrankGet(`/categories/${enc}/rankings`, { limit: RANKINGS_LIMIT }, { bucket, purpose: `category_rankings:${key}` });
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
  const ranked = normalizeRankings(rankings);
  const weekStart = ranked.weekStart ?? normalizeCitations(citations).weekStart;
  const data = { rankings: rankings as object, questions: questions as object, citations: citations as object, weekStart, fetchedAt: new Date() };
  // 순위가 바뀌면 1위 가게도 바뀔 수 있으므로, 예전 1위 정보는 지우고 다시 받는다.
  await prisma.categoryCache.upsert({ where: { categoryKey: key }, create: { categoryKey: key, ...data }, update: { ...data, leader: Prisma.DbNull } });
  // 방문자·관리자 요청 중에는 1위 가게 정보를 못 받아도 넘어간다. 배치는 429 를 만나면 거기서 멈춘다.
  if (ranked.rows.length > 0) await fetchLeader(key, bucket, bucket === "batch" || bucket === "seed");
  return ranked.rows.length;
}

export type CategoryView = {
  key: string;
  name: string;
  /** cache: 주간 캐시, leaders: 카테고리 목록의 상위 3곳만 있음 */
  source: "cache" | "leaders";
  weekStart: string | null;
  top3: { rank: number; name: string }[];
  rankings: RankingRow[];
  /** 이 업종에서 순위가 매겨진 가게 수 (모르면 null) */
  total: number | null;
  /** 그 주 1위 가게의 공개 정보. 받지 못했으면 null → 화면에는 "확인 안 됨" */
  leader: { name: string; facts: ShopFacts } | null;
  questions: QuestionRow[];
  citations: CitationSummary;
};

function leaderOf(stored: unknown, first: RankingRow | undefined): CategoryView["leader"] {
  const l = stored as StoredLeader | null;
  if (!l || !first || l.none || !l.overview || l.id !== first.id) return null;
  const ov = normalizeOverview(l.overview, "", new Set());
  if (!ov) return null;
  return { name: first.name, facts: { website: ov.website, sourceCount: ov.sourceCount, mentions4w: ov.mentions4w, trials4w: ov.trials4w } };
}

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
        rankings: r.rows, total: r.total, leader: leaderOf(cache.leader, r.rows[0]),
        questions: normalizeQuestions(cache.questions), citations,
      };
  }
  const leaders = ((cat?.leaders as { name: string }[] | null) ?? []).slice(0, 3);
  return {
    key, name, source: "leaders", weekStart: null,
    top3: leaders.map((l, i) => ({ rank: i + 1, name: l.name })),
    rankings: [], total: null, leader: null, questions: [], citations: { weekStart: null, types: [], domains: [] },
  };
}

/**
 * 캐시에 없는 카테고리는 이때 1회 수집한다. 예산 소진/429 등으로 못 가져오면 있는 데이터로 대체한다.
 * 자동 수집 대상이 아닌 업종은 배치가 새로 받지 않으므로, 캐시가 일주일 넘게 묵었으면 이때 한 번 새로 받는다
 * (지난주와 이번 주 순위를 비교하려면 주마다 새 자료가 있어야 한다). 실패하면 묵은 캐시를 그대로 쓴다.
 */
export async function ensureCategoryView(key: string, bucket: Bucket): Promise<CategoryView | null> {
  const cached = await prisma.categoryCache.findUnique({ where: { categoryKey: key }, select: { fetchedAt: true } });
  const old = !!cached && Date.now() - cached.fetchedAt.getTime() > LIMITS.categoryCacheDays * DAY;
  if ((!cached || old) && (await prisma.category.findUnique({ where: { key } }))) {
    try {
      await fetchCategoryCache(key, bucket);
    } catch (e) {
      if (!(e instanceof GenRankUnavailable) && !(e instanceof GenRankNotFound)) throw e;
    }
  }
  return getCategoryView(key);
}

/** 1위 가게 정보를 아직 받지 않은 캐시 */
const leaderMissing = { leader: { equals: Prisma.DbNull } };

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

export type { CategoryOption };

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

/**
 * 업종 검색: 동기화된 카테고리 목록(DB)에서만 찾는다. 검색어가 없으면 프리페치 대상 업종.
 * 아직 수집된 업종이 하나도 없으면 초기 대표 업종 이름을 그대로 선택지로 준다(폼은 항상 쓸 수 있어야 한다).
 */
export async function searchCategoryOptions(q: string): Promise<CategoryOption[]> {
  const term = q.trim();
  const where = term
    ? { brands: { gt: 0 }, OR: [{ nameKo: { contains: term, mode: "insensitive" as const } }, { key: { contains: term.toLowerCase() } }] }
    : { prefetch: true };
  let rows = await prisma.category.findMany({ where, orderBy: [{ prefetch: "desc" }, { brands: "desc" }, { key: "asc" }], take: term ? 12 : 40 });
  if (!term && rows.length > 0) {
    // 대표 업종은 초기 목록에 적은 순서대로, 관리자가 더한 업종은 그 뒤에(업체 수 순) 보여준다.
    const seed = await getState<SeedState>(SEED_KEY);
    const pos = new Map<string, number>();
    INITIAL_PREFETCH_KEYWORDS.forEach((kw, i) => { const k = seed?.keys[kw]; if (k && !pos.has(k)) pos.set(k, i); });
    rows = rows.map((r, i) => ({ r, i })).sort((a, b) => (pos.get(a.r.key) ?? 999) - (pos.get(b.r.key) ?? 999) || a.i - b.i).map((x) => x.r).slice(0, 12);
  }
  if (!term && rows.length === 0) {
    // 목록 동기화 전이라도, 방문자 요청으로 이미 수집된 업종이 있으면 그 자료를 붙인다.
    const known = await prisma.category.findMany({ where: { nameKo: { in: INITIAL_PREFETCH_KEYWORDS } }, orderBy: { brands: "desc" } });
    const first = new Map<string, (typeof known)[number]>();
    for (const c of known) if (!first.has(c.nameKo)) first.set(c.nameKo, c);
    const byName = new Map((await toOptions([...first.values()])).map((o) => [o.name, o]));
    return INITIAL_PREFETCH_KEYWORDS.map((kw) => byName.get(kw) ?? keywordOption(kw));
  }
  return toOptions(rows);
}

export async function getCategoryOption(key: string): Promise<CategoryOption | null> {
  const row = await prisma.category.findUnique({ where: { key } });
  return row ? (await toOptions([row]))[0] : null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── 수집 배치 (초기 수집 + 주간 새로고침) ──
const LOCK_KEY = "prefetch_lock";
const LOCK_MS = 20 * 60 * 1000;

/** 서버 인스턴스가 여러 개여도 배치가 겹쳐 돌지 않게 DB에 잠금을 둔다. */
async function acquireLock(): Promise<boolean> {
  const now = Date.now();
  await prisma.appState.upsert({ where: { key: LOCK_KEY }, create: { key: LOCK_KEY, value: { until: 0 } }, update: {} });
  const n = await prisma.$executeRaw`
    UPDATE app_state SET value = jsonb_build_object('until', ${String(now + LOCK_MS)}::bigint), updated_at = now()
    WHERE key = ${LOCK_KEY} AND COALESCE((value->>'until')::bigint, 0) < ${String(now)}::bigint`;
  return n === 1;
}
async function releaseLock() {
  await prisma.appState.update({ where: { key: LOCK_KEY }, data: { value: { until: 0 } } }).catch(() => {});
}

export type PrefetchRun = { at: string; trigger: string; bucket: Bucket; fetched: number; ok: boolean; log: string[] };

/**
 * 수집 배치.
 * - 카테고리·지역 목록이 없거나 오래됐으면 동기화하고, 초기 대표 업종을 수집 대상으로 표시한다.
 * - 수집 대상 업종 중 캐시가 없거나 6일 넘은 것을 오래된 순으로 수집한다(업종마다 주 1회 새로고침, 4회 호출).
 * - 캐시가 하나도 없을 때는 초기 수집(seed)으로 보고 배치 몫을 넘겨 쓰되 방문자 몫은 남긴다.
 * - 분당 한도는 넘기지 않도록 기다리며 보내고, 429·예산 소진이면 재시도 없이 멈춘다(다음 실행에서 이어서 수집).
 */
export async function runPrefetchBatch(opts: { bucket?: Bucket; force?: boolean; pauseMs?: number; trigger?: string } = {}): Promise<string[]> {
  if (!(await acquireLock())) return ["이미 수집이 진행 중입니다."];
  const envPause = Number(process.env.PREFETCH_PAUSE_MS);
  const pause = opts.pauseMs ?? (Number.isFinite(envPause) && envPause >= 0 && process.env.PREFETCH_PAUSE_MS ? envPause : 10_000);
  const bucket: Bucket = opts.bucket ?? ((await prisma.categoryCache.count()) === 0 ? "seed" : "batch");
  const log: string[] = [];
  let fetched = 0, ok = true;
  const stale = (iso: string | null) => !iso || Date.now() - new Date(iso).getTime() > LIMITS.categoryCacheDays * DAY;
  /** 분당 한도에 자리가 날 때까지 기다린다. 끝내 안 나면 이번 실행은 여기서 멈춘다. */
  const room = async (n: number) => {
    if (!(await waitForMinuteWindow(n))) throw new GenRankUnavailable("budget", "분당 호출 한도에 여유가 생기지 않았습니다.");
  };
  try {
    if (opts.force || stale(await getState<string>("categories_synced_at"))) {
      await room(1);
      const n = await syncCategoryList(bucket);
      log.push(`카테고리 목록 동기화: ${n}개`);
      if (n === 0) throw new GenRankUnavailable("error", "카테고리 목록이 비어 있습니다.");
      await sleep(pause);
    }
    const unresolved = await seedPrefetchTargets(bucket);
    if (unresolved.length) log.push(`카테고리를 찾지 못한 키워드: ${unresolved.join(", ")}`);
    if (opts.force || stale(await getState<string>("regions_synced_at"))) {
      await room(1);
      log.push(`지역 목록 동기화: ${await syncRegions(bucket)}개`);
      await sleep(pause);
    }
    const targets = await prisma.category.findMany({ where: { prefetch: true } });
    const caches = await prisma.categoryCache.findMany({ where: { categoryKey: { in: targets.map((t) => t.key) } }, select: { categoryKey: true, fetchedAt: true } });
    const fetchedAt = new Map(caches.map((c) => [c.categoryKey, c.fetchedAt.getTime()]));
    const due = targets
      .filter((t) => opts.force || !fetchedAt.has(t.key) || Date.now() - fetchedAt.get(t.key)! > (LIMITS.categoryCacheDays - 1) * DAY)
      .sort((a, b) => (fetchedAt.get(a.key) ?? 0) - (fetchedAt.get(b.key) ?? 0));
    let emptyInARow = 0;
    for (const t of due) {
      if (!opts.force) {
        // 배치가 도는 사이 방문자의 확인 요청으로 이미 수집된 업종은 다시 받지 않는다.
        const cur = await prisma.categoryCache.findUnique({ where: { categoryKey: t.key }, select: { fetchedAt: true } });
        if (cur && Date.now() - cur.fetchedAt.getTime() < DAY) continue;
      }
      await room(4);
      const rows = await fetchCategoryCache(t.key, bucket);
      fetched += 1;
      log.push(rows > 0 ? `수집 완료: ${t.nameKo} (${t.key}) · 순위 ${rows}곳` : `수집했지만 순위가 비어 있음: ${t.nameKo} (${t.key})`);
      emptyInARow = rows > 0 ? 0 : emptyInARow + 1;
      // 응답을 연달아 읽지 못하면 형식이 달라진 것일 수 있으니, 할당량을 더 쓰지 않고 멈춘다.
      if (emptyInARow >= 2) throw new GenRankUnavailable("error", "순위 응답을 연속으로 읽지 못해 중단했습니다.");
      await sleep(pause * 3);
    }
    if (due.length === 0) log.push("새로고침할 카테고리가 없습니다.");
    // 1위 가게 정보가 비어 있는 캐시(이 기능 이전에 수집됐거나 지난번에 받지 못한 것)는 1건씩 채운다.
    const noLeader = await prisma.categoryCache.findMany({ where: leaderMissing, select: { categoryKey: true }, orderBy: { fetchedAt: "desc" } });
    let leaders = 0;
    for (const c of noLeader) {
      if (!canSpend(await getBudget(), bucket, 1)) break;
      await room(1);
      if (await fetchLeader(c.categoryKey, bucket, true)) { leaders += 1; await sleep(pause); }
    }
    if (leaders > 0) log.push(`1위 가게 정보 보충: ${leaders}개 업종`);
  } catch (e) {
    ok = false;
    if (e instanceof GenRankUnavailable)
      log.push(
        `중단: ${
          e.reason === "budget" ? "오늘 호출 예산 또는 분당 한도 소진(남은 카테고리는 다음 실행에서 이어서 수집)"
          : e.reason === "rate_limited" ? "429 응답 — 재시도하지 않고 종료"
          : e.message
        }`,
      );
    else {
      log.push(`실패: ${(e as Error).message}`);
      await finishRun({ at: new Date().toISOString(), trigger: opts.trigger ?? "manual", bucket, fetched, ok, log });
      throw e;
    }
  }
  await finishRun({ at: new Date().toISOString(), trigger: opts.trigger ?? "manual", bucket, fetched, ok, log });
  return log;
}

async function finishRun(run: PrefetchRun) {
  await setState("prefetch_last_run", run).catch(() => {});
  await releaseLock();
}

export type PrefetchStatus = {
  cacheCount: number;
  targetCount: number;
  lastFetchedAt: Date | null;
  lastRun: PrefetchRun | null;
  quota: { dayLimit: number | null; dayRemaining: number | null; monthLimit: number | null; monthRemaining: number | null; at: string } | null;
  usedToday: number;
};

/** 수집 현황 (관리자 화면·로그용). GenRank 호출 0건. */
export async function getPrefetchStatus(): Promise<PrefetchStatus> {
  const [cacheCount, targetCount, last, lastRun, quota, budget] = await Promise.all([
    prisma.categoryCache.count(),
    prisma.category.count({ where: { prefetch: true } }),
    prisma.categoryCache.findFirst({ orderBy: { fetchedAt: "desc" }, select: { fetchedAt: true } }),
    getState<PrefetchRun>("prefetch_last_run"),
    getState<PrefetchStatus["quota"]>("genrank_quota"),
    getBudget(),
  ]);
  return { cacheCount, targetCount, lastFetchedAt: last?.fetchedAt ?? null, lastRun, quota, usedToday: budget.usedToday };
}

/** 한 줄 요약 (서버 로그용) */
export function summarizeStatus(s: PrefetchStatus): string {
  return [
    `캐시된 업종 ${s.cacheCount}개(수집 대상 ${s.targetCount}개)`,
    `마지막 수집 ${s.lastFetchedAt ? s.lastFetchedAt.toISOString() : "없음"}`,
    `오늘 GenRank 호출 ${s.usedToday}건`,
    s.quota?.dayRemaining != null ? `GenRank 응답 기준 오늘 남은 할당량 ${s.quota.dayRemaining}${s.quota.dayLimit != null ? `/${s.quota.dayLimit}` : ""}` : null,
  ].filter(Boolean).join(" · ");
}

/** FAQ 후보 질문: 다른 업체끼리 비교하는 질문은 뒤로 미룬다. */
export async function faqCandidates(key: string, limit = 12): Promise<{ id: string; text: string }[]> {
  const all = (await getCategoryView(key))?.questions ?? [];
  return [...all.filter((q) => q.intent !== "compare"), ...all.filter((q) => q.intent === "compare")].slice(0, limit).map((q) => ({ id: q.id, text: q.text }));
}
