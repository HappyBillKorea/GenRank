import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanWebsite, normalizeCitations, normalizeOverview, normalizeQuestions, normalizeRankings, pickEntity } from "../src/lib/genrank/normalize";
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

test("순위 응답의 total(순위가 매겨진 가게 수)을 읽는다", () => {
  assert.equal(normalizeRankings({ week_start: "2026-12-13", total: 87, rankings: [{ name: "첫째", rank: 1 }] }).total, 87);
  assert.equal(normalizeRankings({ week_start: "2026-12-13", rankings: [] }).total, null);
});

test("업체 개요: 홈페이지 주소와 참고 사이트 수는 응답에 있을 때만 읽는다", () => {
  const base = { entity: { id: "e1", name: "가게", score_summary: { trials_4w: 96, mentions_4w: 24 } } };
  const full = normalizeOverview({ ...base, entity: { ...base.entity, website: "https://shop.example.test" }, sources: [{ domain: "a.test" }, { domain: "b.test" }], partial: [] }, "k", new Set(["k"]))!;
  assert.equal(full.website, "https://shop.example.test");
  assert.equal(full.sourceCount, 2);
  // 주소가 비어 있으면 "없다"가 아니라 "모른다"(null)
  assert.equal(normalizeOverview({ ...base, entity: { ...base.entity, website: null }, sources: [] }, "k", new Set(["k"]))!.website, null);
  assert.equal(normalizeOverview({ ...base, sources: [] }, "k", new Set(["k"]))!.sourceCount, 0);
  // 이번 응답에서 읽지 못한 부분(partial)과 아예 없는 필드는 0 이 아니라 null
  assert.equal(normalizeOverview({ ...base, sources: [], partial: ["sources"] }, "k", new Set(["k"]))!.sourceCount, null);
  assert.equal(normalizeOverview(base, "k", new Set(["k"]))!.sourceCount, null);
});

test("홈페이지 주소: 주소처럼 생긴 값만 인정한다", () => {
  assert.equal(cleanWebsite("https://www.shop.example.test/main"), "https://www.shop.example.test/main");
  assert.equal(cleanWebsite(" shop.example.test "), "shop.example.test");
  for (const v of ["", "  ", "없음", "http://", "가게 홈페이지", null, undefined]) assert.equal(cleanWebsite(v), null);
});
