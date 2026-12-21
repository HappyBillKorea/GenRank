// GenRank API v2 응답(문서: https://www.genrank.com/api/v2/docs.md) → 화면용 형태.
// 캐시에는 원본 응답을 저장하고, 읽을 때 이 함수들로 정규화한다. 단골집 지도가 쓰는 응답만 둔다.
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
