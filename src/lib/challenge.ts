import "server-only";
import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { CHALLENGE_DAYS, EXAMPLE_ID, startFrom, type Challenge } from "@/game/challenge";
import { managerRating, type Match } from "@/game/engine";
import { readActs, replay } from "@/game/replay";
import { readSnapshot } from "@/game/server";
import { teamsOf, type Snapshot } from "@/game/stats";
import { prisma } from "@/lib/db";

// 경기 결과의 고유 주소. 이름이나 기기 정보는 받지도 저장하지도 않는다.
const LETTERS = "23456789abcdefghjkmnpqrstuvwxyz";
const newId = () => Array.from(randomBytes(9), (b) => LETTERS[b % LETTERS.length]).join("");

type New = { kind: string; week: string; day?: string | null; homeId: string; awayId: string; start: Match; end: Match };
export async function saveChallenge(c: New, id = newId()): Promise<string> {
  const data = { kind: c.kind, week: c.week, day: c.day ?? null, homeId: c.homeId, awayId: c.awayId, start: c.start as unknown as Prisma.InputJsonValue, us: c.end.score.home, them: c.end.score.away, rating: managerRating(c.end) };
  await prisma.challenge.upsert({ where: { id }, create: { id, ...data }, update: data });
  return id;
}
export async function readChallenge(id: string): Promise<Challenge | null> {
  if (!/^[a-z0-9]{6,12}$/.test(id)) return null;
  const c = await prisma.challenge.findUnique({ where: { id } });
  return c && { id: c.id, kind: c.kind, week: c.week, day: c.day, homeId: c.homeId, awayId: c.awayId, start: c.start as unknown as Match, us: c.us, them: c.them, rating: c.rating };
}
/** 끝난 경기의 주소를 만든다. 서버가 지시 기록으로 다시 계산한 점수가 화면의 점수와 같을 때만 만든다. */
export async function addChallenge(body: Record<string, unknown>): Promise<{ id: string } | { refused: string }> {
  const acts = readActs(body.acts), snap = await readSnapshot();
  if (!acts || (body.kind !== "friendly" && body.kind !== "league")) return { refused: "shape" };
  if (!snap || body.week !== snap.week) return { refused: "week" };
  const teams = teamsOf(snap), cards = new Map([...teams.values()].flatMap((t) => t.cards.map((c) => [c.id, c] as const))), names = new Map([...teams.values()].map((t) => [t.id, t.name]));
  const start = startFrom(body.spec, cards, names), end = start && replay(start, acts);
  if (!start || !end || end.score.home !== body.us || end.score.away !== body.them) return { refused: "rules" };
  const spec = body.spec as { home: { id: string }; away: { id: string } };
  return { id: await saveChallenge({ kind: body.kind, week: snap.week, homeId: spec.home.id, awayId: spec.away.id, start, end }) };
}
let exampleWeek = "";
/** 첫 화면의 예시 경기를 늘 열리는 주소에 넣어 둔다. 새 주가 되면 그 주의 경기로 바뀐다. */
export async function keepExample(s: Snapshot, homeId: string, awayId: string, start: Match, end: Match): Promise<boolean> {
  const key = `${s.week}:${s.fetchedAt}`;
  if (exampleWeek === key) return true;
  await saveChallenge({ kind: "friendly", week: s.week, homeId, awayId, start, end }, EXAMPLE_ID);
  exampleWeek = key;
  return true;
}
export const purgeChallenges = async (now = Date.now()) => (await prisma.challenge.deleteMany({ where: { id: { not: EXAMPLE_ID }, createdAt: { lt: new Date(now - CHALLENGE_DAYS * 86_400_000) } } })).count;
