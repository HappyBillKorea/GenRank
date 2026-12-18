import "server-only";
import { prisma } from "@/lib/db";
import { LIMITS } from "@/config/site";

export type Bucket = "batch" | "user" | "admin";

// GenRank 일/월 할당량은 KST 달력 기준으로 초기화된다.
const KST = 9 * 60 * 60 * 1000;
export function startOfKstDay(d = new Date()): Date {
  const k = new Date(d.getTime() + KST);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - KST);
}
function startOfKstMonth(d = new Date()): Date {
  const k = new Date(d.getTime() + KST);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), 1) - KST);
}

export type BudgetStatus = {
  usedToday: number;
  usedBatch: number;
  usedUser: number;
  usedMonth: number;
  usedLastMinute: number;
  remainingToday: number;
  remainingBatch: number;
  remainingUser: number;
  remainingMonth: number;
};

// purpose 는 "<bucket>:<설명>" 형식으로 기록한다.
export async function getBudget(): Promise<BudgetStatus> {
  const day = startOfKstDay();
  const where = { provider: "genrank" } as const;
  const [usedToday, usedBatch, usedUser, usedMonth, usedLastMinute] = await Promise.all([
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: day } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: day }, purpose: { startsWith: "batch:" } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: day }, purpose: { startsWith: "user:" } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: startOfKstMonth() } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: new Date(Date.now() - 60_000) } } }),
  ]);
  return {
    usedToday,
    usedBatch,
    usedUser,
    usedMonth,
    usedLastMinute,
    remainingToday: Math.max(0, LIMITS.genrankDailyTotal - usedToday),
    remainingBatch: Math.max(0, LIMITS.genrankDailyBatch - usedBatch),
    remainingUser: Math.max(0, LIMITS.genrankDailyUser - usedUser),
    remainingMonth: Math.max(0, LIMITS.genrankMonthlyTotal - usedMonth),
  };
}

/** bucket 으로 n건을 더 호출할 수 있는지. 관리자 수동 호출은 전체 한도만 본다. */
export function canSpend(b: BudgetStatus, bucket: Bucket, n = 1): boolean {
  if (b.remainingToday < n || b.remainingMonth < n) return false;
  if (b.usedLastMinute + n > LIMITS.genrankPerMinute) return false;
  if (bucket === "batch") return b.remainingBatch >= n;
  if (bucket === "user") return b.remainingUser >= n;
  return true;
}
