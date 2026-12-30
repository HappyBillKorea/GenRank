import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, MAX_LOANS, MIN_START_CARDS, MIN_TEAM_CARDS, positionOf, SQUAD_SIZE, TEAM_ODDS, type Pos } from "../src/game/config";
import { reasons } from "../src/game/evidence";
import { attack, attackGap, attackShare, changeFormation, createMatch, goalChance, makeTeam, oddsOf, rand, substitute, type Match } from "../src/game/engine";
import { addMatch, cleanNickname, derbyTally, NO_CARRY, readProfile, rivalTallies, totalsOf, type MatchRecord } from "../src/game/records";
import { playOut } from "../src/game/runner";
import { ladder } from "../src/game/season";
import { buildSquad, clearRecords, collectable, depthOf, derbyOf, loanCost, loanIn, loanMarket, loanOut, myTeam, newSave, offerTeams, parseSave, powerOf, pullTeam, rivalOf, settle, squadOf, startable, startSeason, switchTeam, syncWeek, teamPower, weeklyForm, type Save } from "../src/game/save";
import { buildCategory, buildSnapshot, comparable } from "../src/game/server";
import { baseOf, chanceOf, formOf, growthOf, passOf, rarityOf, shortCat, staminaOf, statsOf, linked, teamsOf, type CardData } from "../src/game/stats";

// 계산 규칙만 확인하는 시험용 자료. 화면·운영에는 쓰지 않는다. 브랜드 i 는 카테고리 (i % 14) + 2 개에 나온다.
const N = CATEGORIES.length;
const snapOf = (week: string, shift = 0) => buildSnapshot(CATEGORIES.map(({ key }, c) => {
  const ids = Array.from({ length: 90 }, (_, i) => i).filter((i) => ((c * 7 + i * 5) % N) < (i % 14) + 2);
  const rot = [...ids.slice(shift % ids.length), ...ids.slice(0, shift % ids.length)];
  return { key, name: `${key} 및 시험`, aiTotal: 6, trials: 24, questions: 6, rows: rot.map((i, r) => ({ id: `b${i}`, name: `시험${i}`, rank: r + 1, prev: r + 2, ai: 1 + ((r * 5) % 6), mentions: 24 - (r % 24), sources: r > 30 ? null : 25 - r, old: null })) };
}), new Map(Array.from({ length: 90 }, (_, i) => [`b${i}`, { categories: CATEGORIES.map(({ key }, c) => ({ key, questions: (i + c) % 7 })), co_mentions: [{ id: `b${(i + 14) % 90}`, answers: 5 }] }])), week, "");
const snap = snapOf("2026-12-20");
const rng = (seed: number) => { const s = { seed }; return () => rand(s); };
const start = (seed = 1): Save => newSave(snap, offerTeams(snap, rng(seed))[0], 1);
const card = (cat: string, rank: number, team = "t", more: Partial<CardData> = {}): CardData => ({ id: `${cat}:${team}`, label: cat, cat, catName: cat, teamId: team, team, rank, prev: rank, ai: 4, aiTotal: 6, mentions: 12, trials: 24, asked: 3, questions: 6, sources: 10, old: null, co: [], ...more });
const catOf = (p: Pos) => CATEGORIES.filter((c) => positionOf(c.key) === p).map((c) => c.key);

test("능력치 공식", () => {
  assert.deepEqual([1, 2, 3, 12, 13, 50].map(baseOf), [99, 96, 92, 56, 55, 55]);
  assert.deepEqual([formOf(1, 3), formOf(9, 2), formOf(1, 30), formOf(5, null)], [4, -10, 10, 0]);
  const sta = (mentions: number, trials: number, ai = 3) => staminaOf({ mentions, trials, ai, aiTotal: 6 });
  assert.deepEqual([sta(24, 24), sta(12, 24), sta(0, 24), sta(0, 0)], [99, 75, 50, 75], "언급률이 없을 때만 AI 비율을 쓴다");
  assert.deepEqual([chanceOf(6, 6), chanceOf(3, 6), chanceOf(0, 6), chanceOf(null, 6), chanceOf(3, 0)], [99, 75, 50, null, null]);
  assert.deepEqual([passOf(0), passOf(10), passOf(20), passOf(60), passOf(null)], [50, 75, 99, 99, null]);
  assert.deepEqual([growthOf(3, 7), growthOf(20, 2), growthOf(1, 40), growthOf(1, null)], [82, 50, 99, null]);
  assert.deepEqual([1, 2, 3, 4, 6, 7].map(rarityOf), ["legend", "epic", "epic", "rare", "rare", "common"]);
  const s = (p: Pos) => { const x = statsOf(card(catOf(p)[0], 2)); return [x.pos, x.atk, x.def]; };
  assert.deepEqual([s("FW"), s("MF"), s("DF"), s("GK")], [["FW", 99, 90], ["MF", 98, 98], ["DF", 90, 99], ["GK", 96, 99]]);
  assert.equal(positionOf("animals-dogs"), "MF");
  assert.equal(shortCat("TV 및 디스플레이"), "TV");
});

test("팀 선수단은 카테고리 등장 기록에서만 나오고, 없는 변수는 null 이다", () => {
  const mk = (key: string, i: number, graph: boolean) => buildCategory(key, { category: { key, name_ko: `${key} 및 이름` }, week_start: "2026-12-20", previous_week: null, total: 3, rankings: [{ id: "A", slug: null, name: "가나 (GANA)", rank: 1 + i, previous_rank: 2 }, { id: "B", slug: null, name: "다라", rank: 5, previous_rank: null }].slice(0, i === 0 ? 2 : 1) },
    { window: null, surfaces: [["x", "scored"], ["y", "scored"], ["z", "observed"]].map(([model_id, role]) => ({ model_id, role, name: null, weight: 1 })), rows: [{ id: "A", slug: null, name: "가나", rank: 1, cells: [{ model_id: "x", trials: 4, mentions: 2 }, { model_id: "y", trials: 4, mentions: 0 }, { model_id: "z", trials: 4, mentions: 3 }], total: null }, { id: "B", slug: null, name: "다라", rank: 5, cells: [], total: null }] },
    graph ? { sources: { entities: [{ id: "A" }], links: [{ domain: "a.kr", entity_id: "A", answers: 2 }, { domain: "b.kr", entity_id: "A", answers: 1 }, { domain: "a.kr", entity_id: "Z", answers: 1 }] } } : null, null, 5)!;
  const raw = [mk("products-electronics-tv", 0, true), mk("products-food-coffee", 1, false), mk("services-hosting", 2, true)];
  const teams = teamsOf(buildSnapshot(raw, new Map([["A", { categories: [{ key: "services-hosting", questions: 4 }], co_mentions: [] }]]), "2026-12-20", ""));
  assert.deepEqual([...teams.keys()], ["A"], "한 카테고리에만 나온 브랜드는 팀이 아니다");
  const t = teams.get("A")!;
  assert.equal(t.name, "가나");
  assert.deepEqual(t.cards.map((c) => [c.cat, c.rank, c.ai, c.aiTotal, c.mentions, c.trials, c.sources, c.asked]), [["products-electronics-tv", 1, 1, 2, 2, 8, 2, null], ["products-food-coffee", 2, 1, 2, 2, 8, null, null], ["services-hosting", 3, 1, 2, 2, 8, 2, 4]]);
  const s = t.cards.map(statsOf);
  assert.deepEqual(s.map((x) => [x.chance, x.pass, x.growth, x.special, x.all]), [[null, 55, null, true, false], [null, null, null, true, false], [89, 55, null, true, false]]);
  assert.deepEqual(reasons(t.cards[1]).map((r) => r.stat), ["체력", "컨디션"], "없는 변수는 근거 문장도 없다");
});

test("4주 전 순위는 측정 방식의 큰 버전이 같을 때만 쓴다", () => {
  const h = (v: string) => ({ weeks: [{ week_start: "2026-11-22", methodology_version: v }, { week_start: "2026-12-20", methodology_version: "7.2" }], points: [{ week_start: "2026-11-22", entity_id: "A", rank: 9 }] });
  assert.equal(comparable(h("4.3"), "2026-12-20"), null);
  assert.equal(comparable(h("7.0"), "2026-12-20")?.get("A"), 9);
  assert.equal(comparable(null, "2026-12-20"), null);
});

test("변수 능력치와 특성이 경기 계산에 반영된다", () => {
  const cats = [catOf("GK")[0], catOf("FW")[0], catOf("MF")[0], catOf("MF")[1], catOf("DF")[0]];
  const team = (name: string, more: Partial<CardData> = {}, only?: number) => makeTeam(name, "balanced", cats.map((c, i) => card(c, 5, name, only == null || only === i ? more : {})), []);
  const rival = team("b"), plain = team("a"), base = goalChance(plain, rival);
  const log: string[] = [];
  const show = (what: string, v: number, from: number, up = true) => { log.push(`${what}: ${from.toFixed(3)} → ${v.toFixed(3)}`); assert.ok(up ? v > from : v < from, log.at(-1)); };
  show("찬스 메이킹 75→99, 득점 확률", goalChance(team("a", { asked: 6 }), rival), base);
  show("찬스 메이킹 75→50, 득점 확률", goalChance(team("a", { asked: 0 }), rival), base, false);
  show("패스 75→99, 공격권", attackShare(team("a", { sources: 20 }), rival), attackShare(plain, rival));
  show("패스 75→99, 공격 간격(초)", attackGap(team("a", { sources: 20 }), team("b", { sources: 20 })), attackGap(plain, rival), false);
  show("체력 75→99, 득점 확률", goalChance(team("a", { mentions: 24 }), rival), base);
  show("컨디션 0→+10, 득점 확률", goalChance(team("a", { prev: 15 }), rival), base);
  show("성장성 70→99, 득점 확률", goalChance(team("a", { old: 15 }), rival), goalChance(team("a", { old: 5 }), rival));
  show("스페셜리스트 슛, 득점 확률", goalChance(team("a", { ai: 1 }, 1), rival, team("a", { ai: 1 }, 1).field[1]), goalChance(plain, rival, plain.field[1]));
  const mix = (co: string[]) => makeTeam("a", "balanced", cats.map((c, i) => card(c, 5, i === 2 ? "loan" : "a", i === 2 ? { co } : {})), []);
  show("임대 선수 케미, 득점 확률", goalChance(mix(["a"]), rival), goalChance(mix([]), rival));
  const tired = (ai: number) => attack(createMatch(team("a", { ai }), rival, 1), 3).home.field[1].sta;
  show("올라운더, 공격 한 번 뒤 체력", tired(6), tired(4));
  assert.equal(goalChance(team("a", { asked: null, sources: null }), rival), goalChance(team("a", { asked: 3 }), rival), "없는 변수는 계산에서 빠진다");
  console.log(log.map((l) => `# ${l}`).join("\n"));
});

test("모자란 자리는 유소년으로 채우고, 유소년은 따로 표시된다", () => {
  const squad = buildSquad([card(catOf("FW")[0], 1), card(catOf("FW")[1], 4)], "t", "팀");
  assert.equal(squad.length, SQUAD_SIZE);
  const youth = squad.filter((c) => c.youth);
  assert.equal(youth.length, SQUAD_SIZE - 2);
  for (const y of youth) {
    const s = statsOf(y);
    assert.ok(s.base >= 48 && s.base <= 52 && s.rarity === "youth" && s.form === 0 && s.chance == null && s.pass == null && s.growth == null && !s.all && !s.special);
    assert.match(y.label, /^(공격수|미드필더|수비수|골키퍼) \d+번$/);
  }
  assert.equal(new Set(squad.map((c) => c.id)).size, SQUAD_SIZE);
});

test("첫 화면: 카드가 기준 이상인 팀 셋, 고르면 바로 뛸 수 있다", () => {
  for (let i = 0; i < 60; i++) {
    const teams = offerTeams(snap, rng(i));
    assert.equal(new Set(teams.map((t) => t.id)).size, 3);
    assert.ok(teams.every((t) => t.cards.length >= MIN_START_CARDS));
    const v = newSave(snap, teams[0], 1);
    assert.equal(v.starters.length, 5);
    assert.equal(v.bench.length, 5);
    const m = new Map(squadOf(v).map((c) => [c.id, c]));
    assert.equal(powerOf(v.starters.map((id) => m.get(id)!)), teamPower(teams[0]));
  }
  assert.ok(startable(snap).length < collectable(snap).length);
});

test("포메이션 변경이 확률에 반영되고 10초 쿨다운이 있다", () => {
  const f = (t: string) => [catOf("FW")[0], catOf("MF")[0], catOf("MF")[1], catOf("DF")[0], catOf("GK")[0]].map((c) => card(c, 5, t));
  const m = createMatch(makeTeam("a", "balanced", f("a"), []), makeTeam("b", "balanced", f("b"), []), 1);
  const a = changeFormation(m, "attack", 5)!;
  assert.ok(a.after.score > a.before.score + 0.02 && a.after.concede > a.before.concede);
  const d = changeFormation(m, "defense", 5)!;
  assert.ok(d.after.concede < d.before.concede - 0.02 && d.after.score < d.before.score);
  assert.equal(changeFormation(a.match, "defense", 14.9), null);
  assert.ok(changeFormation(a.match, "defense", 15));
  assert.deepEqual(oddsOf(m), a.before);
});

test("교체: 지친 선수를 바꾸면 확률이 오르고, 3번까지, 골키퍼는 골키퍼끼리", () => {
  const f = (t: string) => [catOf("FW")[0], catOf("MF")[0], catOf("MF")[1], catOf("DF")[0], catOf("GK")[0]].map((c) => card(c, 5, t));
  const bench = [catOf("MF")[2], catOf("FW")[1], catOf("DF")[1], catOf("FW")[2]].map((c) => card(c, 5, "a"));
  let m: Match = createMatch(makeTeam("a", "balanced", f("a"), bench), makeTeam("b", "balanced", f("b"), []), 1);
  for (const t of [3, 8, 13, 18]) m = attack(m, t);
  const r = substitute(m, m.home.field.find((p) => p.role === "MF")!.card.id, bench[0].id, 20)!;
  assert.ok(r.after.score > r.before.score && r.after.concede < r.before.concede);
  assert.equal(substitute(m, m.home.field[0].card.id, bench[1].id, 20), null);
  let k = r.match;
  for (let i = 1; i < 3; i++) k = substitute(k, k.home.field[i].card.id, bench[i].id, 30)!.match;
  assert.equal(k.home.subsLeft, 0);
  assert.equal(substitute(k, k.home.field[1].card.id, bench[3].id, 41), null);
});

test("시즌 상대: 7팀이 겹치지 않고 더비가 있고, 리그가 오를수록 선수층이 두껍고 세다", () => {
  const v = start();
  const avg = (tier: number) => {
    let d = 0, p = 0;
    for (let i = 0; i < 60; i++) {
      const { teams } = startSeason({ ...v, league: { ...v.league, tier } }, snap).league.season;
      assert.equal(new Set(teams.map((t) => t.id)).size, 7);
      assert.ok(!teams.some((t) => t.id === v.team.id));
      for (const t of teams) [d, p] = [d + teamsOf(snap).get(t.id)!.cards.length, p + t.power];
    }
    return [d / 420, p / 420];
  };
  const a = [0, 1, 2, 3].map(avg);
  for (let i = 1; i < 4; i++) assert.ok(a[i][0] > a[i - 1][0] && a[i][1] > a[i - 1][1], JSON.stringify(a));
  const { target, steps } = ladder(v.league.season, v.team.name);
  const r = rivalOf(snap, v, target.id, rng(3))!;
  assert.equal(r.derby, derbyOf(v.cards, teamsOf(snap).get(r.id)!.cards));
  assert.equal(rivalOf(snap, v, steps[0].id, rng(3)), null, "잠긴 팀과는 경기를 만들 수 없다");
  assert.ok(v.league.season.teams.some((t) => derbyOf(v.cards, teamsOf(snap).get(t.id)!.cards)));
  assert.equal(derbyOf([card("a", 1)], [card("b", 1)]), null);
});

test("팀 뽑기: 하루 한 번 무료, 확률은 표시값과 같고, 뽑은 팀으로 갈아탄다", () => {
  const now = Date.parse("2026-12-23T01:00:00Z"), v = start();
  const one = pullTeam(v, snap, now, rng(3))!;
  assert.equal(pullTeam(one.save, snap, now, rng(4)), null);
  assert.ok(pullTeam(one.save, snap, now + 86_400_000, rng(4)));
  assert.equal(Object.values(TEAM_ODDS).reduce((a, b) => a + b), 100);
  const r = rng(9), n: Record<string, number> = {}, T = 20_000;
  for (let i = 0; i < T; i++) { const d = depthOf(pullTeam({ ...v, freeDay: null }, snap, now, r)!.team.cards.length); n[d] = (n[d] ?? 0) + 1; }
  for (const [k, o] of Object.entries(TEAM_ODDS)) assert.ok(Math.abs(((n[k] ?? 0) / T) * 100 - o) < 1.2, `${k} ${n[k]}`);
  const other = collectable(snap).find((t) => t.id !== v.team.id)!;
  assert.equal(switchTeam(v, snap, other.id), v, "해금하지 않은 팀은 못 맡는다");
  const w = switchTeam({ ...v, unlocked: { ...v.unlocked, [other.id]: 2 } }, snap, other.id);
  assert.equal(w.team.id, other.id);
  assert.deepEqual(w.cards, other.cards);
});

test("임대: 다른 팀 선수를 2명까지, 원래 팀이 남고, 돌려보낼 수 있다", () => {
  const now = Date.parse("2026-12-23T01:00:00Z");
  let v: Save = { ...start(), coins: 1000 };
  const market = loanMarket(snap, v, now);
  assert.deepEqual(market, loanMarket(snap, v, now + 3600_000), "같은 날은 같다");
  assert.ok(market.length >= 12 && linked(market[0], v.cards[0]) && market.every((c) => c.teamId !== v.team.id && !c.youth));
  for (const c of market.slice(0, MAX_LOANS)) v = loanIn(v, c)!;
  assert.equal(v.coins, 1000 - market.slice(0, 2).reduce((t, c) => t + loanCost(c), 0));
  assert.equal(loanIn(v, market[2]), null);
  assert.ok(squadOf(v).some((c) => c.id === market[0].id && c.team === market[0].team));
  assert.equal(loanOut(v, market[0].id).loans.length, 1);
  assert.equal(loanIn({ ...start(), coins: 0 }, market[0]), null);
  for (let i = 0; i < 100; i++) { const w = startSeason(v, snap), r = rivalOf(snap, w, w.league.season.teams[6].id, rng(i))!; for (const p of [...r.team.field, ...r.team.bench]) assert.ok(!v.loans.some((l) => l.id === p.card.id)); }
});

test("새 주차: 능력치 변화와 순위에서 빠진 선수가 보인다", () => {
  const v = start();
  const next = syncWeek(v, snapOf("2026-12-27", 3));
  assert.equal(next.form.week, "2026-12-27");
  const f = weeklyForm(next);
  assert.ok(f.rows.length > 0);
  const r = f.rows[0];
  assert.equal(r.before, baseOf(v.cards.find((c) => c.id === r.card.id)!.rank));
  assert.deepEqual(syncWeek(next, snap), next, "지난 자료로 되돌아가지 않는다");
  assert.deepEqual(weeklyForm(syncWeek(next, snapOf("2026-12-27", 3))), f, "같은 주에 다시 열어도 비교가 남는다");
  const lost = weeklyForm({ ...next, form: { ...next.form, before: { ...next.form.before, "x:y": { rank: 1, label: "사라진 부문" } } } });
  assert.deepEqual([lost.gone, lost.goneAce], [["사라진 부문"], "사라진 부문"]);
  const empty = syncWeek({ ...v, team: { id: "없음", name: "없음" } }, snapOf("2026-12-27"));
  assert.equal(empty.starters.length, 5, "브랜드가 순위에서 모두 빠져도 유소년으로 이어진다");
});

test("저장본: 그대로 돌아오고, 깨진 값은 버린다", () => {
  const v = start();
  assert.deepEqual(parseSave(JSON.stringify(v)), { kind: "ok", save: v, migrated: false });
  for (const bad of ["{", "null", '{"v":3,"team":{}}', '{"v":4,"team":{}}', '{"v":99}', JSON.stringify({ ...v, matches: [{ id: 1 }] })]) assert.deepEqual(parseSave(bad), { kind: "bad", raw: bad });
  assert.deepEqual(parseSave(null), { kind: "none" });
  assert.ok(MIN_TEAM_CARDS < MIN_START_CARDS);
});

test("예전 저장본(스키마 2)을 옮겨도 팀·해금·리그·전적이 남는다", () => {
  const { matches: _m, carry: _c, ...rest } = start();
  void _m; void _c;
  const h = (i: number, outcome: string) => ({ at: 1000 - i, week: "2026-12-20", tier: 1, mine: "우리", rival: `상대${i % 3}`, derby: i % 2 ? "은행" : null, us: 2, them: outcome === "win" ? 0 : 3, rating: 6.5, outcome });
  const history = Array.from({ length: 30 }, (_, i) => h(i, i < 4 ? "win" : "loss"));
  const old = { ...rest, v: 2, unlocked: { ...rest.unlocked, zzz: 5 }, coins: 321, league: { tier: 2, up: 3, down: 1 }, record: { win: 10, draw: 2, loss: 26 + 1 }, history };
  const got = parseSave(JSON.stringify(old));
  assert.ok(got.kind === "ok" && got.migrated);
  const s = got.save, t = totalsOf(s.matches, s.carry);
  assert.deepEqual([s.team, s.unlocked, s.coins, s.league.tier], [old.team, old.unlocked, 321, 2]);
  const opened = syncWeek(s, snap).league;
  assert.deepEqual([opened.tier, opened.season.no, opened.season.teams.length], [2, 1, 7], "등급은 그대로, 시즌은 새로 연다");
  assert.deepEqual([t.games, t.win, t.draw, t.loss, t.streak, t.best, t.us, t.noGoals], [39, 10, 2, 27, 4, 4, 60, 9]);
  assert.deepEqual([s.matches[0].scorers, s.matches[0].formations, s.matches[0].subs], [null, null, null], "없는 값은 지어내지 않는다");
  const again = parseSave(JSON.stringify(s));
  assert.ok(again.kind === "ok" && !again.migrated);
  assert.deepEqual(again.save, s);
});

test("누적 전적 · 더비 · 상대별 전적 · 오래된 경기 접기", () => {
  const g = (id: number, outcome: "win" | "draw" | "loss", rival = "A", derby: string | null = null): MatchRecord => ({ id: `${id}`, at: id, week: "", mine: { id: "m", name: "m" }, rival: { id: rival, name: rival }, us: outcome === "win" ? 2 : 1, them: outcome === "loss" ? 3 : 1, outcome, tier: 0, derby, rating: 7, scorers: [], formations: ["attack"], subs: 1 });
  let r = { matches: [] as MatchRecord[], carry: NO_CARRY };
  const order = ["win", "win", "win", "loss", "draw", "win", "win"] as const;
  order.forEach((o, i) => { r = addMatch(r.matches, r.carry, g(i, o, i % 2 ? "B" : "A", i < 2 ? "은행" : null)); });
  const t = totalsOf(r.matches, r.carry);
  assert.deepEqual(t, { games: 7, win: 5, draw: 1, loss: 1, rate: 5 / 7, streak: 2, best: 3, us: 12, them: 9, noGoals: 0 });
  assert.deepEqual(derbyTally(r.matches), { games: 2, win: 2, draw: 0, loss: 0 });
  assert.deepEqual(rivalTallies(r.matches).map((x) => [x.name, x.games, x.win]), [["A", 4, 3], ["B", 3, 2]]);
  assert.equal(addMatch(r.matches, r.carry, r.matches[3]).matches.length, 7, "같은 경기는 두 번 세지 않는다");
  let f = { matches: [] as MatchRecord[], carry: NO_CARRY };
  order.forEach((o, i) => { f = addMatch(f.matches, f.carry, g(i, o), 3); });
  assert.equal(f.matches.length, 3);
  assert.deepEqual(totalsOf(f.matches, f.carry), t, "접어도 누적 숫자는 같다");
  const v = settle(start(), snap, { id: "one", us: 2, them: 1, rating: 7, rival: { id: "x", name: "x" }, derby: null, week: "", at: 1, scorers: [], formations: ["balanced"], subs: 0 }).save;
  const twice = settle(v, snap, { id: "one", us: 2, them: 1, rating: 7, rival: { id: "x", name: "x" }, derby: null, week: "", at: 1, scorers: [], formations: ["balanced"], subs: 0 });
  assert.deepEqual([twice.save, twice.coins], [v, 0], "같은 경기 ID 는 기록 · 코인 · 리그 포인트를 한 번만 준다");
  const c = clearRecords(v);
  assert.deepEqual([c.matches, c.carry, c.team, c.unlocked, c.league, c.coins], [[], NO_CARRY, v.team, v.unlocked, v.league, v.coins]);
});

test("프로필: 익명 UUID 를 한 번 발급하고, 깨진 칸만 새로 채운다", () => {
  const p = readProfile(null, 100);
  assert.match(p.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.deepEqual([p.nickname, p.since], ["", 100]);
  assert.deepEqual(readProfile(JSON.stringify({ ...p, nickname: "감독" }), 999), { ...p, nickname: "감독" });
  assert.equal(readProfile("{깨짐", 5).since, 5);
  assert.equal(Array.from(cleanNickname("<b>가나다라마바사아자차카타파하")).length, 12);
});

test("감독이 고른 포메이션은 임대 · 반납 · 팀 교체 · 저장본 읽기 뒤에도 남는다", () => {
  for (const formation of ["attack", "balanced", "defense"] as const) {
    const v = { ...start(), coins: 9999, formation }, c = loanMarket(snap, v, 0)[0], lent = loanIn(v, c)!;
    assert.equal(lent.formation, formation);
    assert.equal(loanOut(lent, c.id).formation, formation);
    const other = startable(snap).find((t) => t.id !== v.team.id)!;
    assert.equal(switchTeam({ ...v, unlocked: { ...v.unlocked, [other.id]: 2 } }, snap, other.id).formation, formation);
    const broken = parseSave(JSON.stringify({ ...v, starters: v.starters.slice(1) }));
    assert.equal(broken.kind === "ok" && broken.save.formation, formation);
  }
});

test("끝까지 계산하기는 공격을 하나씩 계산한 것과 결과가 똑같고, 받은 경기를 바꾸지 않는다", () => {
  const [a, b] = collectable(snap), team = (t: typeof a) => myTeam(newSave(snap, t, 1));
  for (let seed = 1; seed < 40; seed++) {
    const m = createMatch(team(a), team(b), seed * 7919), before = structuredClone(m);
    let x = m;
    while (x.schedule.length) x = attack(x, x.schedule[0]);
    assert.deepEqual(playOut(m), x);
    assert.deepEqual(m, before);
  }
});
