import "server-only";
import { Prisma } from "@prisma/client";
import { RANK_MIN_GAMES, RANK_SHOWN } from "@/config/account";
import { isLeague, type LeagueKey } from "@/game/leagues";
import { mergeSaves, type Merged } from "@/game/merge";
import { MAX_MATCHES, NO_CARRY, type MatchRecord } from "@/game/records";
import { parseSave, type Save } from "@/game/save";
import { ME, standings } from "@/game/season";
import { prisma } from "@/lib/db";

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;

/** 기기가 보낸 저장본을 확인한다. 모양이 틀리면 null, 말이 안 되는 경기는 뺀다. 경기 결과 자체가 진짜인지는 확인할 수 없다(README 참고). */
function readDevice(state: unknown, matches: unknown): Save | null {
  if (!state || typeof state !== "object" || !Array.isArray(matches) || matches.length > MAX_MATCHES) return null;
  if (JSON.stringify(state).length > 400_000) return null;
  const got = parseSave(JSON.stringify({ ...state, matches }));
  if (got.kind !== "ok") return null;
  const seen = new Set<string>(), goals = (n: number) => Number.isInteger(n) && n >= 0 && n <= 40;
  const fine = (m: MatchRecord) => {
    if (seen.has(m.id) || !/^[\w-]{1,64}$/.test(m.id) || !goals(m.us) || !goals(m.them) || !(m.at > 0 && m.at < Date.now() + DAY) || JSON.stringify(m).length > 6000) return false;
    seen.add(m.id);
    return m.outcome === (m.us > m.them ? "win" : m.us < m.them ? "loss" : "draw");
  };
  const c = got.save.carry, count = (n: number) => Number.isInteger(n) && n >= 0 && n < 100_000;
  return { ...got.save, matches: got.save.matches.filter(fine).sort((a, b) => b.at - a.at), carry: count(c.win) && count(c.draw) && count(c.loss) ? c : NO_CARRY };
}
async function stored(tx: Tx, id: string, save: unknown): Promise<Save | null> {
  if (!save) return null;
  const rows = await tx.accountMatch.findMany({ where: { accountId: id }, orderBy: { at: "desc" }, select: { data: true } });
  const got = parseSave(JSON.stringify({ ...(save as object), matches: rows.map((r) => r.data) }));
  return got.kind === "ok" ? got.save : null;
}
const strip = ({ matches: _m, ...rest }: Save) => (void _m, rest);

/** 저장하고 누적 전적을 경기 기록에서 다시 센다. */
async function store(tx: Tx, id: string, rev: number, save: Save, fresh: MatchRecord[], oldest: number | null) {
  if (fresh.length) await tx.accountMatch.createMany({ skipDuplicates: true, data: fresh.map((m) => ({ accountId: id, matchId: m.id, at: new Date(m.at), outcome: m.outcome, league: m.league ?? "open", data: m as unknown as Prisma.InputJsonValue })) });
  // 한도를 넘어 합계로 접힌 오래된 경기는 두 번 세지 않게 지운다.
  if (oldest != null) await tx.accountMatch.deleteMany({ where: { accountId: id, at: { lt: new Date(oldest) } } });
  const n = Object.fromEntries((await tx.accountMatch.groupBy({ by: ["outcome"], where: { accountId: id }, _count: { _all: true } })).map((g) => [g.outcome, g._count._all])) as Record<string, number>;
  const win = (n.win ?? 0) + save.carry.win, draw = (n.draw ?? 0) + save.carry.draw, loss = (n.loss ?? 0) + save.carry.loss;
  await tx.account.update({
    where: { id },
    data: {
      rev, save: strip(save) as unknown as Prisma.InputJsonValue, lastSeenAt: new Date(), games: win + draw + loss, win, draw, loss, points: win * 3 + draw,
      leagueTier: save.league.tier, leagueRank: save.league.season.teams.length ? standings(save.league.season, save.team.name).find((r) => r.id === ME)!.rank : null, unlocked: Object.keys(save.unlocked),
    },
  });
}

export type SyncReply = { rev: number; save: Save | null; info: Merged | null; rank: MyRank };
/**
 * 기기 → 서버 동기화.
 * - 기기가 마지막으로 본 서버 상태(rev) 그대로면 새 값으로 덮고 새 경기만 넣는다.
 * - 그사이 다른 기기가 바꿨거나 처음 합치는 기기면 mergeSaves 로 합쳐 결과를 돌려준다.
 * - state 가 없으면 받아 가기만 한다.
 */
export async function sync(id: string, body: Record<string, unknown>): Promise<SyncReply | null> {
  const rev = Number.isInteger(body.rev) ? (body.rev as number) : -1;
  const guest = typeof body.guest === "string" && /^[0-9a-f-]{36}$/.test(body.guest) ? body.guest : null;
  const device = body.state == null ? null : readDevice(body.state, body.matches);
  if (body.state != null && !device) return null;
  const out = await prisma.$transaction(async (tx) => {
    // 같은 계정의 두 기기가 동시에 저장해도 한 번에 하나씩 처리한다.
    await tx.$queryRaw`SELECT id FROM accounts WHERE id = ${id} FOR UPDATE`;
    const a = await tx.account.findUniqueOrThrow({ where: { id }, select: { rev: true, save: true, guests: true } });
    const first = guest != null && !a.guests.includes(guest);
    if (first) await tx.account.update({ where: { id }, data: { guests: [...a.guests, guest].slice(-50) } });
    if (!device) {
      await tx.account.update({ where: { id }, data: { lastSeenAt: new Date() } });
      return { rev: a.rev, save: a.rev === rev ? null : await stored(tx, id, a.save), info: null };
    }
    const next = a.rev + 1, full = device.matches.length >= MAX_MATCHES ? device.matches.at(-1)!.at : null;
    if (a.rev === rev && !first) {
      await store(tx, id, next, device, device.matches, full);
      return { rev: next, save: null, info: null };
    }
    const mine = await stored(tx, id, a.save);
    if (!mine) {
      await store(tx, id, next, device, device.matches, full);
      const save = await stored(tx, id, strip(device));
      return { rev: next, save, info: { added: device.matches.length, same: 0, fetched: 0, teams: Object.keys(device.unlocked).length, from: "device" as const } };
    }
    const { save, info } = mergeSaves(mine, device, first);
    await store(tx, id, next, save, save.matches, save.matches.length >= MAX_MATCHES ? save.matches.at(-1)!.at : null);
    return { rev: next, save, info };
  }, { timeout: 20_000, maxWait: 10_000 });
  return { ...out, rank: await myRank(id) };
}

/** 이 계정의 서버 기록을 지운다. 계정은 남는다. all 이면 내 팀 · 리그까지, 아니면 경기 기록만 지운다. */
export async function resetRecords(id: string, all: boolean): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM accounts WHERE id = ${id} FOR UPDATE`;
    const a = await tx.account.findUniqueOrThrow({ where: { id }, select: { rev: true, save: true } });
    await tx.accountMatch.deleteMany({ where: { accountId: id } });
    const save = await stored(tx, id, a.save), rev = a.rev + 1;
    if (save && !all) await store(tx, id, rev, { ...save, carry: NO_CARRY }, [], null);
    else await tx.account.update({ where: { id }, data: { rev, save: all ? Prisma.DbNull : undefined, games: 0, win: 0, draw: 0, loss: 0, points: 0, leagueTier: 0, leagueRank: null, unlocked: [] } });
    return rev;
  });
}

export type RankRow = { rank: number; nickname: string; games: number; win: number; draw: number; loss: number; points: number; rate: number; me: boolean };
export type MyRank = { rank: number | null; total: number; games: number };
type Raw = { id: string; nickname: string; rank: number; games: number; win: number; draw: number; loss: number; points: number; total: number };
/** 승점 → 승률. 둘 다 같으면 같은 순위다. */
const ranked = (id: string | null, top: number) => prisma.$queryRaw<Raw[]>`
  SELECT * FROM (
    SELECT id, nickname, games, win, draw, loss, points, RANK() OVER (ORDER BY points DESC, win::float8 / games DESC)::int AS rank, COUNT(*) OVER ()::int AS total, created_at
    FROM accounts WHERE games >= ${RANK_MIN_GAMES}
  ) r WHERE rank <= ${top} OR id = ${id ?? ""} ORDER BY rank, created_at LIMIT ${top + 1}`;
export async function myRank(id: string): Promise<MyRank> {
  const [a, rows, total] = await Promise.all([prisma.account.findUnique({ where: { id }, select: { games: true } }), ranked(id, 0), prisma.account.count({ where: { games: { gte: RANK_MIN_GAMES } } })]);
  return { rank: rows[0]?.rank ?? null, total, games: a?.games ?? 0 };
}
/** 카테고리 리그별 감독 순위. 그 리그에서 치른 경기만 센다. */
const rankedIn = (league: LeagueKey, id: string | null) => prisma.$queryRaw<Raw[]>`
  WITH t AS (
    SELECT m.account_id AS id, COUNT(*)::int AS games, COUNT(*) FILTER (WHERE outcome = 'win')::int AS win, COUNT(*) FILTER (WHERE outcome = 'draw')::int AS draw, COUNT(*) FILTER (WHERE outcome = 'loss')::int AS loss
    FROM account_matches m WHERE league = ${league} GROUP BY m.account_id HAVING COUNT(*) >= ${RANK_MIN_GAMES}
  ), r AS (
    SELECT t.*, win * 3 + draw AS points, RANK() OVER (ORDER BY win * 3 + draw DESC, win::float8 / games DESC)::int AS rank, COUNT(*) OVER ()::int AS total FROM t
  )
  SELECT r.*, a.nickname FROM r JOIN accounts a ON a.id = r.id WHERE rank <= ${RANK_SHOWN} OR r.id = ${id ?? ""} ORDER BY rank, a.created_at LIMIT ${RANK_SHOWN + 1}`;
/** 전체 감독 순위. 닉네임과 전적만 내보낸다(이메일 · 계정 ID 없음). */
export async function ranking(id: string | null, league: unknown = null): Promise<{ rows: RankRow[]; mine: MyRank | null; total: number }> {
  const key = isLeague(league) ? league : null;
  const [rows, whole, games] = await Promise.all([key ? rankedIn(key, id) : ranked(id, RANK_SHOWN), id && !key ? myRank(id) : null, id && key ? prisma.accountMatch.count({ where: { accountId: id, league: key } }) : 0]);
  const mine = id && key ? { rank: rows.find((r) => r.id === id)?.rank ?? null, total: rows[0]?.total ?? 0, games } : whole;
  return { total: rows[0]?.total ?? 0, mine, rows: rows.map((r) => ({ rank: r.rank, nickname: r.nickname, games: r.games, win: r.win, draw: r.draw, loss: r.loss, points: r.points, rate: r.win / r.games, me: r.id === id })) };
}
