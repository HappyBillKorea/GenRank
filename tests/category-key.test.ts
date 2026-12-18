import assert from "node:assert/strict";
import { test } from "node:test";
import { isKeywordKey, keywordOf, keywordOption, pickCategoryByName } from "../src/lib/category-key";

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

test("업종 이름은 같은 이름 → 그 이름으로 시작 → 포함 순으로 연결한다", () => {
  const cats = [
    { key: "products-beauty-nails", nameKo: "네일 케어", brands: 90 },
    { key: "services-beauty-nails", nameKo: "네일샵", brands: 30 },
    { key: "places-study-cafes", nameKo: "스터디카페 및 독서실", brands: 80 },
    { key: "places-cafes", nameKo: "카페 및 베이커리", brands: 40 },
    { key: "services-education-music", nameKo: "음악학원", brands: 50 },
    { key: "services-education-math", nameKo: "수학학원", brands: 20 },
    { key: "places-dining", nameKo: "식당", brands: 60 },
  ];
  assert.equal(pickCategoryByName("네일샵", cats)?.key, "services-beauty-nails"); // 업체 수가 더 많은 화장품 분류에 끌려가지 않는다
  assert.equal(pickCategoryByName("카페", cats)?.key, "places-cafes"); // 이름이 그 말로 시작하는 쪽이 먼저
  assert.equal(pickCategoryByName(" 식당 ", cats)?.key, "places-dining");
  assert.equal(pickCategoryByName("학원", cats)?.key, "services-education-music"); // 포함만 되면 업체 수가 많은 쪽
  assert.equal(pickCategoryByName("음식점", cats), null); // 없는 이름은 지어내지 않는다
  assert.equal(pickCategoryByName("", cats), null);
});
