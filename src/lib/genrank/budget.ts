import "server-only";
import { prisma } from "@/lib/db";
import { LIMITS } from "@/config/site";

// batch: 주간 업종 순위 수집 / admin: 관리자 수동 / seed: 캐시가 비어 있을 때의 초기 수집
// fav: 단골집 조회의 가게 이름 검색
export type Bucket = "batch" | "admin" | "seed" | "fav";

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
  usedFav: number;
  usedMonth: number;
  usedLastMinute: number;
  remainingToday: number;
  remainingBatch: number;
  remainingFav: number;
  remainingMonth: number;
};

// purpose 는 "<bucket>:<설명>" 형식으로 기록한다.
export async function getBudget(): Promise<BudgetStatus> {
  const day = startOfKstDay();
  const where = { provider: "genrank" } as const;
  const [usedToday, usedBatch, usedFav, usedMonth, usedLastMinute] = await Promise.all([
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: day } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: day }, purpose: { startsWith: "batch:" } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: day }, purpose: { startsWith: "fav:" } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: startOfKstMonth() } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: new Date(Date.now() - 60_000) } } }),
  ]);
  return {
    usedToday,
    usedBatch,
    usedFav,
    usedMonth,
    usedLastMinute,
    remainingToday: Math.max(0, LIMITS.genrankDailyTotal - usedToday),
    remainingBatch: Math.max(0, LIMITS.genrankDailyBatch - usedBatch),
    remainingFav: Math.max(0, LIMITS.genrankDailyFav - usedFav),
    remainingMonth: Math.max(0, LIMITS.genrankMonthlyTotal - usedMonth),
  };
}

/**
 * bucket 으로 n건을 더 호출할 수 있는지. 관리자 수동 호출은 전체 한도만 본다.
 * 초기 수집(seed)은 배치 몫과 무관하게 쓰되, 하루 한도에서 단골집 조회 몫(genrankSeedReserve)을 남긴다.
 * 단골집 조회(fav)는 하루 몫(genrankDailyFav) 안에서만 쓰고, 하루·월 한도에서 주간 수집 몫을 남긴다.
 */
export function canSpend(b: BudgetStatus, bucket: Bucket, n = 1): boolean {
  if (b.remainingToday < n || b.remainingMonth < n) return false;
  if (b.usedLastMinute + n > LIMITS.genrankPerMinute) return false;
  if (bucket === "batch") return b.remainingBatch >= n;
  if (bucket === "seed") return b.remainingToday - n >= LIMITS.genrankSeedReserve;
  if (bucket === "fav")
    return b.remainingFav >= n && b.remainingToday - n >= LIMITS.genrankFavDayReserve && b.remainingMonth - n >= LIMITS.genrankFavMonthReserve;
  return true;
}

/**
 * 배치용: 분당 한도에 n건의 자리가 날 때까지 기다린다(한도를 넘겨 보내지 않기 위한 대기).
 * 끝내 자리가 나지 않으면 false.
 */
export async function waitForMinuteWindow(n: number, maxWaitMs = 90_000): Promise<boolean> {
  const until = Date.now() + maxWaitMs;
  for (;;) {
    const b = await getBudget();
    if (b.usedLastMinute + n <= LIMITS.genrankPerMinute) return true;
    if (Date.now() >= until) return false;
    await new Promise((r) => setTimeout(r, 5_000));
  }
}
