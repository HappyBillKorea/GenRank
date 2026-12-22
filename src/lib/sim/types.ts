// 시뮬레이터가 쓰는 자료 모양. 서버(GenRank 응답 정리)와 브라우저(조건을 바꿔 다시 계산)가 같이 쓴다.
// 값은 모두 GenRank API 응답 필드에서 옮겨 온 것이다(필드 이름은 주석에). 응답에 없는 값은 null 로 둔다.

/** AI 서비스 하나. GET /categories/{key}/matrix 의 surfaces[] 중 role=scored (model_id, name) */
export type Surface = { id: string; name: string };

/** AI 서비스별 기록. matrix rows[].cells[] (model_id, mentions, trials) */
export type AiCount = { id: string; mentions: number; trials: number };

/** 후보 하나의 질문별 기록. GET /entities/{id} 의 questions[] (이 제품군 질문만) */
export type EntityQuestion = {
  slug: string;
  text: string;
  /** inclusion_rate_4w */
  inclusionRate: number | null;
  /** mean_rank */
  meanRank: number | null;
  /** models[] (model_id, trials, mentions, mean_rank) */
  models: (AiCount & { meanRank: number | null })[];
  fromWeek: string | null;
  toWeek: string | null;
};

export type Candidate = {
  /** 화면 안에서 후보를 가리키는 값: GenRank 브랜드 id, 찾지 못한 후보는 "name:<입력한 이름>" */
  key: string;
  id: string | null;
  slug: string | null;
  name: string;
  /** ranking: 이번 주 순위 상위에서 고른 후보 · user: 사용자가 넣은 후보 */
  origin: "ranking" | "user";
  /** 사용자가 입력한 이름 */
  query: string | null;
  measured: boolean;
  /** rankings[].rank (상위 50곳 안일 때만) */
  rank: number | null;
  /** rankings[].previous_rank */
  previousRank: number | null;
  inRanking: boolean;
  /** AI별 최근 4주 기록. matrix rows[].cells (매트릭스 상위 50곳 밖이면 /entities/{id} 질문별 models 합계) */
  ai: AiCount[] | null;
  /** matrix rows[].total (trials, mentions) */
  total: { mentions: number; trials: number } | null;
  aiSource: "matrix" | "entity" | null;
  /** GET /entities/{id} 로 확인한 질문별 기록. 후보를 특정했을 때(사용자가 넣거나 고른 후보)만 부른다 */
  detail: EntityQuestion[] | null;
};

/** GET /categories/{key}/questions 의 questions[] (slug, text) */
export type CategoryQuestion = { slug: string; text: string };

/** GET /questions/{slug}/results 의 cells_4w.cells[] (entity_id, model_id, trials, mentions, mean_rank) */
export type QuestionCell = { entityId: string; modelId: string; trials: number; mentions: number; meanRank: number | null };
export type QuestionResult = {
  slug: string;
  text: string;
  weekStart: string | null;
  window: { from: string | null; to: string | null };
  cells: QuestionCell[];
};

export type Bundle = {
  category: { key: string; name: string; slug: string };
  /** rankings 의 week_start (그 주가 시작하는 일요일, YYYY-MM-DD) */
  weekStart: string | null;
  previousWeek: string | null;
  /** rankings 의 total: 이 제품군에서 순위가 매겨진 브랜드 수 */
  total: number | null;
  /** matrix 의 window (4주) */
  window: { from: string | null; to: string | null };
  surfaces: Surface[];
  questions: CategoryQuestion[];
  candidates: Candidate[];
  /** 받아 둔 질문 결과(질문 slug → 결과). 고른 질문의 결과가 없으면 브라우저가 서버에 요청한다 */
  results: Record<string, QuestionResult>;
  fetchedAt: string;
  /** 새 주 측정이 나왔지만 아직 다시 읽지 못한 저장본이면 true */
  stale: boolean;
  /** 일부를 받지 못했을 때 화면에 알릴 문장 */
  problems: string[];
};

export type Grade = "low" | "mid" | "high" | "none";
export type FactorKey = "coverage" | "purpose" | "trend" | "split";

export type Factor = {
  key: FactorKey;
  label: string;
  weight: number;
  /** 0(위험 없음) ~ 1(위험 큼) */
  risk: number;
  sentence: string;
};

export type RiskResult = {
  score: number | null;
  grade: Grade;
  factors: Factor[];
  /** 계산에 넣지 못한 요소와 그 이유 */
  skipped: { key: FactorKey; label: string; reason: string }[];
  summary: string;
};
