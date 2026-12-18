export const PRICING = {
  diagnosis: 0,
  production: 100_000,
  hosting2y: 200_000,
  total: 300_000,
} as const;

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export const LIMITS = {
  // GenRank 무료 키: 분당 10 / 하루 100 / 월 1,000
  // 키 등급이 다르면 환경변수로 조정한다.
  genrankDailyTotal: envInt("GENRANK_DAILY_LIMIT", 100),
  genrankDailyBatch: envInt("GENRANK_DAILY_BATCH", 15), // 카테고리 프리페치 배치
  genrankDailyUser: envInt("GENRANK_DAILY_USER", 80), // 업체 검색(2단계 상세) 및 미캐시 카테고리 수집
  // 초기 수집(시드)은 배치 몫을 넘겨 쓸 수 있되, 하루 한도에서 이만큼은 방문자 몫으로 남긴다.
  genrankSeedReserve: envInt("GENRANK_SEED_RESERVE", 30),
  genrankPerMinute: envInt("GENRANK_PER_MINUTE", 9), // 분당 10회 제한에 1회 여유
  genrankMonthlyTotal: envInt("GENRANK_MONTHLY_LIMIT", 1000),
  ipDiagnosisPerDay: 5,
  ipDetailPerDay: 3,
  ipGeneratePerDay: 5,
  entityCacheDays: 7,
  categoryCacheDays: 7,
  extractTimeoutMs: 10_000,
  extractMaxBytes: 1_500_000,
  claudeInputChars: 12_000,
  photoMaxBytes: 3_000_000,
  photoMaxCount: 5,
};

// 비용 효율적인 최신 Sonnet 계열이 기본값. CLAUDE_MODEL 환경변수로 교체 가능.
export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

export const SOURCE_LABEL = "GenRank.com";

export function won(n: number): string {
  return n.toLocaleString("ko-KR") + "원";
}

export const SITE = {
  name: process.env.SITE_NAME || "우리가게 AI 점검",
  operator: process.env.SITE_OPERATOR || "운영자",
  contact: process.env.SITE_CONTACT || "",
};
