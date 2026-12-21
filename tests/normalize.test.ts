import assert from "node:assert/strict";
import { test } from "node:test";
import { EntitySearchResponse, normalizeRankings } from "../src/lib/genrank/normalize";
import { outOfTen } from "../src/lib/plain";

test("순위: 문서의 필드(rank, name, previous_rank)만 읽고 순위순으로 정렬", () => {
  const r = normalizeRankings({ week_start: "2026-12-13", rankings: [{ id: "b", slug: "b", name: "둘째", rank: 2, score: 80, previous_rank: null }, { id: "a", slug: "a", name: "첫째", rank: 1, score: 90, previous_rank: 2 }] });
  assert.equal(r.weekStart, "2026-12-13");
  assert.deepEqual(r.rows.map((x) => [x.rank, x.name]), [[1, "첫째"], [2, "둘째"]]);
});

test("순위: 형식이 다른 응답은 빈 결과 (추측해서 쓰지 않는다)", () => {
  assert.deepEqual(normalizeRankings({ items: [{ title: "x" }] }).rows, []);
  assert.deepEqual(normalizeRankings(null).rows, []);
});

test("순위 응답의 total(순위가 매겨진 가게 수)을 읽는다", () => {
  assert.equal(normalizeRankings({ week_start: "2026-12-13", total: 87, rankings: [{ name: "첫째", rank: 1 }] }).total, 87);
  assert.equal(normalizeRankings({ week_start: "2026-12-13", rankings: [] }).total, null);
});

test("가게 이름 검색: 문서의 필드만 읽고, 형식이 다르면 받아들이지 않는다", () => {
  const ok = EntitySearchResponse.safeParse({ entities: [{ id: "ent_1", name: "별빛 미용실", categories: [{ key: "hair", name_ko: "미용실" }], score_summary: { trials_4w: 50, mentions_4w: 10 }, match: { kind: "exact", score: 1 } }] });
  assert.equal(ok.success, true);
  assert.equal(ok.success && ok.data.entities[0].name, "별빛 미용실");
  assert.equal(EntitySearchResponse.safeParse({ results: [] }).success, false);
  assert.equal(EntitySearchResponse.safeParse({ entities: [{ name: "id 없는 항목" }] }).success, false);
});

test("쉬운 말 변환: 10번 중 ○번", () => {
  assert.equal(outOfTen(24, 96), "10번 중 3번");
  assert.equal(outOfTen(40, 80), "10번 중 5번");
  assert.equal(outOfTen(1, 100), "10번 중 1번이 안 되게");
  assert.equal(outOfTen(0, 100), "10번 중 0번");
  assert.equal(outOfTen(5, 0), "10번 중 0번");
  assert.equal(outOfTen(120, 100), "10번 중 10번");
});
