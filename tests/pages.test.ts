import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES } from "../src/game/config";
import { factsOf } from "../src/game/facts";
import { brandPath, findTeam, genrankBrand, genrankCategory } from "../src/game/links";
import { collectable } from "../src/game/save";
import { buildSnapshot } from "../src/game/server";
import { teamsOf } from "../src/game/stats";
import { versus, VERSUS_GAMES } from "../src/game/versus";

const raw = CATEGORIES.map(({ key }, i) => ({
  key, name: `부문${i}`, aiTotal: 6, trials: 100, questions: 8,
  rows: Array.from({ length: 12 }, (_, k) => ({ id: `b${(i + k * 3) % 16}`, slug: `브랜드 ${(i + k * 3) % 16}`, name: `브랜드${(i + k * 3) % 16}`, rank: k + 1, prev: k + 3, ai: (k % 6) + 1, mentions: 60 - ((k * 7) % 40), sources: 5 + k, old: null })),
}));
const snap = buildSnapshot(raw, new Map(), "2026-12-20", "a");

test("맞대결: 같은 주면 늘 같고, 편을 바꾸면 승패만 뒤집힌다", () => {
  const [a, b] = collectable(snap), v = versus(snap, a, b), w = versus(snap, b, a), again = { ...snap, fetchedAt: "b" };
  assert.equal(v.win + v.draw + v.loss, VERSUS_GAMES);
  assert.deepEqual([w.win, w.draw, w.loss], [v.loss, v.draw, v.win]);
  const [c, d] = [a, b].map((t) => teamsOf(again).get(t.id)!), x = versus(again, c, d);
  assert.deepEqual([x.win, x.draw, x.loss], [v.win, v.draw, v.loss], "다시 받아도 같은 주면 그대로");
});
test("발견: 적은 숫자가 자료와 맞고, 근거 링크와 할 일이 있다", () => {
  const facts = factsOf(snap);
  assert.ok(facts.length >= 3);
  for (const f of facts) assert.ok(f.proof.length && f.proof.every((p) => p.href.startsWith("https://www.genrank.com/ko-kr")) && f.act.href.startsWith("/"));
  const flip = facts.find((f) => f.key === "flip")!, [, n, high, low] = flip.body.match(/답 (\d+)번 중 .+? (\d+)번, .+? (\d+)번/)!.map(Number);
  assert.ok(n === 100 && high > low);
});
test("주소: 이름과 id 로 찾고, slug 가 없으면 GenRank 브랜드 주소를 지어내지 않는다", () => {
  const t = collectable(snap)[0];
  assert.equal(findTeam(snap, brandPath(t).split("/")[2])!.id, t.id);
  assert.equal(findTeam(snap, t.id)!.id, t.id);
  assert.equal(findTeam(snap, "%E0%A4%A"), null);
  assert.equal(genrankBrand(null), null);
  assert.equal(genrankCategory("places-cafes"), "https://www.genrank.com/ko-kr/c/places-cafes");
});
