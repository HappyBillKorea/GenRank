import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkSignup, nicknameKey } from "../src/config/account";
import { CATEGORIES, SEASON_GAMES, TIERS } from "../src/game/config";
import { mergeSaves } from "../src/game/merge";
import { totalsOf } from "../src/game/records";
import { RULES } from "../src/game/rules";
import { newSave, offerTeams, parseSave, settle, startSeason, switchTeam, type Save } from "../src/game/save";
import { canPlay, ladder, ME, NO_SEASON, playedOf, playRound, seeded, standings, validSeason, type Season } from "../src/game/season";
import { buildSnapshot } from "../src/game/server";

const snap = buildSnapshot(CATEGORIES.map(({ key }, c) => ({ key, name: key, aiTotal: 6, trials: 24, questions: 6, rows: Array.from({ length: 60 }, (_, i) => i).filter((i) => (c * 7 + i * 5) % CATEGORIES.length < (i % 14) + 2).map((i, r) => ({ id: `b${i}`, name: `시험${i}`, rank: r + 1, prev: r + 1, ai: 3, mentions: 9, asked: 3, sources: 5, old: null, })) })) as never, new Map(), "2026-12-20", "");
const start = (seed = 1): Save => newSave(snap, offerTeams(snap, seeded(`t${seed}`))[0], 1);
const teams = "ABCDEFG".split("").map((id, i) => ({ id, name: `${id}팀`, power: 90 - i * 2 }));
/** 순위를 원하는 대로 만든 시즌. pts[i] 는 A~G 와 나의 이긴 수 */
const season = (over: Partial<Season> = {}): Season => ({ ...NO_SEASON, id: "s", no: 1, teams, ...over });
const beat = (a: string, b: string, x = 1, y = 0) => ({ a, b, x, y });
const states = (s: Season) => ladder(s, "나").steps.map((x) => `${x.id}:${x.state}`).join(" ");
/** 내가 6위인 순위표: A~E 가 위, F·G 가 아래 */
const sixth = (over: Partial<Season> = {}) => season({ games: [...["A", "B", "C", "D", "E"].flatMap((t, i) => Array.from({ length: 6 - i }, () => beat(t, "X"))), beat(ME, "X")], ...over });

test("순위표: 승점 → 골득실 → 넣은 골 → 맞대결 → 시작 순서", () => {
  const rank = (games: Season["games"]) => standings(season({ games }), "나").map((r) => r.id).join("");
  assert.equal(rank([]), `ABCDEFG${ME}`, "시작은 전력 순서, 내 팀은 맨 아래");
  assert.ok(rank([beat("G", "X"), beat("F", "X", 1, 1)]).startsWith("GF"), "승점");
  assert.ok(rank([beat("G", "X", 3, 0), beat("F", "X", 1, 0)]).startsWith("GF"), "골득실");
  assert.ok(rank([beat("G", "X", 3, 2), beat("F", "X", 1, 0)]).startsWith("GF"), "넣은 골");
  assert.ok(rank([beat("G", "F", 2, 1), beat("F", "X", 2, 1), beat("X", "G", 2, 1)]).startsWith("GF"), "맞대결");
  const r = standings(season({ games: [beat(ME, "A", 2, 1), beat("B", ME, 0, 0)] }), "나").find((x) => x.id === ME)!;
  assert.deepEqual([r.rank, r.played, r.win, r.draw, r.loss, r.gf, r.ga, r.pts], [1, 2, 1, 1, 0, 2, 1, 4]);
});

test("사다리: 6위가 3위와 붙으려면 5위 → 4위를 차례로 이겨야 한다", () => {
  const s = sixth(), need = (x: Season, id: string) => { const n = ladder(x, "나").steps.find((t) => t.id === id)!.need; return n && `${n.rank}${n.id}`; };
  assert.equal(states(s), `A:locked B:locked C:locked D:locked E:next ${ME}:me F:below G:below`);
  assert.deepEqual([need(s, "C"), need(s, "D"), need(s, "E"), need(s, "G")], ["5E", "5E", null, null]);
  const one = sixth({ beaten: ["E"], opened: ["D"] });
  assert.equal(states(one), `A:locked B:locked C:locked D:next E:open ${ME}:me F:below G:below`);
  assert.equal(need(one, "C"), "4D");
  assert.equal(states(sixth({ beaten: ["E", "D"], opened: ["D", "C"] })), `A:locked B:locked C:next D:open E:open ${ME}:me F:below G:below`);
  const top = season({ games: [beat(ME, "X", 5, 0)] });
  assert.ok(ladder(top, "나").steps.every((x) => x.state !== "locked"), "1위면 잠긴 팀이 없다");
  assert.equal(ladder(top, "나").target.rank, 2);
});

test("사다리: 이기면 다음 팀이 열리고, 비기거나 지면 열리지 않고 재도전은 된다", () => {
  let win = 0, held = 0;
  for (let i = 0; i < 200; i++) {
    const s = sixth({ id: `s${i}` }), l = playRound(s, "나", "E", 0, 3), d = playRound(s, "나", "E", 1, 1), w = playRound(s, "나", "E", 1, 0);
    for (const r of [l, d]) {
      assert.deepEqual([r.opened, r.season.opened, r.season.beaten, r.season.news], [null, [], [], null]);
      const n = ladder(r.season, "나");
      assert.ok(canPlay(r.season, "나", "E"), "바로 재도전할 수 있다");
      assert.ok(n.steps.every((x) => x.id === "E" || x.state === "locked" || x.rank >= n.me.rank - 1), "재도전 말고는 새로 열린 팀이 없다");
      held += 1;
    }
    assert.ok(w.season.opened.includes("D"), "이기면 4위가 열린다");
    const dd = ladder(w.season, "나").steps.find((x) => x.id === "D")!;
    assert.notEqual(dd.state, "locked");
    if (dd.rank < w.rank) { win += 1; assert.equal(w.opened?.id, "D"); assert.equal(w.season.news, "D"); assert.equal(ladder(w.season, "나").target.id, "D", "방금 열린 팀이 다음 도전 상대다"); }
    assert.equal(playedOf(w.season) - playedOf(s), 1);
  }
  assert.ok(win > 50, `${win}`);
  assert.equal(held, 400);
  const again = playRound(playRound(sixth(), "나", "E", 1, 0).season, "나", "F", 0, 1).season;
  assert.ok(again.opened.includes("D"), "한 번 열린 상대는 져도 그대로 열려 있다");
});

test("잠긴 팀의 안내는 늘 지금 도전할 수 있고 아직 못 이긴 팀을 가리킨다", () => {
  const rnd = seeded("walk");
  for (let i = 0; i < 300; i++) {
    let s = season({ id: `w${i}` });
    for (let g = 0; g < SEASON_GAMES - 1; g++) {
      const l = ladder(s, "나");
      assert.equal(l.steps.length, 8);
      for (const x of l.steps) {
        assert.equal(x.state === "locked", !!x.need);
        if (x.need) {
          assert.ok(x.need.rank > x.rank && x.need.rank < l.me.rank && canPlay(s, "나", x.need.id));
          const up = l.steps[x.need.rank - 2], won = playRound(s, "나", x.need.id, 1, 0).season;
          assert.ok(canPlay(won, "나", up.id), "안내한 팀을 이기면 그 바로 위 팀이 열린다");
        }
        if (x.state === "locked") assert.ok(x.rank < l.me.rank - 1);
        if (x.id === l.target.id) assert.ok(l.me.rank === 1 || x.state === "next");
      }
      const can = l.steps.filter((x) => x.state !== "me" && x.state !== "locked"), pick = can[Math.floor(rnd() * can.length)];
      s = playRound(s, "나", pick.id, Math.floor(rnd() * 4), Math.floor(rnd() * 3)).season;
      assert.ok(validSeason(JSON.parse(JSON.stringify(s))));
      const rows = standings(s, "나");
      assert.ok(rows.every((r) => r.played === g + 1), "모든 팀의 경기 수가 같다");
      assert.equal(rows.reduce((t, r) => t + r.gd, 0), 0);
    }
  }
});

test("시즌: 정한 경기 수를 마치면 1~2위 승격, 7~8위 강등, 새 시즌은 잠금을 새로 정한다", () => {
  const seen = new Set<string>();
  for (let k = 0; k < 60; k++) {
    let v = start(k + 1), n = 0;
    v = startSeason({ ...v, league: { ...v.league, tier: k % TIERS.length } }, snap);
    const from = v.league.tier, no = v.league.season.no, strong = k % 3;
    for (;;) {
      const id = ladder(v.league.season, v.team.name).target.id;
      const r = settle(v, snap, { id: `${k}-${n++}`, us: strong === 0 ? 4 : 1, them: strong === 1 ? 5 : strong === 2 ? 1 : 0, rating: 7, rival: { id, name: "x" }, derby: null, week: "", at: n, scorers: [], formations: ["balanced"], subs: 0 });
      v = r.save;
      if (!r.league!.finish) { assert.equal(v.league.season.no, no); continue; }
      const f = r.league!.finish;
      assert.equal(n, SEASON_GAMES);
      const want = f.rank <= 2 ? Math.min(3, from + 1) : f.rank >= 7 ? Math.max(0, from - 1) : from;
      assert.deepEqual([v.league.tier, f.to, f.move], [want, want, want > from ? "up" : want < from ? "down" : "stay"]);
      assert.deepEqual([v.league.season.no, v.league.season.games, v.league.season.opened, v.league.season.beaten], [no + 1, [], [], []]);
      seen.add(f.move);
      break;
    }
  }
  assert.deepEqual([...seen].sort(), ["down", "stay", "up"]);
});

test("팀을 바꿔도 리그 성적은 이어지고, 상대로 있던 팀을 맡으면 예전 팀이 그 자리를 채운다", () => {
  const v = start(), id = v.league.season.teams[2].id;
  const played = settle(v, snap, { id: "a", us: 2, them: 0, rating: 7, rival: { id: v.league.season.teams[6].id, name: "x" }, derby: null, week: "", at: 1, scorers: [], formations: ["balanced"], subs: 0 }).save;
  const w = switchTeam({ ...played, unlocked: { ...played.unlocked, [id]: 2 } }, snap, id);
  const s = w.league.season;
  assert.equal(new Set(s.teams.map((t) => t.id)).size, 7);
  assert.ok(!s.teams.some((t) => t.id === id) && s.teams.some((t) => t.id === v.team.id));
  assert.deepEqual(standings(s, w.team.name).map((r) => r.pts), standings(played.league.season, "x").map((r) => r.pts));
});

test("병합: 경기 ID 로 합치고, 두 번 합쳐도 늘지 않고, 전적은 합친 기록에서 다시 센다", () => {
  const add = (v: Save, ids: [string, number, number][]) => ids.reduce((a, [id, us, at]) => settle(a, snap, { id, us, them: 1, rating: 7, rival: { id: a.league.season.teams[6].id, name: "x" }, derby: null, week: "", at, scorers: [], formations: ["balanced"], subs: 0 }).save, v);
  const base = start(1), account = add(base, [["a", 2, 10], ["b", 0, 20]]), device = { ...add(start(2), [["c", 3, 15], ["d", 1, 30]]), carry: { win: 2, draw: 0, loss: 1, us: 5, them: 3, best: 2 } };
  const both = { ...device, matches: [...device.matches, account.matches[1]].sort((x, y) => y.at - x.at) };
  const { save, info } = mergeSaves(account, both, true);
  assert.deepEqual(save.matches.map((m) => m.id), ["d", "b", "c", "a"]);
  assert.deepEqual([info.added, info.same, info.fetched], [2, 1, 1]);
  const t = totalsOf(save.matches, save.carry);
  assert.deepEqual([t.games, t.win, t.draw, t.loss, t.us], [7, 4, 1, 2, 11]);
  assert.deepEqual(Object.keys(save.unlocked).sort(), [...new Set([...Object.keys(account.unlocked), ...Object.keys(device.unlocked)])].sort());
  assert.ok(parseSave(JSON.stringify(save)).kind === "ok");
  const twice = mergeSaves(save, both, false);
  assert.deepEqual([twice.save.matches, twice.save.carry, twice.info.added], [save.matches, save.carry, 0]);
  const high = { ...device, league: { ...device.league, tier: 2 } };
  assert.deepEqual([mergeSaves(account, high, true).save.team, mergeSaves(high, account, true).save.league.tier], [high.team, 2], "팀과 리그는 앞선 쪽을 통째로 따른다");
});

test("가입 입력: 어느 칸이 문제인지 알려 준다", () => {
  const ok = { nickname: "감독 하나", email: "a@b.co", password: "12345678", confirm: "12345678", agree: true };
  assert.deepEqual(checkSignup(ok), {});
  assert.deepEqual(Object.keys(checkSignup({ nickname: " ", email: "a@b", password: "1234567", confirm: "x", agree: false })), ["nickname", "email", "password", "confirm", "agree"]);
  assert.ok(checkSignup({ ...ok, nickname: "<b>" }).nickname && checkSignup({ ...ok, nickname: "가".repeat(13) }).nickname);
  assert.equal(nicknameKey("Ab c"), nicknameKey("aＢＣ"));
});

test("순위 산정 방법: 화면 문구가 자세한 설명과 작품 설명에 같은 글자로 있다", () => {
  for (const f of ["docs/DETAILS.md", "docs/about.md"]) {
    const text = readFileSync(f, "utf8");
    for (const { title, lines } of RULES) for (const x of [title, ...lines]) assert.ok(text.includes(x), `${f}: ${x}`);
  }
});
