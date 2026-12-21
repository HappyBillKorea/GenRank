// 단골집 지도(메인)의 판단과 문구. 화면·서버·테스트가 함께 쓴다(DB·API 접근 없음).
// 모든 문구는 저장된 GenRank 자료에서만 나온다. 자료가 없는 것은 만들어 내지 않는다.
//
// "AI는 이 가게를 ○○로 알고 있어요" 같은 문장은 쓰지 않는다. 단골집 조회가 받는 자료(가게 이름 검색 결과와
// 저장된 순위 목록)에는 가게를 설명하는 글이 없기 때문이다. 한줄평은 순위와 횟수를 보고 우리가 붙인 풀이이고,
// 화면에도 그렇게 적는다(AI가 한 말처럼 보이게 하지 않는다).
import { AD_WORDS, BLOCKED_WORDS, RANKED_MAX, TILE_STEPS } from "@/config/dangol";
import { outOfTen } from "@/lib/plain";

/** 이름 비교용: 띄어쓰기와 대소문자만 무시한다. 비슷한 이름이나 지점명이 붙은 이름은 같은 가게로 보지 않는다. */
export const compactName = (s: string) => s.replace(/\s+/g, "").toLowerCase();

// ── 가게 이름 확인 ──
/**
 * 단골집으로 받을 수 있는 가게 이름인지. 공개 화면에 그대로 보이므로 연락처·주소·링크처럼
 * 사람을 알아볼 수 있는 내용이나 욕설은 받지 않는다. 받을 수 있으면 다듬은 이름, 아니면 이유.
 */
export function cleanShopName(input: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = input.replace(/\s+/g, " ").trim();
  if (Array.from(name).length < 2) return { ok: false, error: "가게 이름을 2자 이상 입력해 주세요." };
  if (Array.from(name).length > 30) return { ok: false, error: "가게 이름은 30자까지 입력할 수 있어요." };
  const digits = name.replace(/\D/g, "");
  if (/https?:|www\.|\.(com|net|kr|co)\b|@/i.test(name) || digits.length >= 7)
    return { ok: false, error: "가게 이름만 입력해 주세요. 연락처·주소·링크는 넣을 수 없어요." };
  const key = compactName(name);
  if (BLOCKED_WORDS.some((w) => key.includes(w)) || AD_WORDS.some((w) => key.includes(w)))
    return { ok: false, error: "욕설이나 광고 문구가 들어간 이름은 단골집으로 올릴 수 없어요. 가게 이름만 입력해 주세요." };
  // 글자가 아닌 것(자음·모음만, 기호만)이나 같은 글자만 늘어놓은 장난 입력
  const letters = Array.from(key).filter((ch) => /[가-힣a-z0-9]/.test(ch));
  if (letters.length < 2 || new Set(letters).size < 2 || /[!?~♥★☆※]{2,}/.test(name))
    return { ok: false, error: "가게 이름을 다시 확인해 주세요." };
  return { ok: true, name };
}

// ── 검색 결과 가리기 ──
export type FoundEntity = {
  id: string;
  name: string;
  aliases: string[];
  /** GenRank가 이 가게를 넣어 둔 업종 */
  categories: { key: string; name: string }[];
  regionId: string | null;
  mentions4w: number | null;
  trials4w: number | null;
  /** GenRank가 이 가게를 집계한 질문 수 */
  questions: number | null;
  /** 검색이 이 결과를 찾은 방식: exact | name | alias | sound | semantic | … */
  matchKind: string | null;
};
export type Sorted = { kind: "known"; entity: FoundEntity } | { kind: "candidates"; entities: FoundEntity[] } | { kind: "none" };

const NAME_KINDS = new Set(["exact", "name", "alias", "sound"]);

/**
 * 가게 이름 검색 결과를 "이 가게다 / 헷갈린다 / 없다"로 가린다.
 * - 이름(또는 별칭)이 똑같은 결과가 하나면 그 가게로 본다. 여럿이면 선택한 업종 계열에 속한 것이 하나일 때만 그 가게로 본다.
 * - 이름이 비슷하기만 한 결과(이름 일부·별칭·발음이 같음)는 후보로 보여 주고 방문자가 고르게 한다.
 * - 뜻이 비슷할 뿐인 결과(semantic)는 다른 가게이므로 버린다.
 */
export function sortFound(name: string, entities: FoundEntity[], family: Set<string>): Sorted {
  const key = compactName(name);
  const same = entities.filter((e) => compactName(e.name) === key || e.aliases.some((a) => compactName(a) === key));
  const inFamily = (e: FoundEntity) => e.categories.some((c) => family.has(c.key));
  if (same.length === 1) return { kind: "known", entity: same[0] };
  if (same.length > 1) {
    const mine = same.filter(inFamily);
    return mine.length === 1 ? { kind: "known", entity: mine[0] } : { kind: "candidates", entities: same.slice(0, 5) };
  }
  const similar = entities.filter((e) => NAME_KINDS.has(e.matchKind ?? ""));
  if (similar.length > 0) return { kind: "candidates", entities: [...similar].sort((a, b) => Number(inFamily(b)) - Number(inFamily(a))).slice(0, 5) };
  return { kind: "none" };
}

/** 저장된 순위 목록에서 이름이 겹치는(한쪽이 다른 쪽을 포함하는) 가게. 똑같은 이름은 제외한다. */
export function similarInRanking<T extends { name: string }>(name: string, rows: T[]): T[] {
  const key = compactName(name);
  if (key.length < 2) return [];
  return rows.filter((r) => {
    const k = compactName(r.name);
    return k !== key && k.length >= 2 && (k.includes(key) || key.includes(k));
  });
}

// ── 화면에 보여 주는 단골집 ──
export type AiStatus = "known" | "unknown" | "unchecked";
export type DangolView = {
  id: string;
  name: string;
  categoryKey: string;
  categoryName: string;
  /** 동 코드(10자리) */
  regionCode: string;
  sggCode: string;
  /** "서울 강남구 역삼1동" */
  regionName: string;
  /** "역삼1동" */
  dongName: string;
  /** known: AI 답변 자료에 이름이 있음 / unknown: 가게 이름 검색에서도 없음 / unchecked: 순위 목록만 확인함 */
  status: AiStatus;
  /** 선택한 업종의 전국 순위 (순위 목록에서 확인된 경우만) */
  rank: number | null;
  /** 순위 목록에서 확인한 범위(상위 몇 곳) */
  coverage: number | null;
  /** 순위의 기준 주차 */
  weekStart: string | null;
  /** GenRank가 이 가게를 넣어 둔 업종 이름들 */
  aiCategories: string[];
  mentions4w: number | null;
  trials4w: number | null;
  questions: number | null;
  /** 단골 조회 횟수 */
  lookups: number;
  /** 그 동에 처음 찍힌 단골집인지 */
  firstInDong: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
};

/** AI 순위권(전국 10위 안)인지 */
export const isRanked = (v: { rank: number | null }) => v.rank != null && v.rank >= 1 && v.rank <= RANKED_MAX;

/** 지도·목록에 붙이는 짧은 상태 표시 */
export function statusLabel(v: { status: AiStatus }): string {
  return v.status === "known" ? "AI가 아는 집" : v.status === "unknown" ? "AI가 아직 모르는 집" : "아직 확인 전인 집";
}

/**
 * 칭호.
 * - AI 순위권(전국 10위 안): "AI도 인정한 단골집"
 * - AI가 이름은 알지만 순위권 밖: "아는 사람은 아는 집"
 * - AI가 모름: "나만 아는 단골집" / 아직 확인 전: "아직 확인 전인 단골집"
 */
export function dangolTitle(v: { status: AiStatus; rank: number | null }): string {
  if (v.status === "known") return isRanked(v) ? "AI도 인정한 단골집" : "아는 사람은 아는 집";
  return v.status === "unknown" ? "나만 아는 단골집" : "아직 확인 전인 단골집";
}

/**
 * 숨은 보석인지: AI 순위권(전국 10위 안) 밖이라는 것이 확인된 집.
 * - AI가 이름을 모르는 집, 이름은 알지만 순위권 밖인 집
 * - 아직 가게 이름까지 찾아보지 못한 집은, 순위 목록을 10위까지 확인한 경우에만 (그래야 순위권 밖이라고 말할 수 있다)
 * 단골이 여러 번 찍었는지는 목록을 만드는 쪽에서 본다(GEM_MIN_LOOKUPS).
 */
export function isGem(v: { status: AiStatus; rank: number | null; coverage: number | null }): boolean {
  if (isRanked(v)) return false;
  return v.status !== "unchecked" || (v.coverage ?? 0) >= RANKED_MAX;
}

/** 보석 배지: AI가 아직 모르는 집에 붙인다 (놀리지 않고 자랑하는 표시) */
export function gemBadge(v: { status: AiStatus }): string | null {
  return v.status === "unknown" ? "나만 아는 보석" : null;
}

/** 단골 랭킹에서 단골 순서 옆에 적는 AI 쪽 순위. 전국 순위가 확인된 경우에만 숫자를 적는다. */
export function aiRankLabel(v: { status: AiStatus; rank: number | null }): string {
  if (v.rank != null) return `AI 전국 ${v.rank}위`;
  return v.status === "known" ? "AI 순위 밖" : v.status === "unknown" ? "AI는 아직 몰라요" : "AI 확인 전";
}

/** "○○동 첫 단골 등록" 배지. 그 동에 처음 찍힌 단골집에만 붙는다. */
export function firstBadge(v: { firstInDong: boolean; dongName: string }): string | null {
  return v.firstInDong && v.dongName ? `${v.dongName} 첫 단골 등록` : null;
}

export type DangolStory = {
  /** 큰 문장 */
  headline: string;
  /** 자랑하는 한마디 (모르는 집) */
  brag: string | null;
  /** 순위 한 줄 (아는 집) */
  rankLine: string | null;
  /** 한줄평: 순위와 횟수를 보고 우리가 붙인 풀이. AI가 한 말이 아니다. */
  review: string | null;
  /** 근거가 되는 숫자들 (GenRank 자료 그대로) */
  facts: string[];
};

/**
 * 결과 화면의 문장들.
 * - 아는 집: 순위 + 한줄평(우리 풀이) + 근거 숫자
 * - 모르는 집: 자랑하는 말투로. 놀리지 않는다.
 * - 확인 전: 순위 목록으로 확인된 만큼만 말한다.
 */
export function dangolStory(v: Pick<DangolView, "status" | "rank" | "coverage" | "categoryName" | "mentions4w" | "trials4w" | "questions">): DangolStory {
  if (v.status === "known") {
    const facts: string[] = [];
    if (v.trials4w && v.mentions4w && v.mentions4w > 0) facts.push(`최근 4주 동안 AI에게 물었을 때 ${outOfTen(v.mentions4w, v.trials4w)} 이 가게 이름이 나왔어요.`);
    if (v.questions && v.questions > 0) facts.push(`이 가게가 집계된 질문은 ${v.questions}개예요.`);
    let review: string;
    if (v.rank === 1) review = `AI에게 ${v.categoryName} 추천을 물으면 가장 먼저 나오는 집`;
    else if (v.rank != null && v.rank <= 3) review = `AI가 ${v.categoryName} 추천에서 손꼽는 집`;
    else if (isRanked(v)) review = `AI가 ${v.categoryName} 추천에서 자주 꺼내는 집`;
    else if (v.rank != null) review = "AI 답변에 이름이 오르내리는 집";
    else if (v.mentions4w && v.mentions4w > 0) review = "순위에는 없어도 AI가 이름은 아는 집";
    else review = "AI가 이름은 알고 있는 집";
    const rankLine = v.rank != null ? `${v.categoryName} 전국 ${v.rank}위` : v.coverage ? `${v.categoryName} 상위 ${v.coverage}곳 안에는 아직 없어요` : null;
    return { headline: "AI가 아는 집이에요.", brag: null, rankLine, review, facts };
  }
  if (v.status === "unknown")
    return {
      headline: "AI는 아직 몰라요.",
      brag: "당신만 아는 집이에요.",
      rankLine: null,
      review: "AI보다 내가 먼저 알아본 집",
      facts: ["이번에 모은 AI 답변에는 이 가게 이름이 없었어요."],
    };
  return {
    headline: v.coverage ? `AI가 자주 추천하는 ${v.categoryName} 상위 ${v.coverage}곳에는 없어요.` : "AI가 이 가게를 아는지 아직 확인하지 못했어요.",
    brag: v.coverage ? "당신만 아는 집일지도 몰라요." : null,
    rankLine: null,
    review: null,
    facts: [v.coverage ? "오늘은 순위 자료로만 확인했어요. 내일 다시 조회하면 가게 이름까지 찾아봐 드려요." : "내일 다시 조회하면 확인해 드려요."],
  };
}

/** 한줄평 아래에 늘 붙이는 설명 */
export const REVIEW_NOTE = "한줄평은 GenRank 순위와 횟수를 보고 저희가 붙인 풀이예요. AI가 직접 한 말이 아니에요.";

/** 공유 카드·목록에 쓰는 한 줄 요약 */
export function dangolSummary(v: Pick<DangolView, "status" | "rank" | "categoryName">): string {
  if (v.status === "known") return v.rank != null ? `AI가 아는 집 · ${v.categoryName} 전국 ${v.rank}위` : "AI가 이름을 아는 집";
  return v.status === "unknown" ? "AI는 아직 모르는, 나만 아는 집" : "AI 순위에는 아직 없는 집";
}

/** "방금", "5분 전" 같은 말 */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 90) return "방금";
  if (s < 3600) return `${Math.round(s / 60)}분 전`;
  if (s < 86400) return `${Math.round(s / 3600)}시간 전`;
  return `${Math.round(s / 86400)}일 전`;
}

/** 피드 한 줄: "방금 서울 강남구 역삼1동에서 단골집이 등록됐어요". 두 번째 조회부터는 "또 찍혔어요". */
export function feedLine(v: Pick<DangolView, "regionName" | "lookups" | "lastSeenAt">, now = Date.now()): string {
  return `${timeAgo(v.lastSeenAt, now)} ${v.regionName}에서 단골집이 ${v.lookups > 1 ? "또 찍혔어요" : "등록됐어요"}`;
}

// ── 지도 타일 ──
/** 단골집 수 → 타일 색 단계 (0: 아직 없음, 1~4: 많을수록 진하다) */
export function tileLevel(count: number): number {
  let level = 0;
  for (const step of TILE_STEPS) if (count >= step) level++;
  return level;
}
/** 단골집이 하나도 찍히지 않은 동네를 부르는 말 */
export const EMPTY_DONG = "아직 아무도 안 찍은 동네";
/** 메인 첫 화면의 지도 위에 얹는 한 줄: 지금까지 찍힌 수. 아무도 안 찍었으면 비어 있다고 그대로 적는다. */
export function heroCaption(shops: number, dongs: number, totalDongs: number): string {
  const n = (v: number) => v.toLocaleString("ko-KR");
  return shops > 0 ? `지금까지 ${n(shops)}곳 · ${n(dongs)}개 동에 찍혔어요` : `전국 ${n(totalDongs)}개 동 · ${EMPTY_DONG}`;
}
/** 색 단계의 설명 (범례용) */
export function tileLegend(): string[] {
  return [
    EMPTY_DONG,
    ...TILE_STEPS.map((from, i) => {
      const next = TILE_STEPS[i + 1];
      if (next == null) return `${from}곳 이상`;
      return next - 1 === from ? `${from}곳` : `${from}~${next - 1}곳`;
    }),
  ];
}

// ── 화면 사이의 길 ──
/** 메인 화면의 단골집 입력칸 */
export const FIND_HREF = "/#find";
/** 지도에서 "이 동에 단골집 찍기": 메인 입력칸에 그 동을 미리 골라 둔다 */
export const findInDongHref = (dongCode: string) => `/?dong=${dongCode}#find`;
/** 동네 페이지(시·군·구 지도 + 단골 목록 + 숨은 보석). dongCode 를 주면 그 동을 골라 둔다 */
export const townHref = (sggCode: string, dongCode?: string | null) => `/dangol/map?r=${sggCode}${dongCode ? `&d=${dongCode}` : ""}`;
