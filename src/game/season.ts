// 리그 시즌: 8팀 순위표, 도전 사다리, 시즌 마감. 화면·저장과 떨어진 순수 코드다. 규칙을 설명하는 문구는 rules.ts 에 있다.
import { DEMOTE_FROM, PROMOTE_TO, SEASON_GAMES } from "./config";

/** 순위표에서 내 팀을 가리키는 이름. 맡은 브랜드를 바꿔도 내 성적은 이어진다. */
export const ME = "me";
export type SeasonTeam = { id: string; name: string; power: number };
/** a 팀 x : y b 팀 */
export type SeasonGame = { a: string; b: string; x: number; y: number };
export type Season = {
  id: string;
  no: number;
  /** 상대 7팀. 시즌을 시작할 때의 순서(전력이 센 팀부터) */
  teams: SeasonTeam[];
  games: SeasonGame[];
  /** 이번 시즌에 이긴 상대 */
  beaten: string[];
  /** 중간 팀을 이겨서 연 상대. 시즌이 끝날 때까지 열려 있다. */
  opened: string[];
  /** 방금 이겨서 새로 열린 상대(다음 경기 전까지 알려 준다) */
  news: string | null;
  /** 방금 비기거나 진 상대. 순위가 벌어져도 다음 경기에서 바로 재도전할 수 있다. */
  rematch: string | null;
  /** 상대가 전력 순서대로 시작 승점을 받는 시즌인지(이 규칙이 생기기 전에 시작한 시즌에는 없다) */
  head?: boolean;
};
export const NO_SEASON: Season = { id: "", no: 0, teams: [], games: [], beaten: [], opened: [], news: null, rematch: null };

export type Rng = () => number;
/** 글자로 정해지는 난수. 같은 글자면 늘 같은 순서로 나온다. */
export function seeded(text: string): Rng {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 시작 승점: 전력이 가장 센 상대 6점부터 한 점씩 줄어 일곱째는 0점. 내 팀도 0점 */
export const headStart = (i: number) => Math.max(0, 6 - i);
export type Row = { id: string; name: string; rank: number; played: number; win: number; draw: number; loss: number; gf: number; ga: number; gd: number; pts: number };
/** 순위표: 승점 → 골득실 → 넣은 골 → 직접 붙은 결과 → 시즌 시작 순서(내 팀은 맨 아래) */
export function standings(s: Season, mine: string): Row[] {
  const rows = [...s.teams, { id: ME, name: mine }].map((t): Row => ({ id: t.id, name: t.name, rank: 0, played: 0, win: 0, draw: 0, loss: 0, gf: 0, ga: 0, gd: 0, pts: 0 }));
  const by = new Map(rows.map((r) => [r.id, r]));
  const add = (id: string, f: number, a: number) => {
    const r = by.get(id);
    if (!r) return;
    r.played += 1;
    r.gf += f;
    r.ga += a;
    r.gd = r.gf - r.ga;
    if (f > a) [r.win, r.pts] = [r.win + 1, r.pts + 3];
    else if (f === a) [r.draw, r.pts] = [r.draw + 1, r.pts + 1];
    else r.loss += 1;
  };
  for (const g of s.games) {
    add(g.a, g.x, g.y);
    add(g.b, g.y, g.x);
  }
  if (s.head) rows.forEach((r, i) => { if (r.id !== ME) r.pts += headStart(i); });
  const start = new Map(rows.map((r, i) => [r.id, i]));
  const even = (a: Row, b: Row) => a.pts === b.pts && a.gd === b.gd && a.gf === b.gf;
  // 세 팀 이상이 모두 같을 때도 순서가 꼬이지 않게, 같은 팀끼리 붙은 경기의 (이긴 수 - 진 수)로 견준다.
  const direct = new Map(rows.map((r) => {
    const peers = new Set(rows.filter((x) => x !== r && even(x, r)).map((x) => x.id));
    return [r.id, s.games.reduce((n, g) => (g.a === r.id && peers.has(g.b) ? n + Math.sign(g.x - g.y) : g.b === r.id && peers.has(g.a) ? n + Math.sign(g.y - g.x) : n), 0)];
  }));
  rows.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || direct.get(b.id)! - direct.get(a.id)! || start.get(a.id)! - start.get(b.id)!);
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows;
}
/** 시즌의 보스: 전력이 가장 센 상대 */
export const bossOf = (s: Season) => s.teams[0]?.id ?? null;
/** 시즌 마지막 경기에 무엇이 걸렸는지. 마지막 경기가 아니면 null */
export function decider(s: Season, mine: string, canRise: boolean, canFall: boolean): { name: string; text: string } | null {
  if (playedOf(s) !== SEASON_GAMES - 1) return null;
  const rows = standings(s, mine), me = rows.find((r) => r.id === ME)!, up = rows[PROMOTE_TO - 1], safe = rows[DEMOTE_FROM - 1];
  if (canRise && (me.rank <= PROMOTE_TO || up.pts - me.pts <= 3)) return { name: "승격 결정전", text: me.rank <= PROMOTE_TO ? `지금 ${me.rank}위예요. 이 자리를 지키면 승격해요.` : `지금 ${me.rank}위, ${PROMOTE_TO}위와 승점 ${up.pts - me.pts}점 차이예요. 이기면 승격할 수 있어요.` };
  if (canFall && (me.rank >= DEMOTE_FROM || me.pts - safe.pts <= 3)) return { name: "잔류 결정전", text: me.rank >= DEMOTE_FROM ? `지금 ${me.rank}위예요. 이겨야 강등을 피할 수 있어요.` : `지금 ${me.rank}위예요. 지면 강등될 수 있어요.` };
  return { name: "시즌 마지막 경기", text: `지금 ${me.rank}위예요. 이 경기로 최종 순위가 정해져요.` };
}

/** 이번 시즌에 치른 경기 수(모든 팀이 같다) */
export const playedOf = (s: Season) => s.games.length / 4;

/** below: 언제든 가능 · next: 다음 도전 · open: 도전 가능 · locked: 중간 팀을 먼저 이겨야 함 */
export type Step = Row & { state: "me" | "below" | "next" | "open" | "locked"; need: Row | null };
export type Ladder = { steps: Step[]; me: Row; target: Row };
export function ladder(s: Season, mine: string): Ladder {
  const rows = standings(s, mine), me = rows.find((r) => r.id === ME)!, at = me.rank - 1;
  const open = new Set<string>(rows.slice(at + 1).map((r) => r.id));
  // 바로 위 팀은 늘 열려 있고, 그 위로는 열린 팀을 이길 때마다 한 팀씩 더 열린다.
  for (let i = at - 1, reach = true; i >= 0; i--) {
    const id = rows[i].id;
    if (reach || s.opened.includes(id)) open.add(id);
    reach = open.has(id) && s.beaten.includes(id);
  }
  // 다음 도전은 방금 열린 팀, 없으면 사다리로 연 팀 가운데 가장 높은 팀이다. 재도전 상대는 열어만 둔다.
  const above = rows.slice(0, at);
  const fresh = above.filter((r) => open.has(r.id) && !s.beaten.includes(r.id));
  const target = fresh.find((r) => r.id === s.news) ?? fresh[0] ?? above[0] ?? rows[1];
  if (s.rematch) open.add(s.rematch);
  return {
    me, target,
    steps: rows.map((r, i): Step => ({
      ...r,
      state: r === me ? "me" : r === target ? "next" : i > at ? "below" : open.has(r.id) ? "open" : "locked",
      need: i < at && !open.has(r.id) ? rows.slice(i + 1, at).find((x) => open.has(x.id))! : null,
    })),
  };
}
export const canPlay = (s: Season, mine: string, id: string) => ladder(s, mine).steps.some((x) => x.id === id && x.state !== "me" && x.state !== "locked");

/** 내가 뛰지 않은 경기: 전력 차이로 기대 득점을 정하고 그 둘레에서 뽑는다(푸아송 분포). */
function simulate(a: SeasonTeam, b: SeasonTeam, rng: Rng): SeasonGame {
  const goals = (gap: number) => {
    const limit = Math.exp(-Math.min(4, Math.max(0.4, 1.6 + gap * 0.06)));
    let n = 0;
    for (let p = rng(); p > limit && n < 9; p *= rng()) n += 1;
    return n;
  };
  return { a: a.id, b: b.id, x: goals(a.power - b.power), y: goals(b.power - a.power) };
}

export type Finish = { no: number; rank: number; move: "up" | "stay" | "down" };
export type Round = { season: Season; opened: Row | null; rank: number; finish: Finish | null };
/** 내 경기 하나 = 리그 한 라운드. 남은 여섯 팀도 서로 한 경기씩 치러 모든 팀의 경기 수가 같다. */
export function playRound(s: Season, mine: string, rivalId: string, us: number, them: number): Round {
  const before = ladder(s, mine), was = new Set(before.steps.filter((x) => x.state !== "locked").map((x) => x.id));
  const rng = seeded(`${s.id}:${playedOf(s)}`);
  const rest = s.teams.filter((t) => t.id !== rivalId).map((t) => ({ t, k: rng() })).sort((a, b) => a.k - b.k).map((x) => x.t);
  const games = [...s.games, { a: ME, b: rivalId, x: us, y: them }];
  for (let i = 0; i + 1 < rest.length; i += 2) games.push(simulate(rest[i], rest[i + 1], rng));
  const win = us > them;
  let next: Season = { ...s, games, news: null, rematch: win ? null : rivalId, beaten: win && !s.beaten.includes(rivalId) ? [...s.beaten, rivalId] : s.beaten };
  let news: Row | null = null;
  if (win) {
    // 위 팀을 이기면 경기 전 순위에서 그 바로 위였던 팀이 열린다. 라운드 뒤 순위가 바뀌어도 열린 채로 둔다.
    const hit = before.steps.findIndex((x) => x.id === rivalId), up = hit < before.me.rank - 1 && hit > 0 ? before.steps[hit - 1].id : null;
    if (up) next = { ...next, opened: [...new Set([...next.opened, up])] };
    const now = ladder(next, mine), above = now.steps.filter((x) => x.rank < now.me.rank && x.state !== "locked");
    next = { ...next, opened: [...new Set([...next.opened, ...above.filter((x) => x.rank < now.me.rank - 1).map((x) => x.id)])] };
    news = above.find((x) => x.id === up && !was.has(x.id)) ?? above.find((x) => x.id === now.target.id && !was.has(x.id)) ?? null;
    next.news = news?.id ?? null;
  }
  const rank = standings(next, mine).find((r) => r.id === ME)!.rank;
  const done = playedOf(next) >= SEASON_GAMES;
  return { season: next, opened: done ? null : news, rank, finish: done ? { no: s.no, rank, move: rank <= PROMOTE_TO ? "up" : rank >= DEMOTE_FROM ? "down" : "stay" } : null };
}

/** 상대 한 팀을 다른 팀으로 바꾼다. 성적과 잠금은 그 자리 그대로 이어진다. */
export function replaceTeam(s: Season, from: string, to: SeasonTeam): Season {
  const id = (x: string) => (x === from ? to.id : x);
  return { ...s, teams: s.teams.map((t) => (t.id === from ? to : t)), games: s.games.map((g) => ({ ...g, a: id(g.a), b: id(g.b) })), beaten: s.beaten.map(id), opened: s.opened.map(id), news: s.news && id(s.news), rematch: s.rematch && id(s.rematch) };
}
const texts = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 7 && v.every((x) => typeof x === "string");
const goalsOk = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
export function validSeason(v: unknown): v is Season {
  const s = v as Season;
  return !!s && typeof s.id === "string" && Number.isInteger(s.no) && Array.isArray(s.teams) && (s.teams.length === 0 || s.teams.length === 7) &&
    s.teams.every((t) => typeof t?.id === "string" && typeof t.name === "string" && Number.isFinite(t.power)) &&
    Array.isArray(s.games) && s.games.length % 4 === 0 && s.games.length < SEASON_GAMES * 4 && s.games.every((g) => typeof g?.a === "string" && typeof g.b === "string" && goalsOk(g.x) && goalsOk(g.y)) &&
    texts(s.beaten) && texts(s.opened) && (s.news === null || typeof s.news === "string") && (s.rematch === null || typeof s.rematch === "string");
}
