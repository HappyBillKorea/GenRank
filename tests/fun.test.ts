import assert from "node:assert/strict";
import { test } from "node:test";
import { composeAnswer, duelCells, findListedRank, hasBatchim, josa, missionStorageKey, rankChange, titleMessage, titleTier, TITLE_LABEL } from "../src/lib/fun";

const ROWS = [
  { rank: 1, name: "준오헤어" }, { rank: 2, name: "리안헤어" }, { rank: 3, name: "제니하우스" },
  { rank: 4, name: "Lloydbomb" }, { rank: 5, name: "이철헤어커커" }, { rank: 12, name: "박승철 헤어스투디오" },
];

test("칭호는 순위로만 정한다: 1~3위 / 4~10위 / 그 밖", () => {
  assert.equal(TITLE_LABEL[titleTier(1)], "AI 단골 가게");
  assert.equal(TITLE_LABEL[titleTier(3)], "AI 단골 가게");
  assert.equal(TITLE_LABEL[titleTier(4)], "AI가 알아보는 가게");
  assert.equal(TITLE_LABEL[titleTier(10)], "AI가 알아보는 가게");
  assert.equal(TITLE_LABEL[titleTier(11)], "아직 발견 전인 가게");
  assert.equal(TITLE_LABEL[titleTier(null)], "아직 발견 전인 가게");
  assert.equal(TITLE_LABEL[titleTier(0)], "아직 발견 전인 가게");
});

test("순위 목록에서는 같은 이름만 같은 가게로 본다", () => {
  assert.equal(findListedRank("준오 헤어", ROWS), 1); // 띄어쓰기만 다름
  assert.equal(findListedRank("lloydbomb", ROWS), 4); // 대소문자만 다름
  assert.equal(findListedRank("준오헤어 홍대점", ROWS), null); // 지점명이 붙으면 다른 이름
  assert.equal(findListedRank("달빛가위 미용실", ROWS), null);
  assert.equal(findListedRank("  ", ROWS), null);
});

test("칭호 아래 문구: 확인된 사실만 말하고, 순위가 오른다고 약속하지 않는다", () => {
  assert.match(titleMessage({ rank: 2, found: true, coverage: 20 }, "미용실"), /미용실 전국 2위/);
  assert.match(titleMessage({ rank: 15, found: true, coverage: 20 }, "미용실"), /전국 15위/);
  assert.match(titleMessage({ rank: null, found: null, coverage: 20 }, "미용실"), /상위 20곳에 아직 이름이 없어요/);
  assert.match(titleMessage({ rank: null, found: false, coverage: 20 }, "미용실"), /이번 집계에서는 AI 답변에 이름이 없었어요/);
  for (const s of [{ rank: 1, found: true, coverage: 20 }, { rank: null, found: null, coverage: 20 }, { rank: null, found: false, coverage: null }, { rank: null, found: true, coverage: null }])
    assert.doesNotMatch(titleMessage(s, "미용실"), /보장|반드시|오릅니다|나옵니다/);
});

test("조사: 받침에 맞추고, 한글로 끝나지 않으면 둘 다 적는다", () => {
  assert.equal(hasBatchim("미용실"), true);
  assert.equal(hasBatchim("치과"), false);
  assert.equal(hasBatchim("Unistella"), null);
  assert.equal(josa("식당", "은", "는"), "식당은");
  assert.equal(josa("카페 및 베이커리", "은", "는"), "카페 및 베이커리는");
  assert.equal(josa("PT", "은", "는"), "PT은(는)");
});

test("AI 답변 예시: 실제 순위의 가게 이름만 쓰고, 전국 기준임을 문장에 밝힌다", () => {
  const d = composeAnswer({ categoryName: "미용실", region: "서울 마포구", top: ROWS, shopName: "달빛가위 미용실" })!;
  assert.equal(d.question, "서울 마포구 미용실 추천해줘");
  assert.equal(d.answer, "전국 기준으로 AI 답변에 가장 자주 나오는 미용실은 준오헤어, 리안헤어, 제니하우스 순이에요. Lloydbomb, 이철헤어커커도 함께 이름이 나와요.");
  assert.equal(d.mentioned, false);
  assert.ok(!d.answer.includes("달빛가위")); // 순위에 없는 가게는 넣지 않는다
  assert.ok(!d.answer.includes("박승철")); // 상위 5곳까지만

  const mine = composeAnswer({ categoryName: "미용실", top: ROWS, shopName: "리안 헤어" })!;
  assert.equal(mine.question, "미용실 추천해줘"); // 지역을 고르지 않았으면 지역 없이
  assert.equal(mine.mentioned, true);

  assert.equal(composeAnswer({ categoryName: "치과", top: [{ rank: 1, name: "가상치과" }], shopName: "x" })!.answer, "전국 기준으로 AI 답변에 가장 자주 나오는 치과는 가상치과 한 곳이에요.");
  assert.equal(composeAnswer({ categoryName: "미용실", top: [], shopName: "x" }), null); // 순위 자료가 없으면 만들지 않는다
});

test("순위 변동: 지난 기록과 비교할 수 있을 때만 말한다", () => {
  const cur = (rank: number | null, coverage: number | null = 20) => ({ weekStart: "2026-12-13", rank, coverage });
  const prev = (rank: number | null, coverage: number | null = 20, weekStart = "2026-12-06") => ({ weekStart, rank, coverage });
  assert.deepEqual(rankChange(prev(4), cur(2)), { kind: "up", text: "지난주보다 2계단 올랐어요" });
  assert.deepEqual(rankChange(prev(2), cur(5)), { kind: "down", text: "지난주보다 3계단 내려갔어요" });
  assert.deepEqual(rankChange(prev(3), cur(3)), { kind: "same", text: "지난주와 같은 순위예요" });
  assert.equal(rankChange(prev(8, 20, "2026-11-29"), cur(6))!.text, "지난번 확인 때보다 2계단 올랐어요"); // 2주 전 기록
  assert.equal(rankChange(prev(null), cur(7))!.kind, "new");
  assert.equal(rankChange(prev(null, 20), cur(57, null)), null); // 지난번엔 20위까지만 봤으므로 새로 들어왔다고 할 수 없다
  assert.equal(rankChange(prev(8), cur(null))!.kind, "out");
  assert.equal(rankChange(prev(57, null), cur(null, 20)), null); // 이번엔 20위까지만 봤으므로 빠졌다고 할 수 없다
  assert.equal(rankChange(prev(null), cur(null)), null);
  assert.equal(rankChange(prev(4, 20, "2026-12-13"), cur(2)), null); // 같은 주 기록은 비교 대상이 아니다
});

test("대결 카드: 자료가 없는 칸은 '확인 안 됨', 지어내지 않는다", () => {
  assert.deepEqual(duelCells(null), {
    homepage: { mark: "unknown", text: "확인 안 됨" }, info: { mark: "unknown", text: "확인 안 됨" }, answers: { mark: "unknown", text: "확인 안 됨" },
  });
  const full = duelCells({ website: "https://example.test", sourceCount: 7, mentions4w: 68, trials4w: 96 });
  assert.deepEqual(full.homepage, { mark: "yes", text: "있음" });
  assert.deepEqual(full.info, { mark: "yes", text: "AI가 참고한 사이트 7곳" });
  assert.deepEqual(full.answers, { mark: "yes", text: "10번 중 7번" });
  const partial = duelCells({ website: null, sourceCount: 0, mentions4w: 0, trials4w: 96 });
  assert.equal(partial.homepage.mark, "unknown"); // 주소 정보가 없다고 홈페이지가 없다고 하지 않는다
  assert.equal(partial.info.mark, "no");
  assert.deepEqual(partial.answers, { mark: "no", text: "10번 중 0번" });
  assert.equal(duelCells({ website: null, sourceCount: null, mentions4w: 3, trials4w: 0 }).answers.mark, "unknown");
  assert.equal(duelCells(null, { absent: true }).answers.mark, "no");
});

test("미션 저장 이름은 가게 이름+업종 기준", () => {
  assert.equal(missionStorageKey("달빛가위 미용실", "services-beauty-hair"), missionStorageKey("달빛가위미용실", "services-beauty-hair"));
  assert.notEqual(missionStorageKey("달빛가위 미용실", "services-beauty-hair"), missionStorageKey("달빛가위 미용실", "places-cafes"));
});
