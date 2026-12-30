// GenRank API v2 응답 모양 (문서: https://www.genrank.com/api/v2/docs.md, API 2.13.1).
// 이 서비스가 읽는 필드만 적는다. 문서에 없는 필드는 읽지 않는다.
import { z } from "zod";

const num = z.number().nullish();
const str = z.string().nullish();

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

// GET /categories  → categories[].key, questions(진행 중인 전국 질문 수)
export const CategoriesResponse = z.object({ categories: z.array(z.object({ key: z.string(), questions: num })) });

// GET /categories/{key}/graph  → sources.entities(출처를 센 브랜드), sources.links(사이트 → 브랜드)
export const CategoryGraphResponse = z.object({
  sources: z.object({ entities: z.array(z.object({ id: z.string() })), links: z.array(z.object({ domain: z.string(), entity_id: z.string(), answers: num })) }),
});

// GET /categories/{key}/history  → weeks[].methodology_version, points[](week_start, entity_id, rank)
export const CategoryHistoryResponse = z.object({
  weeks: z.array(z.object({ week_start: z.string(), methodology_version: z.string() })),
  points: z.array(z.object({ week_start: z.string(), entity_id: z.string(), rank: z.number() })),
});

// GET /entities/{id}/overview  → categories[](key, questions), co_mentions[].id, regions[](category_key, rank)
export const OverviewResponse = z.object({
  categories: z.array(z.object({ key: z.string(), questions: num })),
  co_mentions: z.array(z.object({ id: z.string(), answers: num })),
  partial: z.array(z.string()).nullish(),
});

// GET /categories/{key}/questions  → questions[](slug, text, status, region_id)
export const QuestionsResponse = z.object({ questions: z.array(z.object({ slug: z.string(), text: z.string(), status: str, region_id: str })) });

// GET /questions/results  → results[].cells_4w.cells[] (AI마다 브랜드가 나온 횟수). 답 원문은 읽지 않는다.
export const AnswersResponse = z.object({
  results: z.array(z.object({
    question: z.object({ slug: z.string() }),
    cells_4w: z.object({ cells: z.array(z.object({ model_id: z.string(), entity_id: str, trials: num, mentions: num })) }).nullish(),
    entities: z.array(z.object({ id: z.string(), name: z.string() })).nullish(),
  })),
});

// GET /runs
export const RunsResponse = z.object({
  runs: z.array(z.object({ week_start: z.string(), scope: str, status: z.string(), completed_at: str })),
});
