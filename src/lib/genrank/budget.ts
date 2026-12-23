import "server-only";
import { prisma } from "@/lib/db";
import { LIMITS } from "@/config/site";

// batch: 새 주 측정이 나왔을 때의 주간 갱신(서버가 스스로 부른다)
// visit: 방문자가 아직 저장되지 않은 제품군·후보를 처음 열었을 때
export type Bucket = "batch" | "visit";
export const QUOTA_KEY = "genrank_quota";

// GenRank 일·월 한도는 KST 달력 기준으로 다시 찬다.
const KST = 9 * 60 * 60 * 1000;
export function startOfKstDay(d = new Date()): Date {
  const k = new Date(d.getTime() + KST);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - KST);
}
function startOfKstMonth(d = new Date()): Date {
  const k = new Date(d.getTime() + KST);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), 1) - KST);
}

type Quota = { minuteLimit: number | null; dayLimit: number | null; dayRemaining: number | null; monthLimit: number | null; monthRemaining: number | null; at: string };

export type BudgetStatus = {
  dayLimit: number;
  monthLimit: number;
  perMinute: number;
  usedToday: number;
  usedBatch: number;
  usedVisit: number;
  usedMonth: number;
  usedLastMinute: number;
  /** 오늘 받은 응답 헤더가 알려 준 하루 남은 양(같은 키를 다른 곳에서도 쓰면 우리 기록보다 적을 수 있다) */
  headerDayRemaining: number | null;
};

/** 한도: 환경변수 > 오늘 받은 응답 헤더 > 무료 키 한도 */
export function limitsFrom(q: Quota | null, now = new Date()) {
  const today = !!q?.at && new Date(q.at) >= startOfKstDay(now);
  const month = !!q?.at && new Date(q.at) >= startOfKstMonth(now);
  return {
    dayLimit: LIMITS.dailyOverride ?? (today ? q?.dayLimit : null) ?? LIMITS.freeDaily,
    monthLimit: LIMITS.monthlyOverride ?? (month ? q?.monthLimit : null) ?? LIMITS.freeMonthly,
    // 분당 한도에서 1건은 여유로 남긴다.
    perMinute: Math.max(1, (LIMITS.perMinuteOverride ?? (today ? q?.minuteLimit : null) ?? LIMITS.freePerMinute) - 1),
    headerDayRemaining: today ? (q?.dayRemaining ?? null) : null,
  };
}

// purpose 는 "<bucket>:<설명>" 으로 기록한다.
export async function getBudget(): Promise<BudgetStatus> {
  const day = startOfKstDay();
  const where = { provider: "genrank" } as const;
  const [row, usedToday, usedBatch, usedVisit, usedMonth, usedLastMinute] = await Promise.all([
    prisma.appState.findUnique({ where: { key: QUOTA_KEY } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: day } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: day }, purpose: { startsWith: "batch:" } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: day }, purpose: { startsWith: "visit:" } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: startOfKstMonth() } } }),
    prisma.apiCallLog.count({ where: { ...where, createdAt: { gte: new Date(Date.now() - 60_000) } } }),
  ]);
  const l = limitsFrom((row?.value ?? null) as Quota | null);
  return { ...l, usedToday, usedBatch, usedVisit, usedMonth, usedLastMinute };
}

/** bucket 으로 n건을 더 부를 수 있는지. 하루 한도의 몫(%)을 넘지 않고, 월 한도의 5%는 남긴다. */
export function canSpend(b: BudgetStatus, bucket: Bucket, n = 1): boolean {
  if (b.usedToday + n > b.dayLimit) return false;
  if (b.headerDayRemaining != null && b.headerDayRemaining - n < 2) return false;
  if (b.usedMonth + n > Math.floor(b.monthLimit * 0.95)) return false;
  if (b.usedLastMinute + n > b.perMinute) return false;
  const share = bucket === "batch" ? LIMITS.batchSharePct : LIMITS.visitSharePct;
  const used = bucket === "batch" ? b.usedBatch : b.usedVisit;
  return used + n <= Math.floor((b.dayLimit * share) / 100);
}

/** 배치용: 분당 한도에 n건의 자리가 날 때까지 기다린다. 끝내 자리가 나지 않으면 false. 분의 경계에서 걸리지 않게 여유를 둔다. */
export async function waitForMinuteWindow(n: number, maxWaitMs = 90_000): Promise<boolean> {
  const until = Date.now() + maxWaitMs;
  for (;;) {
    const b = await getBudget();
    if (b.usedLastMinute + n <= Math.max(1, Math.floor(b.perMinute * 0.85))) return true;
    if (Date.now() >= until) return false;
    await new Promise((r) => setTimeout(r, 4_000));
  }
}
