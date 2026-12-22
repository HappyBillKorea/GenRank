// GenRank API v2 응답 모양 (문서: https://www.genrank.com/api/v2/docs.md, API 2.13.1).
// 이 서비스가 읽는 필드만 적는다. 문서에 없는 필드는 읽지 않는다.
import { z } from "zod";

const num = z.number().nullish();
const str = z.string().nullish();

// GET /categories
export const CategoriesResponse = z.object({
  categories: z.array(
    z.object({
      key: z.string(),
      name_ko: str,
      level: num,
      parent_key: str,
      questions: num,
      brands: num,
    }),
  ),
});

// GET /categories/{key}/rankings  → rankings[].rank, rankings[].previous_rank, week_start, previous_week, total
export const RankingsResponse = z.object({
  category: z.object({ key: z.string(), name_ko: str }).nullish(),
  week_start: str,
  previous_week: str,
  total: num,
  rankings: z.array(z.object({ id: z.string(), slug: str, name: z.string(), rank: z.number(), previous_rank: num })),
});

// GET /categories/{key}/matrix  → surfaces[], rows[].cells[] (model_id, trials, mentions), rows[].total (trials, mentions), window
export const MatrixResponse = z.object({
  window: z.object({ from_week: str, to_week: str }).nullish(),
  surfaces: z.array(z.object({ model_id: z.string(), name: str, role: str, weight: num })),
  rows: z.array(
    z.object({
      id: z.string(),
      slug: str,
      name: z.string(),
      rank: num,
      cells: z.array(z.object({ model_id: z.string(), trials: num, mentions: num })),
      total: z.object({ trials: num, mentions: num }).nullish(),
    }),
  ),
});

// GET /categories/{key}/questions  → questions[].slug, text, status, weeks_measured
export const CategoryQuestionsResponse = z.object({
  questions: z.array(z.object({ slug: z.string(), text: z.string(), status: str, weeks_measured: num })),
  total: num,
});

// GET /questions/{slug}/results  → cells_4w.cells[] (entity_id, model_id, trials, mentions, mean_rank)
export const QuestionResultsResponse = z.object({
  question: z.object({ slug: z.string(), text: z.string(), status: str }),
  week_start: str,
  cells_4w: z
    .object({
      from_week: str,
      to_week: str,
      cells: z.array(z.object({ entity_id: z.string(), model_id: z.string(), trials: num, mentions: num, mean_rank: num })),
    })
    .nullish(),
  entities: z.array(z.object({ id: z.string(), slug: str, name: z.string() })).nullish(),
});

// GET /entities/search
export const EntitySearchResponse = z.object({
  entities: z.array(
    z.object({
      id: z.string(),
      slug: str,
      name: z.string(),
      aliases: z.array(z.string()).nullish(),
      categories: z.array(z.object({ key: z.string(), name_ko: str })).nullish(),
      match: z.object({ kind: z.string(), score: num }).nullish(),
    }),
  ),
});

// GET /entities/{id}  → questions[] (slug, text, status, from_week, to_week, inclusion_rate_4w, mean_rank, models[])
export const EntityDetailResponse = z.object({
  entity: z.object({ id: z.string(), slug: str, name: z.string() }),
  questions: z.array(
    z.object({
      slug: z.string(),
      text: z.string(),
      status: str,
      from_week: str,
      to_week: str,
      inclusion_rate_4w: num,
      mean_rank: num,
      models: z.array(z.object({ model_id: z.string(), trials: num, mentions: num, mean_rank: num })).nullish(),
    }),
  ),
});

// GET /runs
export const RunsResponse = z.object({
  runs: z.array(z.object({ week_start: z.string(), scope: str, status: z.string(), completed_at: str })),
});
