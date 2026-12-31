import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { alike, saidOf } from "../src/game/asks";
import { CATEGORIES } from "../src/game/config";
import { factsOf } from "../src/game/facts";
import { brandPath, findTeam, genrankBrand, genrankCategory } from "../src/game/links";
import { collectable } from "../src/game/save";
import { addVotes, buildSnapshot, squareVotes } from "../src/game/server";
import { teamsOf } from "../src/game/stats";
import { buildTable } from "../src/game/table";
import { exampleOf, versus, VERSUS_GAMES } from "../src/game/versus";
import { divideOf } from "../src/game/votes";

const raw = CATEGORIES.map(({ key }, i) => ({
  key, name: `부문${i}`, aiTotal: 6, trials: 100, questions: 8,
  rows: Array.from({ length: 12 }, (_, k) => ({ id: `b${(i + k * 3) % 16}`, slug: `브랜드 ${(i + k * 3) % 16}`, name: `브랜드${(i + k * 3) % 16}`, rank: k * 3 + 1, prev: k + 3, ai: (k % 6) + 1, mentions: 60 - ((k * 7) % 40), sources: 5 + k, old: null })),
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
  assert.ok(facts.length >= 2);
  for (const f of facts) assert.ok(f.proof.length && f.proof.every((p) => p.href.startsWith("https://www.genrank.com/ko-kr")) && f.play.href.startsWith("/?a=") && f.nums.length >= 2 && f.why.length > 10);
  const far = facts.find((f) => f.key === "far")!, t = teamsOf(snap).get(far.teams[0])!;
  assert.ok(t.cards[0].rank === 1 && far.title.includes(`${t.cards.at(-1)!.rank}위`));
});
test("주소: 이름과 id 로 찾고, slug 가 없으면 GenRank 브랜드 주소를 지어내지 않는다", () => {
  const t = collectable(snap)[0];
  assert.equal(findTeam(snap, brandPath(t).split("/")[2])!.id, t.id);
  assert.equal(findTeam(snap, t.id)!.id, t.id);
  assert.equal(findTeam(snap, "%E0%A4%A"), null);
  assert.equal(genrankBrand(null), null);
  assert.equal(genrankCategory("places-cafes"), "https://www.genrank.com/ko-kr/c/places-cafes");
});
test("모두 붙여 보기: 표의 승패가 맞물리고, 다른 주의 표는 쓰지 않는다", async () => {
  const table = await buildTable(snap, undefined, 5), sum = (k: "win" | "loss") => table.rows.reduce((n, r) => n + r[k], 0);
  assert.equal(sum("win"), sum("loss"));
  assert.ok(table.rows.every((r) => r.win + r.draw + r.loss === 4 * VERSUS_GAMES));
  assert.ok(!factsOf(snap, { table: { ...table, week: "2026-12-13" }, votes: null }).some((f) => ["quiet", "upset"].includes(f.key)));
});
test("의견 갈림: 매트릭스의 칸을 그대로 옮기고, 지수는 가장 갈린 부문의 언급률 차이다", () => {
  const cell = (model_id: string, mentions: number, trials: number) => ({ model_id, mentions, trials }), ids: string[] = [], [t] = collectable(snap), [c1, c2] = t.cards;
  const surfaces = [{ model_id: "a", name: "가" }, { model_id: "b", name: "나" }, { model_id: "o", name: "관찰", role: "observed" }];
  const m1 = { surfaces, rows: [{ id: t.id, name: t.name, cells: [cell("a", 16, 28), cell("b", 0, 28), cell("o", 9, 9)] }] };
  const m2 = { surfaces: [...surfaces, { model_id: "c", name: "다" }], rows: [{ id: t.id, name: t.name, cells: [cell("a", 10, 40), cell("b", 6, 40), cell("c", 5, 5)] }, { id: "없는 팀", name: "x", cells: [] }] };
  const v = { v: 1 as const, week: snap.week, models: [] as string[], cats: {} };
  addVotes(v, ids, c1.cat, m1, new Set([t.id]));
  addVotes(v, ids, c2.cat, m2, new Set([t.id]));
  const all = squareVotes(v), d = divideOf(t, all)!;
  assert.deepEqual(all.models, ["가", "나", "다"], "순위에 쓰지 않는 관찰용 AI는 세지 않는다");
  assert.deepEqual(all.cats[c1.cat as never], { trials: [28, 28, 0], rows: { [t.id]: [16, 0, 0] } });
  assert.deepEqual([d.index, d.card.cat], [57, c1.cat]);
  assert.deepEqual(d.votes, [{ name: "가", mentions: 16, trials: 28 }, { name: "나", mentions: 0, trials: 28 }]);
  assert.deepEqual(d.total, [{ name: "가", mentions: 26, trials: 68 }, { name: "나", mentions: 6, trials: 68 }], "10번보다 적게 물은 AI는 뺀다");
  const fact = factsOf(snap, { table: null, votes: all }).find((f) => f.key === "split")!;
  assert.ok(fact.body.includes("28번 중 16번") && fact.body.includes("28번 중 0번") && fact.title.includes("57") && fact.play.href.startsWith(`/?a=${t.id}`));
  assert.ok(!factsOf(snap, { table: null, votes: { ...all, week: "2026-12-13" } }).some((f) => f.key === "split"), "다른 주의 자료는 쓰지 않는다");
  assert.equal(divideOf(t, null), null);
});

test("묻는 말: 두 질문 모두에 나온 이름만 견주고, 제품 이름이 섞이면 세지 않는다", () => {
  const asks = { k: [["a", "요가복 브랜드 추천해 줘"], ["b", "남자 운동복 브랜드 추천해 줘"], ["c", "수영복 추천"]] as [string, string][] };
  const row = (n: number, more: [string, string, number, number][] = []) => ({ trials: 24, ai: 6, rows: [...(n ? [["x", "엘지전자", n, 5] as [string, string, number, number]] : []), ...more] });
  const got = saidOf({ id: "x", name: "엘지전자" }, "k", asks, { week: "w", q: { a: row(22), b: row(5, [["y", "나이키", 4, 4]]), c: row(0, [["z", "엘지 냉장고", 9, 4]]) } });
  assert.deepEqual(got.map((g) => [g.slug, g.n]), [["a", 22], ["b", 5]], "그 브랜드의 제품이 나온 질문은 0번이라고 하지 않는다");
  assert.ok(alike("요가복 브랜드 추천해 줘", "남자 운동복 브랜드 추천해 줘") > alike("요가복 브랜드 추천해 줘", "수영복 추천"));
});
test("실제 예시: 뒤집힌 판의 점수는 같은 난수로 다시 계산해도 같고, 100판의 합이 맞다", () => {
  const [a, b] = collectable(snap), e = exampleOf(snap, a, b), v = versus(snap, a, b);
  assert.deepEqual([e.win, e.draw, e.loss], [v.win, v.draw, v.loss]);
  assert.ok(e.win + e.draw + e.loss === VERSUS_GAMES && e.saved <= e.lost && e.lost <= VERSUS_GAMES / 2);
  if (e.turn) assert.ok(e.turn.auto[0] < e.turn.auto[1] && e.turn.led[0] > e.turn.led[1] && e.turn.from !== e.turn.to);
});
test("화면을 만든 방식에 적은 색은 실제로 쓰는 색이다", () => {
  const css = readdirSync("src/app/styles").map((f) => readFileSync(`src/app/styles/${f}`, "utf8")).join("");
  for (const f of ["src/game/ui/Landing.tsx", "README.md"]) for (const c of new Set(readFileSync(f, "utf8").match(/#[0-9a-f]{6}\b/g))) assert.ok(css.includes(c), `${f} ${c}`);
});
