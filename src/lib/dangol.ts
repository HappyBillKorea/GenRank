import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { GEM_MIN_LOOKUPS } from "@/config/dangol";
import { LIMITS } from "@/config/site";
import { canSpend, getBudget } from "@/lib/genrank/budget";
import { genrankGet, GenRankUnavailable } from "@/lib/genrank/client";
import { EntitySearchResponse, normalizeRankings, RankingRow, SearchEntity } from "@/lib/genrank/normalize";
import { categoryFamily, getCategoryView } from "@/lib/categories";
import { AiStatus, cleanShopName, compactName, DangolView, FoundEntity, isGem, isRanked, similarInRanking, sortFound } from "@/lib/dangol-core";
import { countsAsNewVisit } from "@/lib/dangol-guard";
import { DongRef, findDong } from "@/lib/regions-dong";

// 단골집 지도의 조회·저장·목록.
//
// 저장하는 것: 가게 이름, 업종, 동 단위 지역, AI가 아는지와 그 근거(순위·업종·횟수), 조회 횟수. 그뿐이다.
// 누가 조회했는지 알 수 있는 값은 어디에도 남기지 않는다. (중복 방지 표시는 src/lib/dangol-guard.ts)
//
// GenRank 호출: 조회 1번에 많아야 1건(가게 이름 검색). 다음 경우에는 0건이다.
// - 가게 이름이 저장된 순위 목록에 그대로 있을 때
// - 같은 이름·업종·지역을 7일 안에 검색한 적이 있을 때
// - 단골집 조회의 하루 몫(LIMITS.genrankDailyFav)을 다 썼을 때 → 순위 목록으로 확인된 만큼만 보여 준다
// 가게 개요(/entities/{id}/overview)는 부르지 않는다.

const DAY = 24 * 60 * 60 * 1000;

/** entity_search_cache.result 에 저장하는 형태: 가게 이름 검색 응답 원본 */
type CachedLookup = { search: unknown };

const toFound = (e: SearchEntity): FoundEntity => ({
  id: e.id,
  name: e.name,
  aliases: e.aliases ?? [],
  categories: (e.categories ?? []).map((c) => ({ key: c.key, name: c.name_ko ?? "" })).filter((c) => c.name),
  regionId: e.region_id ?? null,
  mentions4w: e.score_summary?.mentions_4w ?? null,
  trials4w: e.score_summary?.trials_4w ?? null,
  questions: e.score_summary?.questions ?? null,
  matchKind: e.match?.kind ?? null,
});

/** 고른 동이 속한 시군구를 GenRank 지역(시도·시군구)에 이름으로 맞춘다. 없으면 null(전국 자료만 검색한다). DB만 읽는다. */
async function genrankRegionId(region: DongRef): Promise<string | null> {
  // 2026년에 합쳐진 시도는 GenRank 목록에 옛 이름으로 남아 있을 수 있다.
  const sidoNames = region.sido.name === "전남광주통합특별시" ? [region.sido.name, "광주광역시", "전라남도"] : [region.sido.name];
  const sidos = await prisma.region.findMany({ where: { level: "sido", nameKo: { in: sidoNames } } });
  if (sidos.length === 0) return null;
  const names = [region.sigungu.name, region.sigungu.name.split(" ")[0]]; // "수원시 영통구" → "수원시"도 찾아본다
  const subs = await prisma.region.findMany({ where: { level: "sigungu", parentId: { in: sidos.map((s) => s.id) }, nameKo: { in: names } } });
  const hit = subs.find((r) => r.nameKo === names[0]) ?? subs.find((r) => r.nameKo === names[1]);
  return hit?.id ?? (sidos.length === 1 ? sidos[0].id : null);
}

/**
 * 가게 이름 검색(7일 캐시 우선). 검색하지 못했으면(하루 몫 소진·429·장애) null.
 * cacheOnly: 캐시만 읽는다(후보를 고른 뒤의 두 번째 요청은 새로 호출하지 않는다).
 */
async function searchShop(name: string, categoryKey: string, regionId: string | null, cacheOnly: boolean): Promise<FoundEntity[] | null> {
  const searchKey = ["ko", categoryKey, regionId ?? "", compactName(name)].join("|");
  const cached = await prisma.entitySearchCache.findUnique({ where: { searchKey } });
  let raw: unknown = cached && Date.now() - cached.fetchedAt.getTime() < LIMITS.entityCacheDays * DAY ? (cached.result as CachedLookup).search : undefined;
  if (raw === undefined) {
    if (cacheOnly || !canSpend(await getBudget(), "fav", 1)) return null;
    try {
      raw = await genrankGet("/entities/search", { q: name.slice(0, 100), region_id: regionId ?? undefined, limit: "10" }, { bucket: "fav", purpose: "dangol_search" });
    } catch (e) {
      if (e instanceof GenRankUnavailable) return null; // 재시도하지 않는다
      throw e;
    }
    const result: CachedLookup = { search: raw };
    await prisma.entitySearchCache.upsert({ where: { searchKey }, create: { searchKey, result: result as object }, update: { result: result as object, fetchedAt: new Date() } });
  }
  const parsed = EntitySearchResponse.safeParse(raw);
  return parsed.success ? parsed.data.entities.map(toFound) : [];
}

export type Candidate = { pick: string; name: string; note: string };
export type LookupResult =
  /** counted: 이번 조회가 횟수에 들어갔는지(같은 기기가 24시간 안에 다시 조회하면 false) */
  | { kind: "saved"; id: string; counted: boolean }
  | { kind: "candidates"; candidates: Candidate[] }
  | { kind: "error"; message: string };

type Facts = {
  status: AiStatus; name: string; entityId: string | null; aiCategories: string[];
  rank: number | null; mentions4w: number | null; trials4w: number | null; questions: number | null; checked: boolean;
};

/**
 * 내 단골집 조회. 결과를 익명으로 저장(같은 가게면 조회 횟수 +1)하고 그 id 를 돌려준다.
 * 이름이 헷갈리는 가게가 있으면 저장하지 않고 후보를 돌려준다. 방문자가 고르면 pick 과 함께 다시 부른다.
 * @param pick "ent:<id>" 후보 중 이 가게 / "none" 후보 중에 없음
 * @param device 이 기기에 심어 둔 임의의 값(중복 조회를 가리는 데만 쓰고 저장하지 않는다)
 */
export async function lookupDangol(input: { name: string; categoryKey: string; dongCode: string; pick?: string | null; device: string }): Promise<LookupResult> {
  const cleaned = cleanShopName(input.name);
  if (!cleaned.ok) return { kind: "error", message: cleaned.error };
  const dong = await findDong(input.dongCode);
  if (!dong) return { kind: "error", message: "지역을 동까지 선택해 주세요." };
  const cat = await prisma.category.findUnique({ where: { key: input.categoryKey } });
  if (!cat) return { kind: "error", message: "업종을 목록에서 골라 주세요." };

  const view = await getCategoryView(cat.key); // 저장된 자료만 읽는다
  const rows: RankingRow[] = view?.source === "cache" ? view.rankings : [];
  const coverage = rows.length > 0 ? rows.length : null;
  const weekStart = view?.source === "cache" ? view.weekStart : null;
  const rankOf = (e: { id?: string | null; name: string }) =>
    rows.find((r) => (e.id && r.id === e.id) || compactName(r.name) === compactName(e.name))?.rank ?? null;
  const fromRow = (r: RankingRow): Facts => ({ status: "known", name: r.name, entityId: r.id, aiCategories: [cat.nameKo], rank: r.rank, mentions4w: null, trials4w: null, questions: null, checked: true });
  const fromEntity = (e: FoundEntity): Facts => ({
    status: "known", name: e.name, entityId: e.id, aiCategories: e.categories.map((c) => c.name).slice(0, 5),
    rank: rankOf(e), mentions4w: e.mentions4w, trials4w: e.trials4w, questions: e.questions, checked: true,
  });

  const name = cleaned.name;
  const pick = input.pick ?? null;
  let facts: Facts | null = null;

  // 1) 순위 목록에 같은 이름이 있으면 그 가게다 (호출 0건)
  const listed = rows.find((r) => compactName(r.name) === compactName(name));
  if (listed) facts = fromRow(listed);

  if (!facts) {
    const [family, regionId] = await Promise.all([categoryFamily(cat.key), genrankRegionId(dong)]);
    const found = await searchShop(name, cat.key, regionId, pick != null);
    const near = similarInRanking(name, rows);
    if (pick?.startsWith("ent:")) {
      // 2) 방문자가 후보 중에서 고름
      const id = pick.slice(4);
      const e = found?.find((x) => x.id === id);
      const r = near.find((x) => x.id === id);
      if (e) facts = fromEntity(e);
      else if (r) facts = fromRow(r);
      else return { kind: "error", message: "선택한 가게를 찾지 못했어요. 다시 조회해 주세요." };
    } else {
      // 3) 검색 결과로 가린다
      const sorted = found ? sortFound(name, found, family) : { kind: "none" as const };
      if (sorted.kind === "known") facts = fromEntity(sorted.entity);
      else if (pick !== "none") {
        const cands = new Map<string, Candidate>();
        const regionNames = await regionNameMap(sorted.kind === "candidates" ? sorted.entities : []);
        for (const r of near.slice(0, 3)) if (r.id) cands.set(r.id, { pick: `ent:${r.id}`, name: r.name, note: `${cat.nameKo} · 전국 ${r.rank}위` });
        if (sorted.kind === "candidates")
          for (const e of sorted.entities) {
            if (cands.has(e.id)) continue;
            const rank = rankOf(e);
            const parts = [e.categories[0]?.name, rank != null ? `전국 ${rank}위` : null, e.regionId ? regionNames.get(e.regionId) : null].filter(Boolean);
            cands.set(e.id, { pick: `ent:${e.id}`, name: e.name, note: parts.join(" · ") });
          }
        if (cands.size > 0) return { kind: "candidates", candidates: [...cands.values()].slice(0, 5) };
      }
      // 4) 후보가 없거나 "이 중에 없어요": 검색까지 했으면 모르는 집, 검색을 못 했으면 확인 전
      if (!facts) facts = { status: found ? "unknown" : "unchecked", name, entityId: null, aiCategories: [], rank: null, mentions4w: null, trials4w: null, questions: null, checked: !!found };
    }
  }

  const nameKey = compactName(facts.name);
  const where = { nameKey_categoryKey_regionCode: { nameKey, categoryKey: cat.key, regionCode: dong.code } };
  const now = new Date();
  const status = {
    aiStatus: facts.status, entityId: facts.entityId, aiCategories: facts.aiCategories, rank: facts.rank, coverage, weekStart,
    mentions4w: facts.mentions4w, trials4w: facts.trials4w, questions: facts.questions, checkedAt: facts.checked ? now : null,
  };
  let existing = await prisma.dangolShop.findUnique({ where });
  if (!existing) {
    // 그 동에 (공개된) 단골집이 하나도 없을 때 처음 찍힌 가게다
    const others = await prisma.dangolShop.count({ where: { regionCode: dong.code, hidden: false } });
    try {
      const created = await prisma.dangolShop.create({
        data: {
          nameKey, name: facts.name, categoryKey: cat.key, regionCode: dong.code, sidoCode: dong.sido.code, sggCode: dong.sigungu.code,
          regionName: dong.label, dongName: dong.name, firstInDong: others === 0, ...status,
        },
      });
      await countsAsNewVisit(input.device, created.id);
      return { kind: "saved", id: created.id, counted: true };
    } catch (e) {
      // 같은 가게를 두 사람이 동시에 처음 찍은 경우: 먼저 저장된 쪽에 횟수를 더한다
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      existing = await prisma.dangolShop.findUnique({ where });
      if (!existing) throw e;
    }
  }
  // 관리자가 숨긴 가게는 다시 찍어도 공개 화면에 올리지 않는다
  if (existing.hidden) return { kind: "error", message: "이 가게는 지금 단골집으로 올릴 수 없어요. 가게 이름을 다시 확인해 주세요." };
  const counted = await countsAsNewVisit(input.device, existing.id);
  // 이번에 검색하지 못했으면, 전에 확인해 둔 상태를 "확인 전"으로 되돌리지 않는다.
  const keepOld = !facts.checked && existing.aiStatus !== "unchecked";
  await prisma.dangolShop.update({
    where: { id: existing.id },
    data: {
      ...(counted ? { lookups: { increment: 1 }, lastSeenAt: now } : {}),
      ...(keepOld ? {} : { ...status, name: facts.status === "known" ? facts.name : existing.name, checkedAt: facts.checked ? now : existing.checkedAt }),
    },
  });
  return { kind: "saved", id: existing.id, counted };
}

async function regionNameMap(entities: FoundEntity[]): Promise<Map<string, string>> {
  const ids = [...new Set(entities.map((e) => e.regionId).filter((x): x is string => !!x))];
  if (ids.length === 0) return new Map();
  const rows = await prisma.region.findMany({ where: { id: { in: ids } } });
  const parents = await prisma.region.findMany({ where: { id: { in: rows.map((r) => r.parentId).filter((x): x is string => !!x) } } });
  const pname = new Map(parents.map((p) => [p.id, p.nameKo]));
  return new Map(rows.map((r) => [r.id, r.parentId && pname.get(r.parentId) ? `${pname.get(r.parentId)} ${r.nameKo}` : r.nameKo]));
}

// ── 읽기 (전부 DB만 읽는다. GenRank 호출 0건) ──
type Row = Awaited<ReturnType<typeof prisma.dangolShop.findMany>>[number];
type RankBook = Map<string, { weekStart: string | null; coverage: number; byId: Map<string, number>; byName: Map<string, number>; first: RankingRow | null }>;

/** 업종별 최신 순위 목록(저장된 캐시)을 읽어 둔다. 화면의 순위는 조회 때 값이 아니라 지금 캐시에 맞춘다. */
async function rankBook(categoryKeys: string[]): Promise<RankBook> {
  const keys = [...new Set(categoryKeys)];
  const caches = keys.length ? await prisma.categoryCache.findMany({ where: { categoryKey: { in: keys } }, select: { categoryKey: true, rankings: true, weekStart: true } }) : [];
  const book: RankBook = new Map();
  for (const c of caches) {
    const r = normalizeRankings(c.rankings);
    if (r.rows.length === 0) continue;
    book.set(c.categoryKey, {
      weekStart: c.weekStart ?? r.weekStart, coverage: r.rows.length, first: r.rows[0],
      byId: new Map(r.rows.filter((x) => x.id).map((x) => [x.id!, x.rank])),
      byName: new Map(r.rows.map((x) => [compactName(x.name), x.rank])),
    });
  }
  return book;
}

async function toViews(rows: Row[]): Promise<DangolView[]> {
  const [book, cats] = await Promise.all([
    rankBook(rows.map((r) => r.categoryKey)),
    prisma.category.findMany({ where: { key: { in: [...new Set(rows.map((r) => r.categoryKey))] } }, select: { key: true, nameKo: true } }),
  ]);
  const catName = new Map(cats.map((c) => [c.key, c.nameKo]));
  return rows.map((r) => {
    const b = book.get(r.categoryKey);
    // 순위 자료가 있으면 그 자료로 다시 맞춘다. 지금 목록에 없으면 순위는 비운다(지난 순위를 지금 것처럼 보여 주지 않는다).
    const live = b ? ((r.entityId ? b.byId.get(r.entityId) : undefined) ?? b.byName.get(r.nameKey) ?? null) : r.rank;
    return {
      id: r.id, name: r.name, categoryKey: r.categoryKey, categoryName: catName.get(r.categoryKey) ?? r.categoryKey,
      regionCode: r.regionCode, sggCode: r.sggCode, regionName: r.regionName, dongName: r.dongName,
      status: live != null ? "known" : (r.aiStatus as AiStatus),
      rank: live, coverage: b ? b.coverage : r.coverage, weekStart: b ? b.weekStart : r.weekStart,
      aiCategories: Array.isArray(r.aiCategories) ? (r.aiCategories as string[]) : [],
      mentions4w: r.mentions4w, trials4w: r.trials4w, questions: r.questions, lookups: r.lookups, firstInDong: r.firstInDong,
      firstSeenAt: r.firstSeenAt.toISOString(), lastSeenAt: r.lastSeenAt.toISOString(),
    };
  });
}

/** 단골집 하나. 관리자가 숨긴 가게는 결과 화면과 공유 카드에서도 보이지 않는다. */
export async function getDangol(id: string): Promise<DangolView | null> {
  const row = await prisma.dangolShop.findUnique({ where: { id } });
  return row && !row.hidden ? (await toViews([row]))[0] : null;
}

const visible = { hidden: false } as const;

/** 실시간 피드: 방금 찍힌 단골집 (처음 등록됐거나, 다른 사람이 또 조회한 순서) */
export async function recentDangol(take = 12): Promise<DangolView[]> {
  return toViews(await prisma.dangolShop.findMany({ where: visible, orderBy: { lastSeenAt: "desc" }, take }));
}

/** 단골 랭킹: 조회 횟수가 많은 순 (같으면 먼저 찍힌 가게가 위) */
export async function topDangol(take = 10): Promise<DangolView[]> {
  return toViews(await prisma.dangolShop.findMany({ where: visible, orderBy: [{ lookups: "desc" }, { firstSeenAt: "asc" }], take }));
}

/**
 * 숨은 보석: AI 순위권(전국 10위 안) 밖인데 단골들이 여러 번 찍은 집. 많이 찍힌 순.
 * AI가 이름을 모르는 집과, 이름은 알지만 순위권 밖인 집이 들어간다(기준은 dangol-core 의 isGem).
 * sggCode 를 주면 그 시·군·구 안에서만 고른다(동네 페이지).
 */
export async function hiddenGems(take = 10, sggCode?: string): Promise<DangolView[]> {
  const rows = await prisma.dangolShop.findMany({
    where: { ...visible, lookups: { gte: GEM_MIN_LOOKUPS }, ...(sggCode ? { sggCode } : {}) },
    orderBy: [{ lookups: "desc" }, { firstSeenAt: "asc" }],
    take: take * 5 + 20, // 순위권 가게를 걸러 내고도 take 곳이 남게 넉넉히 읽는다
  });
  // 순위는 지금 저장된 순위 자료에 맞춰 다시 본다(저장한 뒤에 순위권에 오른 가게는 빠진다)
  return (await toViews(rows)).filter(isGem).slice(0, take);
}

/** 한 시·군·구에 찍힌 단골집 (많이 찍힌 순). 동네 페이지의 단골 목록 */
export async function sggShops(sggCode: string, take = 20): Promise<DangolView[]> {
  return toViews(await prisma.dangolShop.findMany({ where: { ...visible, sggCode }, orderBy: [{ lookups: "desc" }, { firstSeenAt: "asc" }], take }));
}

export type CategoryDuel = {
  categoryKey: string; categoryName: string; weekStart: string | null;
  /** AI 1위: 저장된 전국 순위의 1위 */
  ai: { name: string };
  /** 단골 1위: 그 업종에서 조회가 가장 많은 단골집. 아직 찍힌 가게가 없으면 null */
  dangol: DangolView | null;
  same: boolean;
};

/**
 * 업종별 "AI 1위 vs 단골 1위". 단골집이 찍힌 업종을 먼저, 남는 자리는 순위 자료만 있는 업종으로 채운다
 * (그쪽은 단골 1위가 비어 있다). 순위 자료가 없는 업종은 비교하지 않는다.
 */
export async function categoryDuels(take = 6): Promise<CategoryDuel[]> {
  const groups = await prisma.dangolShop.groupBy({ by: ["categoryKey"], where: visible, _sum: { lookups: true }, orderBy: { _sum: { lookups: "desc" } }, take: 30 });
  const book = await rankBook(groups.map((g) => g.categoryKey));
  const out: CategoryDuel[] = [];
  for (const g of groups) {
    if (out.length >= take) break;
    const b = book.get(g.categoryKey);
    if (!b?.first) continue;
    const top = await prisma.dangolShop.findFirst({ where: { ...visible, categoryKey: g.categoryKey }, orderBy: [{ lookups: "desc" }, { firstSeenAt: "asc" }] });
    if (!top) continue;
    const [v] = await toViews([top]);
    out.push({ categoryKey: g.categoryKey, categoryName: v.categoryName, weekStart: b.weekStart, ai: { name: b.first.name }, dangol: v, same: v.rank === 1 });
  }
  if (out.length < take) {
    const have = new Set(out.map((d) => d.categoryKey));
    const caches = await prisma.categoryCache.findMany({ orderBy: { fetchedAt: "desc" }, take: 40, select: { categoryKey: true, rankings: true, weekStart: true } });
    const rest = caches.filter((c) => !have.has(c.categoryKey));
    const cats = await prisma.category.findMany({ where: { key: { in: rest.map((c) => c.categoryKey) } }, select: { key: true, nameKo: true, brands: true } });
    const info = new Map(cats.map((c) => [c.key, c]));
    // 가게가 많은 업종부터 (사람들이 자주 찾는 업종이 먼저 보이게)
    rest.sort((a, b) => (info.get(b.categoryKey)?.brands ?? 0) - (info.get(a.categoryKey)?.brands ?? 0));
    for (const c of rest) {
      if (out.length >= take) break;
      const r = normalizeRankings(c.rankings);
      const cat = info.get(c.categoryKey);
      if (!r.rows[0] || !cat) continue;
      out.push({ categoryKey: c.categoryKey, categoryName: cat.nameKo, weekStart: c.weekStart ?? r.weekStart, ai: { name: r.rows[0].name }, dangol: null, same: false });
    }
  }
  return out;
}

// ── 지도 (동 단위 타일) ──
// 가게의 주소는 모른다. 그래서 지도에는 점을 찍지 않고, 동(또는 시군구·시도)마다 찍힌 단골집 수만 색으로 보여 준다.

/** 시도별 단골집 수 */
export async function countsBySido(): Promise<Map<string, number>> {
  const rows = await prisma.dangolShop.groupBy({ by: ["sidoCode"], where: visible, _count: { _all: true } });
  return new Map(rows.map((r) => [r.sidoCode, r._count._all]));
}

/** 한 시도 안의 시군구별 단골집 수 */
export async function countsBySigungu(sidoCode: string): Promise<Map<string, number>> {
  const rows = await prisma.dangolShop.groupBy({ by: ["sggCode"], where: { ...visible, sidoCode }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.sggCode, r._count._all]));
}

/** 단골집이 많이 찍힌 시군구 (메인 지도가 처음에 보여 줄 동네를 고르는 데 쓴다) */
export async function topSigungus(take = 8): Promise<{ code: string; count: number }[]> {
  const rows = await prisma.dangolShop.groupBy({ by: ["sggCode"], where: visible, _count: { _all: true }, orderBy: [{ _count: { sggCode: "desc" } }, { sggCode: "asc" }], take });
  return rows.map((r) => ({ code: r.sggCode, count: r._count._all }));
}

export type DongGroup = {
  /** 그 동에 찍힌 단골집 수 */
  count: number;
  /** AI 순위권(전국 10위 안) 가게가 찍혀 있는지. 방문자가 찍은 단골집만으로 판단한다(GenRank 순위 자료에는 동 정보가 없다). */
  ranked: boolean;
  /** 조회가 많은 순 (화면에는 앞의 30곳까지) */
  shops: DangolView[];
};

/** 한 시군구 안의 동별 단골집 */
export async function dongGroups(sggCode: string): Promise<{ groups: Record<string, DongGroup>; weekStart: string | null }> {
  const rows = await prisma.dangolShop.findMany({ where: { ...visible, sggCode }, orderBy: [{ lookups: "desc" }, { firstSeenAt: "asc" }], take: 2000 });
  const views = await toViews(rows);
  const groups: Record<string, DongGroup> = {};
  for (const v of views) {
    const g = (groups[v.regionCode] ??= { count: 0, ranked: false, shops: [] });
    g.count++;
    if (isRanked(v)) g.ranked = true;
    if (g.shops.length < 30) g.shops.push(v);
  }
  return { groups, weekStart: views.find((v) => v.weekStart)?.weekStart ?? null };
}

export type DangolStats = { shops: number; lookups: number; dongs: number };
/** 지금까지 찍힌 단골집 수, 조회 횟수, 단골집이 찍힌 동의 수 */
export async function dangolStats(): Promise<DangolStats> {
  const [agg, dongs] = await Promise.all([
    prisma.dangolShop.aggregate({ where: visible, _count: { _all: true }, _sum: { lookups: true } }),
    prisma.dangolShop.findMany({ where: visible, distinct: ["regionCode"], select: { regionCode: true } }),
  ]);
  return { shops: agg._count._all, lookups: agg._sum.lookups ?? 0, dongs: dongs.length };
}

// ── 관리자 ──
export type AdminDangol = DangolView & { hidden: boolean };
/**
 * 관리자용 목록. 조회가 많은 순.
 * targetsOnly: 단골 조회는 있는데 AI가 모르는(또는 확인 전인) 가게만 → 영업 대상 확인용
 */
export async function adminDangolList(opts: { targetsOnly?: boolean } = {}): Promise<AdminDangol[]> {
  const rows = await prisma.dangolShop.findMany({ orderBy: [{ lookups: "desc" }, { lastSeenAt: "desc" }], take: 500 });
  const views = await toViews(rows);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return views.map((v) => ({ ...v, hidden: byId.get(v.id)!.hidden })).filter((v) => !opts.targetsOnly || v.status !== "known");
}

/** 숨김 처리/해제. 숨긴 가게는 피드·랭킹·지도·비교 카드에서 빠진다. */
export async function setDangolHidden(id: string, hidden: boolean): Promise<void> {
  await prisma.dangolShop.update({ where: { id }, data: { hidden } });
}
