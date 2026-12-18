import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeCitations, normalizeQuestions, normalizeRankings, pickEntity } from "../src/lib/genrank/normalize";
import { outOfTen } from "../src/lib/plain";

const cat = (key: string) => ({ key, name_ko: key });
const entity = (name: string, kind: string, key = "hair") => ({
  id: `ent_${name}`, slug: name, name, aliases: [], region_id: null, categories: [cat(key)],
  score_summary: { inclusion_rate_4w: 0.2, trials_4w: 50, mentions_4w: 10, questions: 3 }, match: { kind, score: 1 },
});

test("순위: 문서의 필드(rank, name, previous_rank)만 읽고 순위순으로 정렬", () => {
  const r = normalizeRankings({ week_start: "2026-12-13", rankings: [{ id: "b", slug: "b", name: "둘째", rank: 2, score: 80, previous_rank: null }, { id: "a", slug: "a", name: "첫째", rank: 1, score: 90, previous_rank: 2 }] });
  assert.equal(r.weekStart, "2026-12-13");
  assert.deepEqual(r.rows.map((x) => [x.rank, x.name]), [[1, "첫째"], [2, "둘째"]]);
});

test("순위: 형식이 다른 응답은 빈 결과 (추측해서 쓰지 않는다)", () => {
  assert.deepEqual(normalizeRankings({ items: [{ title: "x" }] }).rows, []);
  assert.deepEqual(normalizeRankings(null).rows, []);
});

test("질문: 지역 한정 질문과 종료된 질문은 전국 대표 질문에서 뺀다", () => {
  const qs = normalizeQuestions({ questions: [
    { id: "1", slug: "1", text: "미용실 추천", intent: "best", status: "active", region_id: null, rank: { score: 5 } },
    { id: "2", slug: "2", text: "마포구 미용실", intent: "best", status: "active", region_id: "reg_mapo", rank: { score: 9 } },
    { id: "3", slug: "3", text: "옛 질문", intent: "best", status: "retired", region_id: null, rank: { score: 9 } },
  ] });
  assert.deepEqual(qs.map((q) => q.text), ["미용실 추천"]);
});

test("참고 사이트: 유형별 건수를 합산하고 쉬운 이름을 붙인다", () => {
  const c = normalizeCitations({ week_start: "2026-12-13", types: [
    { type: "directory", by_model: [{ model_id: "a", responses: 22, questions: 5, answers: 40 }, { model_id: "b", responses: 18, questions: 5, answers: 40 }] },
    { type: "media", by_model: [{ model_id: "a", responses: 0, questions: 0, answers: 40 }] },
  ], domains: [] });
  const dir = c.types.find((t) => t.type === "directory")!;
  assert.equal(dir.responses, 40);
  assert.equal(dir.answers, 80);
  assert.ok(!/인용|디렉터리/.test(dir.label));
  assert.ok(!c.types.some((t) => t.type === "media")); // 0건은 보여주지 않는다
});

test("업체 검색: 이름이 다른 '의미 유사' 결과를 내 가게로 오인하지 않는다", () => {
  const keys = new Set(["hair"]);
  assert.equal(pickEntity({ entities: [entity("전혀다른가게", "semantic")] }, "별빛미용실", keys), null);
  assert.equal(pickEntity({ entities: [entity("별빛 미용실", "exact")] }, "별빛미용실", keys)?.name, "별빛 미용실");
  assert.equal(pickEntity({ entities: [] }, "별빛미용실", keys), null);
});

test("업체 검색: 같은 이름이 여럿이면 선택한 업종의 가게를 고른다", () => {
  const picked = pickEntity({ entities: [entity("별빛", "exact", "cafe"), entity("별빛", "exact", "hair")] }, "별빛", new Set(["hair"]));
  assert.deepEqual(picked?.categories?.map((c) => c.key), ["hair"]);
});

test("쉬운 말 변환: 10번 중 ○번", () => {
  assert.equal(outOfTen(24, 96), "10번 중 3번");
  assert.equal(outOfTen(40, 80), "10번 중 5번");
  assert.equal(outOfTen(1, 100), "10번 중 1번이 안 되게");
  assert.equal(outOfTen(0, 100), "10번 중 0번");
  assert.equal(outOfTen(5, 0), "10번 중 0번");
  assert.equal(outOfTen(120, 100), "10번 중 10번");
});
