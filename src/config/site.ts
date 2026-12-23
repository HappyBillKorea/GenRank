function envInt(name: string): number | null {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

/** 공개 주소. og:image 같은 절대 주소를 만들 때 쓴다. */
export function siteUrl(): string {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return `http://localhost:${process.env.PORT || 3000}`;
}

/**
 * GenRank 호출 한도. 환경변수를 넣지 않으면 오늘 받은 응답 헤더(X-Quota-*, X-RateLimit-Limit)를, 헤더도 없으면 무료 키 한도를 쓴다.
 * 공모전 등록 키: 분당 30 · 하루 1,000 · 월 10,000 (일요일은 분당 10 · 하루 100)
 */
export const LIMITS = {
  dailyOverride: envInt("GENRANK_DAILY_LIMIT"),
  monthlyOverride: envInt("GENRANK_MONTHLY_LIMIT"),
  perMinuteOverride: envInt("GENRANK_PER_MINUTE"),
  freeDaily: 100,
  freeMonthly: 1000,
  freePerMinute: 10,
  // 하루 한도 중 주간 갱신이 쓸 수 있는 몫(%). 게임 화면은 GenRank 를 부르지 않는다.
  batchSharePct: 80,
  visitSharePct: 0,
};
