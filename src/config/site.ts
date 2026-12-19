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
  // 단골집 조회(메인 화면)의 가게 이름 검색. 화면을 보는 것은 0건이고, 순위 목록에 없는 이름을 조회할 때만 1건을 쓴다.
  // 무료 키의 월 한도(1,000건)를 사장님용 확인·주간 수집과 나눠 써야 하므로 하루 몫을 따로 두고,
  // 하루·월 한도에서 아래만큼은 사장님용 확인과 주간 수집 몫으로 남긴다. 몫을 다 쓰면 순위 목록으로 확인된 만큼만 보여 준다.
  genrankDailyFav: envInt("GENRANK_DAILY_FAV", 10),
  genrankFavDayReserve: envInt("GENRANK_FAV_DAY_RESERVE", 30),
  genrankFavMonthReserve: envInt("GENRANK_FAV_MONTH_RESERVE", 200),
  genrankPerMinute: envInt("GENRANK_PER_MINUTE", 9), // 분당 10회 제한에 1회 여유
  genrankMonthlyTotal: envInt("GENRANK_MONTHLY_LIMIT", 1000),
  ipDiagnosisPerDay: 5,
  ipDetailPerDay: 3,
  ipGeneratePerDay: 5,
  // 단골집 조회의 접속 주소별 제한 (서버 메모리에서만 센다. 기록으로 남기지 않는다).
  // 휴대폰은 여러 사람이 같은 접속 주소를 쓰는 일이 많아 넉넉히 둔다. 기기별 제한은 src/config/dangol.ts
  ipDangolPerDay: envInt("DANGOL_IP_PER_DAY", 60),
  ipDangolNewPer10Min: envInt("DANGOL_IP_NEW_PER_10MIN", 8), // 기기 표시가 없는 요청(첫 방문·자동 프로그램)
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

/** 메인(일반 방문자용) 화면의 이름 */
export const MAIN_NAME = "단골집 지도";

/** 사장님용 가게 확인·시안 제작 서비스의 이름과 운영 정보 */
export const SITE = {
  name: process.env.SITE_NAME || "우리가게 AI 점검",
  operator: process.env.SITE_OPERATOR || "운영자",
  contact: process.env.SITE_CONTACT || "",
};
