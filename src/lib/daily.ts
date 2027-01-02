import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { Prisma, type DailyEntry } from "@prisma/client";
import { cookies } from "next/headers";
import { nicknameError, nicknameKey, tidyNickname } from "@/config/account";
import { BOARD_SHOWN, ENTRY_DAYS, NO_NAME, scoreOf, type Board, type BoardRow } from "@/game/board";
import { dailyOf } from "@/game/daily";
import { saveChallenge } from "@/lib/challenge";
import { managerRating } from "@/game/engine";
import { readActs, replay } from "@/game/replay";
import { kstDay } from "@/game/save";
import { readPins, readSnapshot } from "@/game/server";
import { prisma } from "@/lib/db";

// 오늘의 경기 전국 순위. 기기는 감독의 지시만 보내고, 점수는 여기서 경기를 다시 계산해 매긴다.
const COOKIE = "rankmon_device", DAY = 86_400_000;
/** 자정을 넘겨 끝난 경기를 전날 기록으로 받아 주는 시간 */
const GRACE = 15 * 60_000;
type Who = { device: string | null; account: string | null };

/** 이 기기의 표식. 쿠키에는 무작위 값만 있고, DB 에는 그 해시만 남는다. */
export async function deviceOf(create = false): Promise<string | null> {
  const jar = await cookies();
  let v = jar.get(COOKIE)?.value ?? null;
  if (!v && create) {
    v = randomBytes(24).toString("base64url");
    jar.set(COOKIE, v, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 400 * 86_400 });
  }
  return v && createHash("sha256").update(v).digest("hex");
}
const mineOf = (day: string, w: Who) => (w.device || w.account ? prisma.dailyEntry.findFirst({ where: { day, OR: [...(w.account ? [{ accountId: w.account }] : []), ...(w.device ? [{ device: w.device }] : [])] }, orderBy: { createdAt: "asc" } }) : null);

type Named = DailyEntry & { account: { nickname: string } | null };
/** 그날의 순위. 새 측정이 나와 낮에 대진이 바뀐 날은 같은 대진끼리만 견준다. */
export async function boardOf(who: Who, day = kstDay(Date.now())): Promise<Board> {
  const mine = await mineOf(day, who), week = mine?.week ?? (await prisma.dailyEntry.findFirst({ where: { day }, orderBy: { createdAt: "desc" }, select: { week: true } }))?.week;
  if (!week) return { day, total: 0, rows: [], mine: null, named: false, link: null };
  const where = { day, week }, include = { account: { select: { nickname: true } } };
  const [total, top, my, above] = await Promise.all([
    prisma.dailyEntry.count({ where }),
    prisma.dailyEntry.findMany({ where, include, orderBy: [{ score: "desc" }, { createdAt: "asc" }], take: BOARD_SHOWN }),
    mine && prisma.dailyEntry.findUnique({ where: { id: mine.id }, include }),
    mine ? prisma.dailyEntry.count({ where: { ...where, score: { gt: mine.score } } }) : 0,
  ]);
  const row = (e: Named, rank: number): BoardRow => ({ rank, name: e.account?.nickname ?? e.nickname ?? NO_NAME, us: e.us, them: e.them, rating: e.rating, me: e.id === mine?.id });
  return { day, total, rows: top.map((e) => row(e, top.findIndex((x) => x.score === e.score) + 1)), mine: my && row(my, above + 1), named: !!my?.accountId, link: my?.link ?? null };
}

export type Refused = "shape" | "day" | "week" | "waiting" | "rules";
/** 끝난 경기를 순위에 올린다. 이미 올린 기록이 있으면 처음 것을 그대로 둔다. */
export async function enter(who: Who & { device: string }, body: Record<string, unknown>, now = Date.now()): Promise<{ refused: Refused } | { board: Board; again: boolean }> {
  const acts = readActs(body.acts), day = body.day;
  if (!acts || typeof day !== "string") return { refused: "shape" };
  if (day !== kstDay(now) && day !== kstDay(now - GRACE)) return { refused: "day" };
  if (await mineOf(day, who)) return { board: await boardOf(who, day), again: true };
  const snap = await readSnapshot();
  if (!snap) return { refused: "waiting" };
  if (body.week !== snap.week) return { refused: "week" };
  const daily = dailyOf(snap, Date.parse(`${day}T00:00:00+09:00`), await readPins(snap, now)), end = replay(daily.match, acts);
  if (!end) return { refused: "rules" };
  const e = { us: end.score.home, them: end.score.away, rating: managerRating(end) };
  let again = false;
  try {
    const link = await saveChallenge({ kind: "daily", week: snap.week, day, homeId: daily.mine.id, awayId: daily.rival.id, start: daily.match, end }).catch(() => null);
    await prisma.dailyEntry.create({ data: { link, day, week: snap.week, device: who.device, accountId: who.account, ...e, score: scoreOf(e) } });
  } catch (x) {
    // 같은 기기가 거의 동시에 두 번 보냈으면 먼저 들어온 것만 남는다.
    if (!(x instanceof Prisma.PrismaClientKnownRequestError && x.code === "P2002")) throw x;
    again = true;
  }
  return { board: await boardOf(who, day), again };
}
/** 순위에 보일 이름을 정한다. 계정으로 올린 기록은 계정 닉네임을 쓴다. */
export async function rename(who: Who, body: Record<string, unknown>): Promise<{ error: string } | { board: Board }> {
  const nick = tidyNickname(typeof body.nickname === "string" ? body.nickname : ""), bad = nicknameError(nick);
  if (bad) return { error: bad };
  if (await prisma.account.findUnique({ where: { nicknameKey: nicknameKey(nick) }, select: { id: true } })) return { error: "계정을 만든 다른 감독이 쓰는 닉네임이에요." };
  const day = typeof body.day === "string" ? body.day : kstDay(Date.now()), mine = await mineOf(day, who);
  if (!mine) return { error: "오늘 순위에 올린 기록이 없어요." };
  if (!mine.accountId) await prisma.dailyEntry.update({ where: { id: mine.id }, data: { nickname: nick } });
  return { board: await boardOf(who, day) };
}

/** 최근 4주 동안 서버에 남은 경기 가운데 이 평점이 몇 번째인지: 계정에 저장된 경기와 오늘의 경기 */
export async function placeOf(rating: number): Promise<{ rank: number; total: number }> {
  const from = new Date(Date.now() - 28 * DAY);
  const [r] = await prisma.$queryRaw<{ total: number; above: number }[]>`
    SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE rating > ${rating + 0.001})::int AS above FROM (
      SELECT (data->>'rating')::float8 AS rating FROM account_matches WHERE at >= ${from} AND jsonb_typeof(data->'rating') = 'number'
      UNION ALL SELECT rating FROM daily_entries WHERE created_at >= ${from}
    ) r`;
  return { rank: r.above + 1, total: r.total };
}
export const purgeEntries = async (now = Date.now()) => (await prisma.dailyEntry.deleteMany({ where: { createdAt: { lt: new Date(now - ENTRY_DAYS * DAY) } } })).count;
