// GenRank API v2 응답(문서: https://www.genrank.com/api/v2/docs.md) → 화면용 형태.
// 캐시에는 원본 응답을 저장하고, 읽을 때 이 함수들로 정규화한다.
// 문서에 정의된 필드만 읽는다.
import { z } from "zod";

const num = z.number().nullish();
const str = z.string().nullish();

// ── GET /categories ──
const LeaderSchema = z.object({ id: str, slug: str, name: z.string(), score: num });
export const CategoriesResponse = z.object({
  categories: z.array(
    z.object({
      key: z.string(),
      name_ko: str,
      level: num,
      parent_key: str,
      questions: num,
      brands: num,
      leaders: z.array(LeaderSchema).nullish(),
      match: z.object({ kind: z.string(), score: num }).nullish(),
    }),
  ),
});
export type Leader = { name: string };

// ── GET /categories/{key}/rankings ──
const RankingsResponse = z.object({
  week_start: str,
  total: num,
  rankings: z.array(z.object({ id: str, slug: str, name: z.string(), rank: z.number(), score: num, previous_rank: num })),
});
export type RankingRow = { id: string | null; name: string; rank: number; previousRank: number | null };
/** total: 이 업종에서 순위가 매겨진 가게 수(응답의 total). rows 는 그중 받아 온 상위 목록. */
export function normalizeRankings(raw: unknown): { weekStart: string | null; total: number | null; rows: RankingRow[] } {
  const p = RankingsResponse.safeParse(raw);
  if (!p.success) return { weekStart: null, total: null, rows: [] };
  return {
    weekStart: p.data.week_start ?? null,
    total: p.data.total ?? null,
    rows: p.data.rankings
      .map((r) => ({ id: r.id ?? null, name: r.name, rank: r.rank, previousRank: r.previous_rank ?? null }))
      .sort((a, b) => a.rank - b.rank),
  };
}

// ── GET /categories/{key}/questions ──
const QuestionsResponse = z.object({
  questions: z.array(
    z.object({ id: str, slug: str, text: z.string(), intent: str, status: str, region_id: str, rank: z.object({ score: num }).nullish() }),
  ),
});
export type QuestionRow = { id: string; text: string; intent: string | null };
/** 활성 전국 질문을 질문 순위 점수(rank.score) 내림차순으로. */
export function normalizeQuestions(raw: unknown): QuestionRow[] {
  const p = QuestionsResponse.safeParse(raw);
  if (!p.success) return [];
  return p.data.questions
    .filter((q) => (q.status ?? "active") === "active" && !q.region_id)
    .map((q, i) => ({ q, i }))
    .sort((a, b) => (b.q.rank?.score ?? 0) - (a.q.rank?.score ?? 0) || a.i - b.i)
    .map(({ q, i }) => ({ id: q.id ?? q.slug ?? `q${i}`, text: q.text, intent: q.intent ?? null }));
}

// ── GET /categories/{key}/citations ──
const ByModel = z.object({ model_id: str, responses: num, questions: num, answers: num });
const CitationsResponse = z.object({
  week_start: str,
  types: z.array(z.object({ type: z.string(), by_model: z.array(ByModel).nullish() })).nullish(),
  domains: z.array(z.object({ domain: z.string(), type: str, responses: num, questions: num })).nullish(),
});
export const SOURCE_TYPE_LABEL: Record<string, string> = {
  portal: "포털 사이트",
  social: "SNS",
  community: "커뮤니티·카페",
  directory: "지도·리뷰·예약 앱",
  shopping: "쇼핑몰",
  media: "뉴스·언론",
  reference: "백과·정보 사이트",
  public: "공공기관 사이트",
  other: "가게 홈페이지 등 개별 사이트",
};
export type CitationSummary = {
  weekStart: string | null;
  /** 출처 종류별: 그 종류를 인용한 AI 답변 수 / 전체 AI 답변 수 (모든 AI 서비스 합산) */
  types: { type: string; label: string; responses: number; answers: number }[];
  domains: { domain: string; type: string | null; label: string | null; responses: number }[];
};
export function normalizeCitations(raw: unknown): CitationSummary {
  const p = CitationsResponse.safeParse(raw);
  if (!p.success) return { weekStart: null, types: [], domains: [] };
  const types = (p.data.types ?? [])
    .map((t) => {
      const bm = t.by_model ?? [];
      return {
        type: t.type,
        label: SOURCE_TYPE_LABEL[t.type] ?? t.type,
        responses: bm.reduce((s, m) => s + (m.responses ?? 0), 0),
        answers: bm.reduce((s, m) => s + (m.answers ?? 0), 0),
      };
    })
    .filter((t) => t.responses > 0)
    .sort((a, b) => b.responses - a.responses);
  const domains = (p.data.domains ?? [])
    .map((d) => ({ domain: d.domain, type: d.type ?? null, label: d.type ? (SOURCE_TYPE_LABEL[d.type] ?? d.type) : null, responses: d.responses ?? 0 }))
    .sort((a, b) => b.responses - a.responses);
  return { weekStart: p.data.week_start ?? null, types, domains };
}

// ── GET /regions ──
export const RegionsResponse = z.object({
  regions: z.array(z.object({ id: z.string(), slug: z.string(), level: z.string(), parent_id: str, name_ko: str })),
});

// ── GET /entities/search ──
const CatRef = z.object({ key: z.string(), name_ko: str });
const ScoreSummary = z.object({ inclusion_rate_4w: num, trials_4w: num, mentions_4w: num, questions: num });
export const EntitySearchResponse = z.object({
  entities: z.array(
    z.object({
      id: z.string(),
      slug: str,
      name: z.string(),
      aliases: z.array(z.string()).nullish(),
      website: str,
      region_id: str,
      categories: z.array(CatRef).nullish(),
      score_summary: ScoreSummary.nullish(),
      match: z.object({ kind: z.string(), score: num }).nullish(),
    }),
  ),
});
export type SearchEntity = z.infer<typeof EntitySearchResponse>["entities"][number];

const compact = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/**
 * 검색 결과에서 "이 가게"로 볼 수 있는 항목을 고른다.
 * 의미 유사(semantic) 매치는 다른 가게일 수 있어 제외하고,
 * 이름이 같거나(exact) 이름·별칭·발음 매치이면서 선택한 업종 계열에 속한 것만 인정한다.
 */
export function pickEntity(raw: unknown, name: string, categoryKeys: Set<string>): SearchEntity | null {
  const p = EntitySearchResponse.safeParse(raw);
  if (!p.success) return null;
  const inCat = (e: SearchEntity) => (e.categories ?? []).some((c) => categoryKeys.has(c.key));
  const sameName = (e: SearchEntity) => compact(e.name) === compact(name) || (e.aliases ?? []).some((a) => compact(a) === compact(name));
  const nameKinds = new Set(["exact", "name", "alias", "sound"]);
  const cands = p.data.entities.filter((e) => nameKinds.has(e.match?.kind ?? "") || sameName(e));
  const score = (e: SearchEntity) => (inCat(e) ? 2 : 0) + (sameName(e) || e.match?.kind === "exact" ? 1 : 0);
  const best = cands.filter((e) => inCat(e) || sameName(e) || e.match?.kind === "exact").sort((a, b) => score(b) - score(a))[0];
  return best ?? null;
}

// ── GET /entities/{id}/overview ──
const OverviewResponse = z.object({
  entity: z.object({ id: z.string(), name: z.string(), website: str, score_summary: ScoreSummary.nullish(), region: z.object({ name_ko: str }).nullish() }),
  categories: z.array(z.object({ key: z.string(), name_ko: str, rank: num, total: num, mentions_4w: num, questions: num })).nullish(),
  questions: z.array(z.object({ text: z.string(), status: str })).nullish(),
  sources: z.array(z.object({ domain: z.string(), type: str, answers: num })).nullish(),
  regions: z.array(z.object({ region_id: str, region_slug: str, category_key: str, rank: num, week_start: str })).nullish(),
  partial: z.array(z.string()).nullish(),
});
export type OverviewSummary = {
  entityName: string;
  /** 전국 카테고리 순위 (선택 업종 계열 중 가장 가까운 것) */
  categoryRank: { key: string; name: string | null; rank: number; total: number | null; mentions4w: number | null } | null;
  inclusionRate4w: number | null;
  trials4w: number | null;
  mentions4w: number | null;
  /** overview 에서 확인된 지역 순위만 */
  regionRanks: { regionId: string | null; regionSlug: string | null; categoryKey: string | null; rank: number; weekStart: string | null }[];
  mentionedQuestions: string[];
  /** 공개 정보에 적힌 홈페이지 주소. 적혀 있지 않으면 null (홈페이지가 없다는 뜻은 아니다) */
  website: string | null;
  /** 이 가게를 답한 AI 답변이 참고한 사이트 수. 이번 응답에서 읽지 못했으면(partial) null */
  sourceCount: number | null;
};
/** 주소처럼 생긴 값(공백 없이 점이 들어간 문자열)만 홈페이지로 인정한다. */
export function cleanWebsite(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  return /^(https?:\/\/)?[^\s./]+(\.[^\s./]+)+(\/\S*)?$/i.test(s) ? s : null;
}
export function normalizeOverview(raw: unknown, categoryKey: string, categoryKeys: Set<string>): OverviewSummary | null {
  const p = OverviewResponse.safeParse(raw);
  if (!p.success) return null;
  const cats = (p.data.categories ?? []).filter((c) => categoryKeys.has(c.key) && typeof c.rank === "number");
  const c = cats.find((x) => x.key === categoryKey) ?? cats[0];
  const s = p.data.entity.score_summary;
  return {
    entityName: p.data.entity.name,
    categoryRank: c ? { key: c.key, name: c.name_ko ?? null, rank: c.rank as number, total: c.total ?? null, mentions4w: c.mentions_4w ?? null } : null,
    inclusionRate4w: s?.inclusion_rate_4w ?? null,
    trials4w: s?.trials_4w ?? null,
    mentions4w: s?.mentions_4w ?? null,
    regionRanks: (p.data.regions ?? [])
      .filter((r) => typeof r.rank === "number" && (!r.category_key || categoryKeys.has(r.category_key)))
      .map((r) => ({ regionId: r.region_id ?? null, regionSlug: r.region_slug ?? null, categoryKey: r.category_key ?? null, rank: r.rank as number, weekStart: r.week_start ?? null })),
    mentionedQuestions: (p.data.questions ?? []).filter((q) => (q.status ?? "active") === "active").map((q) => q.text).slice(0, 5),
    website: cleanWebsite(p.data.entity.website),
    sourceCount: !p.data.sources || (p.data.partial ?? []).includes("sources") ? null : p.data.sources.length,
  };
}
