// GenRank 응답 → 시뮬레이터 자료. 서버에서만 부르지만 순수 함수라 테스트에서 그대로 쓴다.
// 문서에 있는 필드만 옮기고, 없는 값은 null 로 둔다.
import type { z } from "zod";
import type { EntityDetailResponse, MatrixResponse, QuestionResultsResponse } from "@/lib/genrank/schemas";
import type { AiCount, EntityQuestion, QuestionResult, Surface } from "./types";

type Matrix = z.infer<typeof MatrixResponse>;
type Detail = z.infer<typeof EntityDetailResponse>;
type QResults = z.infer<typeof QuestionResultsResponse>;

/** 매트릭스의 AI 서비스. role=scored(지수에 들어가는 AI)만 쓰고, 표시가 없으면 모두 쓴다. */
export function surfacesOf(m: Matrix | null): Surface[] {
  if (!m) return [];
  const scored = m.surfaces.filter((s) => s.role === "scored");
  return (scored.length ? scored : m.surfaces).map((s) => ({ id: s.model_id, name: s.name || s.model_id }));
}

/** 매트릭스 한 줄: AI별 cells(mentions, trials)와 total */
export function rowCounts(m: Matrix | null, id: string, surfaces: Surface[]): { ai: AiCount[]; total: { mentions: number; trials: number } } | null {
  const row = m?.rows.find((r) => r.id === id);
  if (!row) return null;
  const ai = surfaces.map((s) => {
    const c = row.cells.find((x) => x.model_id === s.id);
    return { id: s.id, mentions: c?.mentions ?? 0, trials: c?.trials ?? 0 };
  });
  const total =
    row.total && row.total.trials != null && row.total.mentions != null
      ? { trials: row.total.trials, mentions: row.total.mentions }
      : { trials: ai.reduce((t, a) => t + a.trials, 0), mentions: ai.reduce((t, a) => t + a.mentions, 0) };
  return { ai, total };
}

/** /entities/{id} 의 질문 중 이 제품군 질문(활성)만 */
export function entityQuestions(d: Detail | null, catSlugs: Set<string>): EntityQuestion[] | null {
  if (!d) return null;
  return d.questions
    .filter((q) => catSlugs.has(q.slug) && (q.status ?? "active") === "active")
    .map((q) => ({
      slug: q.slug,
      text: q.text,
      inclusionRate: q.inclusion_rate_4w ?? null,
      meanRank: q.mean_rank ?? null,
      models: (q.models ?? []).map((m) => ({ id: m.model_id, mentions: m.mentions ?? 0, trials: m.trials ?? 0, meanRank: m.mean_rank ?? null })),
      fromWeek: q.from_week ?? null,
      toWeek: q.to_week ?? null,
    }));
}

/** 매트릭스 상위 50곳 밖 후보: 이 제품군 질문들의 AI별 models(mentions, trials)를 더한다(같은 4주 기간). */
export function countsFromEntity(qs: EntityQuestion[] | null, surfaces: Surface[]): { ai: AiCount[]; total: { mentions: number; trials: number } } | null {
  if (!qs || surfaces.length === 0) return null;
  const ai = surfaces.map((s) => ({
    id: s.id,
    mentions: qs.reduce((t, q) => t + (q.models.find((m) => m.id === s.id)?.mentions ?? 0), 0),
    trials: qs.reduce((t, q) => t + (q.models.find((m) => m.id === s.id)?.trials ?? 0), 0),
  }));
  return { ai, total: { mentions: ai.reduce((t, a) => t + a.mentions, 0), trials: ai.reduce((t, a) => t + a.trials, 0) } };
}

/** 질문 결과에서 저장할 부분만 남긴다(AI 답변 원문 responses 는 쓰지 않아 저장하지 않는다). */
export function keepQuestionResult(raw: unknown): unknown {
  const o = (raw ?? {}) as Record<string, unknown>;
  return { question: o.question, week_start: o.week_start, cells_4w: o.cells_4w, entities: o.entities };
}

export function toQuestionResult(r: QResults): QuestionResult {
  return {
    slug: r.question.slug,
    text: r.question.text,
    weekStart: r.week_start ?? null,
    window: { from: r.cells_4w?.from_week ?? null, to: r.cells_4w?.to_week ?? null },
    cells: (r.cells_4w?.cells ?? []).map((c) => ({
      entityId: c.entity_id,
      modelId: c.model_id,
      trials: c.trials ?? 0,
      mentions: c.mentions ?? 0,
      meanRank: c.mean_rank ?? null,
    })),
  };
}
