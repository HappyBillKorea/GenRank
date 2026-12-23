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

// GET /runs
export const RunsResponse = z.object({
  runs: z.array(z.object({ week_start: z.string(), scope: str, status: z.string(), completed_at: str })),
});
