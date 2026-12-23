import { test } from "node:test";
import assert from "node:assert/strict";
import { careersOf, newTitles } from "../src/game/career";
import { choose, clutchOf, weaknessOf, withPlan } from "../src/game/clutch";
import { BOSS_COINS, CATEGORIES, CLUTCH_AT, CLUTCH_SECONDS, DAILY_COINS, PLAN_BONUS, REWARD, SEASON_GAMES } from "../src/game/config";
import { attack, createMatch, goalParts, oddsOf, type Formation, type Match } from "../src/game/engine";
import { dailyDone, dailyOf, dailyText, settleDaily } from "../src/game/daily";
import { mergeSaves } from "../src/game/merge";
import type { MatchRecord } from "../src/game/records";
import { MatchRunner, playOut } from "../src/game/runner";
import { bestXI, loanCost, loanIn, myTeam, newSave, offerTeams, parseSave, risersOf, rivalOf, settle, squadOf, startSeason, type Save } from "../src/game/save";
import { bossOf, decider, ladder, ME, NO_SEASON, seeded, standings, type Season } from "../src/game/season";
import { buildSnapshot } from "../src/game/server";

// 시즌 상대를 정하는 난수를 고정해 시험이 늘 같은 경기로 돈다.
let ids = 0;
crypto.randomUUID = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, "0")}` as const;
const snap = buildSnapshot(CATEGORIES.map(({ key }, c) => ({ key, name: key, aiTotal: 6, trials: 24, questions: 6, rows: Array.from({ length: 60 }, (_, i) => i).filter((i) => (c * 7 + i * 5) % CATEGORIES.length < (i % 14) + 2).map((i, r) => ({ id: `b${i}`, name: `시험${i}`, rank: r + 1, prev: r + 1 + ((i * c) % 5), ai: 1 + ((i + c) % 6), mentions: (i * 3 + c) % 24, sources: (i + c) % 25, old: null })) })), new Map(), "2026-12-20", "");
const start = (n = 1): Save => newSave(snap, offerTeams(snap, seeded(`t${n}`))[0], 1);
const dealt = new Map<number, Match>();
const deal = (n: number): Match => structuredClone(dealt.get(n) ?? dealt.set(n, make(n)).get(n)!);
const make = (n: number): Match => { const v = start(n), r = seeded(`d${n}`); return createMatch(myTeam(v), rivalOf(snap, v, v.league.season.teams[6].id, r)!.team, n * 7919); };
const FRAME = 1 / 60;

test("승부처: 우리 공격 직전에만 나오고, 고르지 않으면 결과가 그대로다", () => {
  let shown = 0;
  for (let i = 1; i <= 25; i++) {
    const m = deal(i), r = new MatchRunner(m, seeded(`v${i}`));
    let open = 0, real = 0;
    const titles: string[] = [];
    while (!r.over && real < 100) {
      const was = r.clutch;
      r.step(FRAME); real += FRAME;
      if (!was && r.clutch) {
        shown += 1; open = 0;
        assert.ok(!titles.includes(r.clutch.title), "한 경기에 같은 상황이 두 번 나오지 않는다");
        titles.push(r.clutch.title);
        assert.ok(r.m.schedule[0] - r.t > 0.65 && !r.busy);
        assert.equal(attack(r.m, r.m.schedule[0]).events.at(-1)!.side === "home" || attack(r.m, r.m.schedule[0]).events.some((e) => e.t === r.m.schedule[0] && e.side === "home" && e.p != null), true);
        assert.equal(r.clutch.choices.length, 2);
      }
      if (r.clutch) open += FRAME;
      if (was && !r.clutch) assert.ok(Math.abs(open - CLUTCH_SECONDS) < 0.1, `${open}`);
    }
    assert.ok(real < 60 + 3 + CLUTCH_AT.length * CLUTCH_SECONDS, `${real}초`);
    const auto = playOut(m);
    assert.deepEqual([r.m.score, r.m.goals], [auto.score, auto.goals]);
  }
  assert.ok(shown >= 40, `${shown}번`);
});

test("승부처: 화면에 보인 확률로 다음 우리 공격이 계산되고, 대가도 한 번만 치른다", () => {
  const kinds = new Set<string>();
  // 이 시험 자료에는 질문 등장률이 없어 찬스 메이킹이 비어 있다. 절반에는 채워 세 상황을 모두 본다.
  const full = (i: number) => { const m = deal(i); if (i % 2) for (const p of m.home.field) if (!p.card.youth) p.card.asked = 3; return m; };
  for (let i = 1; i <= 60; i++) for (const c of clutchOf(full(i), i % 2).choices) {
    const m = full(i), title = clutchOf(m, i % 2).title, x = choose(m, c);
    kinds.add(title);
    assert.ok(c.add >= 0 && c.add <= 0.2 && c.p >= 0.04 && c.p <= 0.8);
    if (!x.boost) continue;
    let k = x, used = false;
    while (k.schedule.length) {
      const before = k, side = attack(k, k.schedule[0]);
      const e = side.events.slice(k.events.length).find((e) => e.p != null)!;
      k = side;
      if (e.side === "home") {
        assert.equal(e.parts!.choice, used ? 0 : c.add);
        if (!used && c.only) assert.equal(e.id, c.only, "고른 선수가 슛한다");
        if (!used && c.only && before === x) assert.ok(Math.abs(e.p! - c.p) < 0.03, `${e.p} ${c.p}`);
        used = true;
      }
    }
    assert.equal(k.boost === undefined, used, "한 번 쓰면 사라진다");
  }
  assert.deepEqual([...kinds].sort(), ["승부를 걸 시간!", "역습 기회!", "좋은 위치에서 프리킥!"].sort());
  const m = deal(3), risky = { ...m, risk: 0.08 };
  let k: Match = risky, hits = 0;
  while (k.schedule.length) { const n = attack(k, k.schedule[0]); hits += n.events.slice(k.events.length).filter((e) => e.side === "away" && e.parts?.choice === 0.08).length; k = n; }
  assert.ok(hits <= 1 && (hits === 1) === (k.risk === undefined));
});

test("약점: 늘 할 수 있는 공략을 내놓고, 맞추면 득점 확률이 정한 만큼 오른다", () => {
  const plans = new Set<string>();
  for (let i = 1; i <= 40; i++) {
    const v = start(i), r = rivalOf(snap, v, v.league.season.teams[6].id, seeded(`w${i}`))!, squad = squadOf(v), w = weaknessOf(r.team, squad);
    plans.add(w.plan);
    const fit = (["attack", "balanced", "defense"] as Formation[]).map((f) => bestXI(squad, f)).find((x) => w.met(x.xi, x.formation)) ?? null;
    assert.ok(w.met(squad, "attack") || w.met(squad, "balanced") || w.met(squad, "defense"));
    if (!fit) continue;
    const mine = myTeam({ ...v, formation: fit.formation, starters: fit.xi.map((c) => c.id), bench: [] }), on = withPlan(mine, w);
    assert.equal(on.plan, PLAN_BONUS);
    const a = goalParts(mine, r.team), b = goalParts(on, r.team);
    assert.ok(b.total === 0.65 || a.total === 0.04 || Math.abs(b.total - a.total - PLAN_BONUS) < 1e-9);
    assert.equal(oddsOf(createMatch(mine, r.team, 1)).concede, oddsOf(createMatch(on, r.team, 1)).concede);
  }
  assert.ok(plans.size >= 2, [...plans].join());
});

test("시작 승점: 상대만 전력 순서로 받고, 예전 시즌은 그대로다", () => {
  const v = start(), rows = standings(v.league.season, "나");
  assert.deepEqual(rows.map((r) => r.pts), [6, 5, 4, 3, 2, 1, 0, 0]);
  assert.equal(rows[7].id, ME);
  assert.ok(standings({ ...v.league.season, head: undefined }, "나").every((r) => r.pts === 0));
});

test("보스: 시즌에 처음 이길 때만 보상을 준다", () => {
  const v = start(), boss = bossOf(v.league.season)!;
  const win = (x: Save, id: string, rival = boss) => settle(x, snap, { id, us: 1, them: 0, rating: 7, rival: { id: rival, name: "x" }, derby: null, week: "", at: 1, scorers: [], formations: ["balanced"], subs: 0 });
  const a = win(v, "1"), b = win(a.save, "2"), c = win(v, "3", v.league.season.teams[6].id);
  assert.deepEqual([a.boss, a.coins], [true, REWARD.win + REWARD.perGoal + BOSS_COINS]);
  assert.deepEqual([b.boss, c.boss, b.coins], [false, false, REWARD.win + REWARD.perGoal]);
});

test("결정전: 마지막 경기에서 승격이나 강등이 걸렸을 때만 알린다", () => {
  const teams = "ABCDEFG".split("").map((id, i) => ({ id, name: id, power: 90 - i }));
  const s = (n: number, mine: number, second: number): Season => {
    const games = [...Array.from({ length: mine }, () => ({ a: ME, b: "-", x: 1, y: 0 })), ...["A", "B"].flatMap((t) => Array.from({ length: second }, () => ({ a: t, b: "-", x: 1, y: 0 })))];
    while (games.length < n * 4) games.push({ a: "-", b: "-", x: 0, y: 0 });
    return { ...NO_SEASON, id: "x", no: 1, teams, games };
  };
  const last = SEASON_GAMES - 1;
  assert.equal(decider(s(last - 1, 5, 5), "나", true, true), null);
  assert.equal(decider(s(last, 5, 6), "나", true, true)!.name, "승격 결정전");
  assert.equal(decider(s(last, 0, 6), "나", true, true)!.name, "잔류 결정전");
  assert.equal(decider(s(last, 5, 6), "나", false, false)!.name, "시즌 마지막 경기");
});

test("오늘의 경기: 누구나 같은 경기이고, 하루에 한 번만 남고, 전적과 리그는 그대로다", () => {
  const now = Date.parse("2026-12-23T03:00:00Z"), a = dailyOf(snap, now), b = dailyOf(snap, now + 3600_000), c = dailyOf(snap, now + 86_400_000);
  assert.deepEqual([a.mine.id, a.rival.id, a.match.seed, a.auto], [b.mine.id, b.rival.id, b.match.seed, b.auto]);
  assert.notEqual(a.match.seed, c.match.seed);
  const end = playOut(a.match);
  assert.deepEqual([end.score.home, end.score.away], a.auto);
  const v = start(), one = settleDaily(v, a, end, 7.2), two = settleDaily(one.save, a, { ...end, score: { home: 9, away: 0 } }, 10), next = settleDaily(one.save, c, end, 7);
  assert.deepEqual([one.coins, two.coins, two.result.us, one.result.streak, next.result.streak], [DAILY_COINS, 0, a.auto[0], 1, 2]);
  assert.deepEqual([one.save.matches, one.save.league], [v.matches, v.league]);
  assert.ok(dailyDone(one.save, now) && !dailyDone(one.save, now + 86_400_000));
  const back = parseSave(JSON.stringify(one.save));
  assert.ok(back.kind === "ok" && back.save.daily?.day === a.day);
  assert.equal(mergeSaves(v, one.save, false).save.daily?.day, a.day);
  assert.ok(dailyText(one.result, "게임").includes("오늘의 경기 12/23"));
});

test("급상승 선수: 이번 주에 가장 많이 오른 상위권 카드이고 임대가 반값이다", () => {
  const up = risersOf(snap), v = { ...start(), coins: 1000 }, c = up.find((x) => x.teamId !== v.team.id)!;
  assert.equal(up.length, 3);
  assert.ok(up.every((x) => x.prev! > x.rank && x.rank <= 15));
  assert.equal(loanCost(c, up), loanCost(c) / 2);
  assert.equal(loanIn(v, c, up)!.coins, 1000 - loanCost(c) / 2);
});

test("선수 통산: 맡은 팀의 득점만 세고, 별명은 한 선수에게 하나씩 준다", () => {
  let n = 0;
  const g = (scorers: [string, number][], derby: string | null = null, mine = "me"): MatchRecord => ({ id: `${n++}`, at: 1000 - n, week: "", mine: { id: mine, name: "우리" }, rival: { id: "x", name: "x" }, us: scorers.length, them: 0, outcome: "win", tier: 0, derby, rating: 7, scorers: scorers.map(([name, minute]) => ({ us: true, name, minute })), formations: null, subs: null });
  // 최근 경기가 앞
  const list = [g([["은행", 80]], "은행"), g([["은행", 10], ["보험", 88]], "은행"), g([["은행", 30], ["보험", 77]], "은행"), g([["보험", 79], ["보험", 81], ["보험", 82]]), g([["은행", 5]], null, "other"), { ...g([]), scorers: null }];
  const c = careersOf(list, "me");
  assert.deepEqual(c.map((x) => [x.name, x.goals, x.games, x.run, x.title]), [["보험", 5, 3, 0, "해트트릭 장인"], ["은행", 3, 3, 3, "더비의 사나이"]]);
  assert.deepEqual(newTitles(list, "me").map((x) => x.name), ["은행"]);
  assert.deepEqual(careersOf([], "me"), []);
});

test("균형: 감독이 잘 고르면 승률이 오르지만 경기를 지배하지는 않는다", () => {
  // 네 경우 모두 같은 대진 · 같은 난수로 견준다. 전력이 비슷한 위 등급에서 잰다.
  const games = Array.from({ length: 600 }, (_, i) => { const w = start(1 + (i % 12)), v = startSeason({ ...w, league: { ...w.league, tier: 2 + (i % 2) } }, snap); return { v, r: rivalOf(snap, v, ladder(v.league.season, v.team.name).target.id, seeded(`b${i}`))! }; });
  const rate = (plan: boolean, pick: boolean) => {
    let win = 0;
    games.forEach(({ v, r }, i) => {
      let m = createMatch(plan ? { ...myTeam(v), plan: PLAN_BONUS } : myTeam(v), r.team, i * 977), k = 0;
      while (m.schedule.length) {
        const next = attack(m, m.schedule[0]), home = next.events.slice(m.events.length).some((e) => e.side === "home" && e.p != null);
        if (pick && home && k < 2 && m.schedule[0] >= CLUTCH_AT[k]) { const c = clutchOf(m, k++).choices; m = choose(m, c[0].p > c[1].p ? c[0] : c[1]); }
        m = attack(m, m.schedule[0]);
      }
      win += m.score.home > m.score.away ? 1 : m.score.home === m.score.away ? 0.5 : 0;
    });
    return win / games.length;
  };
  const [a, b, c, d] = [rate(false, false), rate(true, false), rate(false, true), rate(true, true)];
  console.log(`# 승률(무승부는 반): 그대로 ${(a * 100).toFixed(1)}% · 약점 공략 ${(b * 100).toFixed(1)}% · 승부처 ${(c * 100).toFixed(1)}% · 둘 다 ${(d * 100).toFixed(1)}%`);
  assert.ok(b > a + 0.02 && c > a && d > a + 0.04 && d < a + 0.2);
});
