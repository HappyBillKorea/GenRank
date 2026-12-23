import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES, SEASON_GAMES } from "../src/game/config";
import { canJoin, countIn, homeLeague, LEAGUES, type LeagueKey } from "../src/game/leagues";
import { mergeSaves } from "../src/game/merge";
import { leagueTallies } from "../src/game/records";
import { collectable, groupOf, leaguesOf, newSave, openLeague, overall, parseSave, settle, startable, switchTeam, syncWeek, type Save } from "../src/game/save";
import { ladder, ME, playedOf } from "../src/game/season";
import { buildSnapshot } from "../src/game/server";
import { teamsOf } from "../src/game/stats";

// 팀마다 나오는 부문이 다르게: 짝수 번호는 앞쪽 카테고리, 홀수 번호는 뒤쪽 카테고리에 몰려 있다.
const snap = buildSnapshot(CATEGORIES.map(({ key }, c) => ({ key, name: key, aiTotal: 6, trials: 24, questions: 6, rows: Array.from({ length: 70 }, (_, i) => i).filter((i) => (c * 7 + i * 5) % 50 < (i % 14) + 2 && (i % 5 ? true : c < 25)).map((i, r) => ({ id: `b${i}`, name: `시험${i}`, rank: r + 1, prev: r + 1, ai: 6, mentions: 12, sources: r % 25, old: null })) })), new Map(), "2026-12-20", "");
let n = 0;
const play = (v: Save, us = 1, them = 0): Save => settle(v, snap, { id: `g${n++}`, us, them, rating: 7, rival: { id: ladder(v.league.season, v.team.name).target.id, name: "x" }, derby: null, week: "", at: n, scorers: [], formations: ["balanced"], subs: 0 }).save;
const start = () => newSave(snap, startable(snap).find((t) => LEAGUES.every((l) => canJoin(t.cards, l.key)))!, 1);

test("리그: 부문이 둘 이상의 카테고리 리그에 겹치지 않는다", () => {
  for (const { key } of CATEGORIES) {
    const at = LEAGUES.filter((l) => l.key !== "open" && canJoin([{ cat: key }], l.key)).map((l) => l.key);
    assert.ok(key === "orgs-brands" ? at.length === 0 : at.length === 1, `${key}: ${at}`);
  }
  assert.equal(homeLeague([{ cat: "services-financial-banks" }, { cat: "orgs-brands" }]), "money");
  assert.equal(homeLeague([{ cat: "orgs-brands" }]), "open");
});

test("리그마다 상대는 그 부문 선수가 있는 팀이고, 시즌 · 잠금 · 등급이 따로 이어진다", () => {
  let v = start();
  assert.equal(groupOf(v), homeLeague(v.cards));
  const first = groupOf(v), other = LEAGUES.map((l) => l.key).find((k) => k !== first && k !== "open")!;
  v = play(play(v), 0, 2);
  const kept = v.league;
  v = openLeague(v, snap, other);
  assert.deepEqual([groupOf(v), playedOf(v.league.season), v.league.tier, v.parked![first]], [other, 0, 0, kept]);
  for (const k of LEAGUES.map((l) => l.key)) {
    const w = openLeague(v, snap, k), teams = w.league.season.teams;
    assert.equal(new Set(teams.map((t) => t.id)).size, 7);
    assert.ok(!teams.some((t) => t.id === w.team.id));
    if (collectable(snap).filter((t) => t.id !== w.team.id && canJoin(t.cards, k)).length >= 7) assert.ok(teams.every((t) => countIn(teamsOf(snap).get(t.id)!.cards, k) > 0), k);
  }
  v = play(v);
  const back = openLeague(v, snap, first);
  assert.deepEqual(back.league, kept, "돌아오면 하던 그대로");
  assert.deepEqual(leagueTallies(back.matches).map((t) => [t.key, t.games]).sort(), [[first, 2], [other, 1]].sort());
  const got = parseSave(JSON.stringify(back));
  assert.ok(got.kind === "ok"); assert.deepEqual(got.save, back);
  assert.equal(parseSave(JSON.stringify({ ...back, group: "zzz" })).kind, "bad");
});

test("부문 선수가 없는 리그에는 나갈 수 없고, 그런 팀으로 갈아타면 오픈 리그로 옮긴다", () => {
  const v = start(), poor = collectable(snap).find((t) => t.id !== v.team.id && LEAGUES.some((l) => !canJoin(t.cards, l.key)));
  if (!poor) return assert.fail("시험 자료에 부문이 빠진 팀이 있어야 한다");
  const miss = LEAGUES.find((l) => !canJoin(poor.cards, l.key))!.key, a = openLeague(v, snap, miss);
  assert.equal(groupOf(a), miss);
  const b = switchTeam({ ...a, unlocked: { ...a.unlocked, [poor.id]: 2 } }, snap, poor.id);
  assert.deepEqual([groupOf(b), b.parked![miss]!.season.id], ["open", a.league.season.id]);
  assert.equal(openLeague(b, snap, miss), b);
});

test("리그가 나뉘기 전의 저장본은 오픈 리그로 이어진다", () => {
  const { group: _g, parked: _p, ...old } = start(); void _g; void _p;
  const got = parseSave(JSON.stringify(old));
  assert.ok(got.kind === "ok");
  const v = syncWeek(got.save, snap);
  assert.deepEqual([groupOf(v), v.league.season.id], ["open", old.league.season.id]);
});

test("통합 순위: 모든 리그의 이번 시즌을 모아 평균 승점으로 세고, 시작 승점은 뺀다", () => {
  let v = start();
  assert.deepEqual(overall(v), []);
  const keys = Object.keys(leaguesOf(v)) as LeagueKey[], next = LEAGUES.map((l) => l.key).find((k) => !keys.includes(k))!;
  v = play(play(v, 3, 0), 1, 1);
  v = play(openLeague(v, snap, next), 0, 1);
  const rows = overall(v), me = rows.find((r) => r.id === ME)!;
  assert.deepEqual([me.played, me.win, me.draw, me.loss, me.leagues, +me.ppg.toFixed(3)], [3, 1, 1, 1, 2, 1.333]);
  assert.deepEqual(rows.map((r) => r.rank), rows.map((_, i) => i + 1));
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].ppg >= rows[i].ppg);
  assert.equal(rows.reduce((t, r) => t + r.gd, 0), 0);
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
});

test("병합: 리그마다 더 앞선 쪽을 고르고 어느 리그도 잃지 않는다", () => {
  const base = start(), [a, b, c] = LEAGUES.map((l) => l.key).filter((k) => k !== groupOf(base));
  let one = openLeague(base, snap, a), two = openLeague(base, snap, b);
  for (let i = 0; i < 4; i++) one = play(one);
  two = openLeague(play(two), snap, c); two = play(two); two = openLeague(two, snap, a); two = play(two);
  for (const m of [mergeSaves(one, two, false).save, mergeSaves(two, one, false).save]) {
    const l = leaguesOf(m);
    assert.deepEqual(Object.keys(l).sort(), [groupOf(base), a, b, c].sort());
    assert.equal(playedOf(l[a]!.season), 4);
    assert.equal(m.matches.length, 7);
    assert.ok(parseSave(JSON.stringify(m)).kind === "ok");
  }
  assert.ok(SEASON_GAMES > 4);
});
