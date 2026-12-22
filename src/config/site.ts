function envInt(name: string): number | null {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

/** 서비스 이름과 한 줄 정의 */
export const SERVICE_NAME = "구매 후회 방지 시뮬레이터";
export const TAGLINE = "사기 전에, 후회할 장면을 먼저 본다.";
export const HEADLINE = "사기 전에 3분, 후회할 장면을 먼저 보세요";

/** 결과 화면에 반드시 넣는 차별점 문장 */
export const DIFFERENCE = {
  first: "AI 추천 순위는 품질 순위가 아닙니다.",
  second: "이 서비스는 추천의 근거가 얼마나 단단한지를 검증합니다.",
};

export const SOURCE_LABEL = "GenRank.com";

/** 공개 주소. og:image 같은 절대 주소를 만들 때 쓴다. */
export function siteUrl(): string {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return `http://localhost:${process.env.PORT || 3000}`;
}

/**
 * GenRank 호출 한도.
 * 무료 키는 분당 10 · 하루 100 · 월 1,000 이다. 공모전 개발 트랙 키는 응답 헤더(X-Quota-*, X-RateLimit-Limit)가
 * 더 큰 한도를 알려 준다. 환경변수를 넣지 않으면 오늘 받은 헤더 값을, 헤더도 없으면 무료 키 한도를 쓴다.
 */
export const LIMITS = {
  dailyOverride: envInt("GENRANK_DAILY_LIMIT"),
  monthlyOverride: envInt("GENRANK_MONTHLY_LIMIT"),
  perMinuteOverride: envInt("GENRANK_PER_MINUTE"),
  freeDaily: 100,
  freeMonthly: 1000,
  freePerMinute: 10,
  // 하루 한도 중 주간 갱신(배치)과 방문자 조회가 각각 쓸 수 있는 몫(%). 나머지는 남겨 둔다.
  batchSharePct: 50,
  visitSharePct: 40,
  // 한 접속 주소가 하루에 새로 GenRank 를 부를 수 있는 횟수(아직 저장되지 않은 제품군·후보를 처음 열 때만 센다)
  visitorFetchPerDay: envInt("VISITOR_FETCH_PER_DAY") ?? 12,
};

/** 화면에 먼저 보여 줄 제품군 이름. GenRank 카테고리 목록에서 이름이 맞는 것만 쓴다(없으면 건너뛴다). */
export const FEATURED_NAMES = [
  "유모차",
  "무선 이어폰",
  "로봇청소기",
  "안마의자",
  "카시트",
  "공기청정기",
  "노트북",
  "전기면도기",
];
