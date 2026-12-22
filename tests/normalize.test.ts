import { test } from "node:test";
import assert from "node:assert/strict";
import { MatrixResponse, QuestionResultsResponse, EntityDetailResponse } from "../src/lib/genrank/schemas";
import { countsFromEntity, entityQuestions, keepQuestionResult, rowCounts, surfacesOf, toQuestionResult } from "../src/lib/sim/normalize";
import { buildCatalog } from "../src/lib/catalog";

const matrix = MatrixResponse.parse({
  window: { from_week: "2026-11-29", to_week: "2026-12-20" },
  surfaces: [
    { model_id: "a", name: "A", role: "scored", weight: 0.5 },
    { model_id: "b", name: "B", role: "scored", weight: 0.5 },
    { model_id: "z", name: "Z", role: "observed", weight: 0 },
  ],
  rows: [{ id: "e1", slug: "e1", name: "E1", rank: 1, cells: [{ model_id: "a", trials: 10, mentions: 4 }, { model_id: "b", trials: 10, mentions: 0 }, { model_id: "z", trials: 10, mentions: 9 }], total: { trials: 20, mentions: 4 } }],
});

test("매트릭스: scored AI 만, cells 와 total 을 그대로 옮긴다", () => {
  const s = surfacesOf(matrix);
  assert.deepEqual(s.map((x) => x.id), ["a", "b"]);
  const r = rowCounts(matrix, "e1", s)!;
  assert.deepEqual(r.ai, [{ id: "a", mentions: 4, trials: 10 }, { id: "b", mentions: 0, trials: 10 }]);
  assert.deepEqual(r.total, { trials: 20, mentions: 4 });
  assert.equal(rowCounts(matrix, "nope", s), null);
});

test("질문 결과: AI 답변 원문은 저장하지 않고 cells_4w 만 쓴다", () => {
  const raw = { question: { slug: "q", text: "질문", status: "active" }, week_start: "2026-12-20", responses: [{ response_text: "x".repeat(1000) }], cells_4w: { from_week: "2026-11-29", to_week: "2026-12-20", cells: [{ entity_id: "e1", model_id: "a", trials: 4, mentions: 2, mean_rank: 1.5 }] }, entities: [] };
  const kept = keepQuestionResult(raw) as Record<string, unknown>;
  assert.equal("responses" in kept && kept.responses !== undefined, false);
  const r = toQuestionResult(QuestionResultsResponse.parse(kept));
  assert.deepEqual(r.cells, [{ entityId: "e1", modelId: "a", trials: 4, mentions: 2, meanRank: 1.5 }]);
});

test("브랜드 상세: 이 제품군 질문만, inclusion_rate_4w·mean_rank·models", () => {
  const d = EntityDetailResponse.parse({
    entity: { id: "e9", slug: "e9", name: "E9" },
    questions: [
      { slug: "q1", text: "질문1", status: "active", from_week: "2026-11-29", to_week: "2026-12-20", inclusion_rate_4w: 0.25, mean_rank: 2, models: [{ model_id: "a", trials: 4, mentions: 2, mean_rank: 2 }] },
      { slug: "other", text: "다른 제품군", status: "active", inclusion_rate_4w: 1, mean_rank: 1, models: [] },
    ],
  });
  const qs = entityQuestions(d, new Set(["q1"]))!;
  assert.equal(qs.length, 1);
  assert.equal(qs[0].inclusionRate, 0.25);
  const c = countsFromEntity(qs, [{ id: "a", name: "A" }, { id: "b", name: "B" }])!;
  assert.deepEqual(c.total, { mentions: 2, trials: 4 });
});

test("제품군 목록: 제품 갈래 중 브랜드가 있는 것만, 주소는 이름", () => {
  const e = buildCatalog({ categories: [
    { key: "products", name_ko: "제품", brands: 0 },
    { key: "products-baby-stroller", name_ko: "유모차", brands: 12, level: 2, parent_key: "products-baby" },
    { key: "products-x-earbuds", name_ko: "무선 이어폰", brands: 5 },
    { key: "products-y-earbuds", name_ko: "무선 이어폰", brands: 9 },
    { key: "services-health-dental", name_ko: "치과", brands: 30 },
    { key: "products-empty", name_ko: "빈 것", brands: 0 },
  ] });
  assert.deepEqual(e.map((x) => [x.name, x.slug]).sort(), [["무선 이어폰", "products-x-earbuds"], ["무선 이어폰", "무선이어폰"], ["유모차", "유모차"]].sort());
});
