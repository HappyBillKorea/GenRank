import assert from "node:assert/strict";
import { test } from "node:test";
import { isKeywordKey, keywordOf, keywordOption } from "../src/lib/category-key";

test("목록에 없는 업종은 입력한 이름 그대로 선택지로 만든다", () => {
  const o = keywordOption("  필라테스 ");
  assert.equal(o.key, "kw:필라테스");
  assert.equal(o.name, "필라테스");
  assert.deepEqual(o.top3, []); // 순위 자료는 지어내지 않는다
  assert.equal(o.weekStart, null);
});

test("이름 선택지와 GenRank 카테고리 key 를 구분한다", () => {
  assert.equal(isKeywordKey("kw:미용실"), true);
  assert.equal(isKeywordKey("services-beauty-hair"), false);
  assert.equal(keywordOf("kw: 미용실 "), "미용실");
  assert.equal(keywordOption("가".repeat(100)).name.length, 40); // 너무 긴 입력은 자른다
});
