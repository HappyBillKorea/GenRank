// 경기 기록과 거기서 계산하는 누적 전적. 누적 숫자를 따로 저장하지 않고 기록에서 셈해 서로 어긋나지 않게 한다.
import type { Formation, Match, MatchEvent } from "./engine";
import { FORMATIONS, minuteOf } from "./engine";
import { MAX_SUBS } from "./config";
import { isLeague, LEAGUES, type LeagueKey } from "./leagues";

export type Outcome = "win" | "draw" | "loss";
export type Scorer = { us: boolean; name: string; minute: number };
export type MatchRecord = {
  id: string;
  /** 경기가 끝난 시각 */
  at: number;
  /** GenRank 측정 주 */
  week: string;
  mine: { id: string | null; name: string };
  rival: { id: string | null; name: string };
  us: number;
  them: number;
  outcome: Outcome;
  /** 경기를 치른 리그 등급(TIERS 의 번호) */
  tier: number;
  /** 카테고리 리그. 없으면 리그가 나뉘기 전의 오픈 리그 경기 */
  league?: LeagueKey;
  derby: string | null;
  rating: number;
  /** 아래 셋은 예전 버전에서 옮겨 온 기록이면 null(남아 있지 않은 값을 지어내지 않는다) */
  scorers: Scorer[] | null;
  /** 쓴 순서대로. 첫 번째가 시작 포메이션 */
  formations: Formation[] | null;
  subs: number | null;
};
/** 경기별 기록이 남아 있지 않은 예전 경기의 합계 */
export type Carry = { win: number; draw: number; loss: number; us: number | null; them: number | null; best: number };
export const NO_CARRY: Carry = { win: 0, draw: 0, loss: 0, us: 0, them: 0, best: 0 };
/** 기기에 남기는 경기 수. 넘으면 가장 오래된 경기를 합계로 접는다. */
export const MAX_MATCHES = 3000;

export function uuid(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** 끝난 경기에서 남길 값을 뽑는다. start 는 시작 포메이션 */
export function detailsOf(m: Match, start: Formation): Pick<MatchRecord, "scorers" | "formations" | "subs"> {
  const byName = (e: MatchEvent) => (Object.keys(FORMATIONS) as Formation[]).find((f) => FORMATIONS[f].name === e.who);
  return {
    scorers: m.goals.map((g) => ({ us: g.side === "home", name: g.name, minute: minuteOf(g.t) })),
    formations: [start, ...m.events.filter((e) => e.side === "home" && e.kind === "formation").flatMap((e) => byName(e) ?? [])],
    subs: MAX_SUBS - m.home.subsLeft,
  };
}

export type Tally = { games: number; win: number; draw: number; loss: number };
const tally = (ms: Pick<MatchRecord, "outcome">[]): Tally => {
  const n = (o: Outcome) => ms.filter((m) => m.outcome === o).length;
  return { games: ms.length, win: n("win"), draw: n("draw"), loss: n("loss") };
};
/** 이어서 이긴 횟수의 최댓값 */
const longest = (ms: MatchRecord[]) => ms.reduce(([best, run], m) => (m.outcome === "win" ? [Math.max(best, run + 1), run + 1] : [best, 0]), [0, 0])[0];

export type Totals = Tally & { rate: number; streak: number; best: number; us: number; them: number; noGoals: number };
/** 누적 전적. matches 는 최근 경기가 앞이다. noGoals 는 득점·실점이 남아 있지 않은 예전 경기 수 */
export function totalsOf(matches: MatchRecord[], carry: Carry): Totals {
  const t = tally(matches), old = carry.win + carry.draw + carry.loss;
  const games = t.games + old, win = t.win + carry.win;
  const i = matches.findIndex((m) => m.outcome !== "win");
  return {
    games, win, draw: t.draw + carry.draw, loss: t.loss + carry.loss, rate: games ? win / games : 0,
    streak: i < 0 ? matches.length : i, best: Math.max(longest(matches), carry.best),
    us: matches.reduce((s, m) => s + m.us, carry.us ?? 0), them: matches.reduce((s, m) => s + m.them, carry.them ?? 0),
    noGoals: carry.us == null ? old : 0,
  };
}
export const derbyTally = (ms: MatchRecord[]) => tally(ms.filter((m) => m.derby));
/** 리그별 내 전적. 치른 적 있는 리그만 */
export const leagueTallies = (ms: MatchRecord[]) => LEAGUES.map((l) => ({ key: l.key, ...tally(ms.filter((m) => (m.league ?? "open") === l.key)) })).filter((t) => t.games > 0);
export type RivalTally = Tally & { name: string; us: number; them: number; derby: boolean };
/** 상대 팀별 전적. 많이 붙은 순서 */
export function rivalTallies(ms: MatchRecord[]): RivalTally[] {
  const by = new Map<string, MatchRecord[]>();
  for (const m of ms) by.set(m.rival.name, [...(by.get(m.rival.name) ?? []), m]);
  return [...by].map(([name, list]) => ({ name, ...tally(list), us: list.reduce((s, m) => s + m.us, 0), them: list.reduce((s, m) => s + m.them, 0), derby: list.some((m) => m.derby) }))
    .sort((a, b) => b.games - a.games || b.win - a.win || a.name.localeCompare(b.name, "ko"));
}

/** 새 기록을 앞에 넣는다. 같은 경기는 두 번 넣지 않고, 한도를 넘은 오래된 경기는 합계로 접는다. */
export function addMatch(matches: MatchRecord[], carry: Carry, m: MatchRecord, max = MAX_MATCHES): { matches: MatchRecord[]; carry: Carry } {
  return matches.some((x) => x.id === m.id) ? { matches, carry } : fold([m, ...matches], carry, max);
}
/** 한도를 넘은 오래된 경기를 합계로 접는다. all 은 최근 경기가 앞 */
export function fold(all: MatchRecord[], carry: Carry, max = MAX_MATCHES): { matches: MatchRecord[]; carry: Carry } {
  if (all.length <= max) return { matches: all, carry };
  const t = totalsOf(all.slice(max), carry), whole = totalsOf(all, carry);
  return { matches: all.slice(0, max), carry: { win: t.win, draw: t.draw, loss: t.loss, us: carry.us == null ? null : t.us, them: carry.them == null ? null : t.them, best: whole.best } };
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const side = (v: unknown) => !!v && typeof (v as { name?: unknown }).name === "string";
export function validMatch(v: unknown): v is MatchRecord {
  const m = v as MatchRecord;
  return !!m && typeof m.id === "string" && num(m.at) && side(m.mine) && side(m.rival) && num(m.us) && num(m.them) && ["win", "draw", "loss"].includes(m.outcome) && num(m.tier) && (m.league === undefined || isLeague(m.league)) && num(m.rating) &&
    (m.scorers === null || (Array.isArray(m.scorers) && m.scorers.every((s) => typeof s?.name === "string" && num(s.minute)))) &&
    (m.formations === null || (Array.isArray(m.formations) && m.formations.every((f) => f in FORMATIONS))) && (m.subs === null || num(m.subs));
}
export const validCarry = (c: Carry | undefined): c is Carry => !!c && num(c.win) && num(c.draw) && num(c.loss) && num(c.best) && (c.us === null || num(c.us)) && (c.them === null || num(c.them));

/** 익명 프로필. 닉네임은 게스트일 때 이 기기에서만 쓴다. ID 는 계정에 합칠 때 같은 게스트 기록을 두 번 더하지 않게 하는 데만 쓴다. */
export type Profile = { v: 1; id: string; nickname: string; since: number };
export const PROFILE_KEY = "rankmon.profile";
export const cleanNickname = (s: string) => Array.from(s.replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trimStart()).slice(0, 12).join("");
/** 저장된 프로필을 읽고, 없거나 깨진 칸만 새로 채운다. */
export function readProfile(raw: string | null, now: number): Profile {
  let p: Partial<Profile> = {};
  try {
    p = (JSON.parse(raw ?? "{}") as Partial<Profile>) ?? {};
  } catch {
    /* 깨진 값 */
  }
  return { v: 1, id: typeof p.id === "string" && /^[0-9a-f-]{36}$/.test(p.id) ? p.id : uuid(), nickname: typeof p.nickname === "string" ? cleanNickname(p.nickname).trim() : "", since: num(p.since) && p.since > 0 ? p.since : now };
}
