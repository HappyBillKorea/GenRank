import { test } from "node:test";
import assert from "node:assert/strict";
import { ODDS, positionOf, SQUAD_CATEGORIES } from "../src/game/config";
import { attack, changeFormation, createMatch, makeTeam, oddsOf, rand, substitute, type Match } from "../src/game/engine";
import { autoDeck, addCards, deckReady, myTeam, newSave, parseSave, poolOf, pull, rivalTeam, settle, starterPack, syncWeek, weeklyForm, type Save } from "../src/game/save";
import { buildCategory } from "../src/game/server";
import { baseOf, formOf, rarityOf, staminaOf, statsOf, type CardData, type Snapshot } from "../src/game/stats";

// 계산 규칙만 확인하는 시험용 자료. 화면·운영에는 쓰지 않는다.
const snapOf = (week: string, shift = 0): Snapshot => ({
  week, fetchedAt: "", stale: false,
  cats: SQUAD_CATEGORIES.map((key) => ({ key, name: key, aiTotal: 6, rows: Array.from({ length: 50 }, (_, i) => [`b${(i + shift) % 50}`, `시험 ${key} ${(i + shift) % 50}`, i + 1, i + 2, 6 - (i % 5)]) })),
});
const snap = snapOf("2026-12-20");
const rng = (seed: number) => { const s = { seed }; return () => rand(s); };
const starter = (seed = 1): Save => autoDeck(addCards(newSave(snap), starterPack(snap, rng(seed)), 1));
const card = (cat: string, rank: number, ai = 6, prev: number | null = rank): CardData => ({ id: `${cat}:${rank}`, name: `${rank}`, cat, rank, prev, ai, aiTotal: 6 });

test("능력치 공식", () => {
  assert.deepEqual([1, 2, 3, 12, 13, 50].map(baseOf), [99, 96, 92, 56, 55, 55]);
  assert.deepEqual([formOf(1, 3), formOf(9, 2), formOf(1, 30), formOf(5, null)], [4, -10, 10, 0]);
  assert.deepEqual([staminaOf(6, 6), staminaOf(3, 6), staminaOf(0, 6)], [100, 75, 50]);
  assert.deepEqual([1, 2, 3, 4, 6, 7].map(rarityOf), ["legend", "epic", "epic", "rare", "rare", "common"]);
  const s = (cat: string) => { const x = statsOf(card(cat, 2)); return [x.pos, x.atk, x.def]; };
  assert.deepEqual(s("products-fashion-bags"), ["FW", 102, 90]);
  assert.deepEqual(s("services-financial-banks"), ["DF", 90, 102]);
  assert.deepEqual(s("content-film-korean"), ["MF", 98, 98]);
  assert.deepEqual(s("orgs-government"), ["GK", 96, 104]);
});

test("포지션: 가장 길게 맞는 줄, 없으면 미드필더", () => {
  assert.equal(positionOf("services-auto-repair"), "DF");
  assert.equal(positionOf("services-auto-ev-charging"), "GK");
  assert.equal(positionOf("places-cafes"), "FW");
  assert.equal(positionOf("animals-dogs"), "MF");
});

test("API 응답 → 선수: 채점 AI만 세고, 언급 수가 없는 브랜드는 뺀다", () => {
  const rankings = Array.from({ length: 11 }, (_, i) => ({ id: `e${i}`, slug: null, name: `n${i}`, rank: i + 1, previous_rank: i ? i : null }));
  const cells = (n: number) => ["a", "b", "x"].map((model_id, i) => ({ model_id, trials: 4, mentions: i < n || model_id === "x" ? 2 : 0 }));
  const c = buildCategory("k", { category: { key: "k", name_ko: "이름" }, week_start: "2026-12-20", previous_week: null, total: 11, rankings },
    { window: null, surfaces: [["a", "scored"], ["b", "scored"], ["x", "observed"]].map(([model_id, role]) => ({ model_id, role, name: null, weight: 1 })), rows: rankings.slice(0, 10).map((r, i) => ({ id: r.id, slug: null, name: r.name, rank: r.rank, cells: cells(i % 3), total: null })) });
  assert.equal(c?.aiTotal, 2);
  assert.equal(c?.rows.length, 10);
  assert.deepEqual(c?.rows[1], ["e1", "n1", 2, 1, 1]);
});

test("스타터 팩: 공3·미4·수3·골1, 겹치지 않고 자동 편성이 된다", () => {
  for (let i = 0; i < 200; i++) {
    const v = starter(i);
    const n: Record<string, number> = {};
    for (const o of Object.values(v.owned)) n[statsOf(o.last).pos] = (n[statsOf(o.last).pos] ?? 0) + 1;
    assert.deepEqual([n.FW, n.MF, n.DF, n.GK], [3, 4, 3, 1]);
    assert.ok(deckReady(v));
    assert.equal(v.bench.length, 5);
  }
});

const match = (mine = starter()): Match => createMatch(myTeam(mine, "내 팀"), rivalTeam(snap, 0, mine.starters, rng(5)), 7);

test("포메이션 변경이 확률에 반영되고 10초 쿨다운이 있다", () => {
  const f = (["products-fashion-bags", "content-film-korean", "content-webtoons", "services-financial-banks", "orgs-government"]).map((c) => card(c, 5));
  const m = createMatch(makeTeam("a", "balanced", f, []), makeTeam("b", "balanced", f, []), 1);
  const a = changeFormation(m, "attack", 5)!;
  assert.ok(a.after.score > a.before.score + 0.02, `${a.before.score} → ${a.after.score}`);
  assert.ok(a.after.concede > a.before.concede);
  const d = changeFormation(m, "defense", 5)!;
  assert.ok(d.after.concede < d.before.concede - 0.02);
  assert.ok(d.after.score < d.before.score);
  assert.equal(changeFormation(a.match, "defense", 14.9), null);
  assert.ok(changeFormation(a.match, "defense", 15));
  assert.deepEqual(oddsOf(m), a.before);
});

test("교체: 지친 선수를 바꾸면 확률이 오르고, 3번까지, 골키퍼는 골키퍼끼리", () => {
  let m = match();
  m.away = { ...structuredClone(m.home), name: "대등한 팀" };
  for (const t of [3, 8, 13, 18]) m = attack(m, t);
  const tired = m.home.field.find((p) => p.role === "MF")!;
  tired.sta = 10;
  const inn = m.home.bench.find((b) => statsOf(b.card).pos === "MF")!;
  inn.card = { ...tired.card, id: "same" }; // 능력치가 같은 새 선수: 차이는 체력뿐
  const r = substitute(m, tired.card.id, "same", 35)!;
  assert.ok(r.after.score > r.before.score);
  assert.ok(r.after.concede < r.before.concede);
  assert.equal(r.match.home.subsLeft, 2);
  assert.ok(!r.match.home.bench.some((b) => b.card.id === tired.card.id), "나간 선수는 벤치로 돌아오지 않는다");
  const gk = m.home.field[0].card.id;
  assert.equal(substitute(m, gk, "same", 35), null);
  let k = r.match;
  for (let i = 0; i < 2; i++) k = substitute(k, k.home.field[1].card.id, k.home.bench.find((b) => statsOf(b.card).pos !== "GK")!.card.id, 40)!.match;
  assert.equal(k.home.subsLeft, 0);
  assert.equal(substitute(k, k.home.field[1].card.id, k.home.bench[0].card.id, 41), null);
});

test("경기: 60초에 이벤트 11~14번, 같은 시드는 같은 결과", () => {
  const run = () => { let m = match(); const n = m.schedule.length; for (const t of m.schedule) m = attack(m, t); return [n, m.score.home, m.score.away] as const; };
  assert.deepEqual(run(), run());
  assert.ok(run()[0] >= 11 && run()[0] <= 14);
});

test("상대: 리그가 오를수록 상위 순위가 많다", () => {
  const avg = (tier: number) => { let s = 0; for (let i = 0; i < 300; i++) for (const p of rivalTeam(snap, tier, [], rng(i)).field) s += p.card.rank; return s / 1500; };
  const a = [0, 1, 2, 3].map(avg);
  assert.ok(a[0] > a[1] && a[1] > a[2] && a[2] > a[3], a.join(" "));
});

test("뽑기: 하루 한 번 무료, 그다음은 코인, 확률은 표시값과 같다", () => {
  const now = Date.parse("2026-12-23T01:00:00Z");
  const one = pull(starter(), snap, now, rng(3))!;
  assert.equal(pull(one.save, snap, now, rng(4)), null);
  assert.ok(pull(one.save, snap, now + 86_400_000, rng(4)));
  assert.equal(Object.values(ODDS).reduce((a, b) => a + b), 100);
  const r = rng(9), n: Record<string, number> = {}, N = 20_000;
  for (let i = 0; i < N; i++) { const c = pull({ ...one.save, freeDay: null }, snap, now, r)!.card; n[rarityOf(c.rank)] = (n[rarityOf(c.rank)] ?? 0) + 1; }
  for (const [k, v] of Object.entries(ODDS)) assert.ok(Math.abs((n[k] / N) * 100 - v) < 1.2, `${k} ${n[k]}`);
});

test("리그: 3승이면 승격, 강등 포인트 4면 강등", () => {
  let v = starter();
  const play = (us: number, them: number) => { const r = settle(v, { us, them, rating: 7, rival: "x", week: snap.week, at: 1 }); v = r.save; return r.move; };
  assert.deepEqual([play(1, 0), play(1, 0), play(1, 0)], [null, null, "up"]);
  assert.equal(v.league.tier, 1);
  assert.deepEqual([play(0, 1), play(0, 1), play(0, 1), play(0, 1)], [null, null, null, "down"]);
  assert.deepEqual(v.record, { win: 3, draw: 0, loss: 4 });
});

test("새 주차: 내 카드 능력치가 바뀌고 약해진 에이스가 보인다", () => {
  const v = addCards(newSave(snap), [poolOf(snap)[0]], 1); // 1위
  const next = syncWeek(v, snapOf("2026-12-27", 5)); // 모두 순위가 밀림(1위 → 46위)
  const f = weeklyForm(next);
  assert.equal(f.ace?.before, 99);
  assert.equal(f.ace?.after, 55);
  assert.equal(f.rows.length, 1);
  assert.deepEqual(syncWeek(next, snap), next, "지난 자료로 되돌아가지 않는다");
  assert.equal(weeklyForm(syncWeek(next, snapOf("2026-12-27", 5))).ace?.before, 99, "같은 주에 다시 열어도 비교가 남는다");
});

test("저장본: 그대로 돌아오고, 깨진 값은 버린다", () => {
  const v = starter();
  assert.deepEqual(parseSave(JSON.stringify(v)), v);
  assert.equal(parseSave("{"), null);
  assert.equal(parseSave('{"v":1,"owned":{}}'), null);
});
