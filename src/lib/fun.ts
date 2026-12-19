// 재미 요소(가게 칭호 · AI 답변 예시 · 순위 변동)의 계산. 화면과 서버가 함께 쓴다.
// 모든 값은 저장된 순위 자료에서만 나온다. 자료가 없는 것은 만들어 내지 않는다.

export const compactName = (s: string) => s.replace(/\s+/g, "").toLowerCase();

// ── 가게 칭호 ──
export type TitleTier = "regular" | "known" | "undiscovered";
export const TITLE_LABEL: Record<TitleTier, string> = {
  regular: "AI 단골 가게",
  known: "AI가 알아보는 가게",
  undiscovered: "아직 발견 전인 가게",
};

/** 1~3위 / 4~10위 / 그 밖(순위권 밖·미발견) */
export function titleTier(rank: number | null | undefined): TitleTier {
  if (rank != null && rank >= 1 && rank <= 3) return "regular";
  if (rank != null && rank >= 4 && rank <= 10) return "known";
  return "undiscovered";
}

/**
 * 저장된 순위 목록에서 같은 이름의 가게 순위를 찾는다.
 * 띄어쓰기와 대소문자만 무시한다. 비슷한 이름이나 지점명이 붙은 이름은 같은 가게로 보지 않는다.
 */
export function findListedRank(name: string, rows: { name: string; rank: number }[]): number | null {
  const key = compactName(name);
  if (!key) return null;
  return rows.find((r) => compactName(r.name) === key)?.rank ?? null;
}

/** 사장님 가게에 대해 지금까지 확인된 것 */
export type Standing = {
  /** 확인된 전국 순위 */
  rank: number | null;
  /** true: 순위 목록이나 업체 조회에서 이름을 찾음 / false: 업체 조회에서도 찾지 못함 / null: 아직 자세히 확인하기 전 */
  found: boolean | null;
  /** 순위 목록에서 확인한 범위(상위 몇 곳) */
  coverage: number | null;
};

/** 칭호 아래에 붙이는 한 줄. 놀리지 않고 응원한다. 순위가 오른다고 약속하지 않는다. */
export function titleMessage(s: Standing, categoryName: string): string {
  const tier = titleTier(s.rank);
  if (tier === "regular") return `${categoryName} 전국 ${s.rank}위. AI가 먼저 이름을 말하는 가게예요.`;
  if (tier === "known") return `${categoryName} 전국 ${s.rank}위. AI가 이름을 알고 있는 가게예요.`;
  if (s.rank != null) return `지금은 ${categoryName} 전국 ${s.rank}위예요. 10위 안까지 응원할게요.`;
  if (s.found === true) return `${categoryName} 순위에는 아직 없어요. 순위에 오를 때까지 응원할게요.`;
  if (s.found === false) return "이번 집계에서는 AI 답변에 이름이 없었어요. 이제 알려 나가면 돼요.";
  return s.coverage
    ? `AI가 자주 추천하는 ${categoryName} 상위 ${s.coverage}곳에 아직 이름이 없어요. 이제 알려 나가면 돼요.`
    : "AI가 자주 추천하는 가게들 사이에 아직 이름이 없어요. 이제 알려 나가면 돼요.";
}

// ── 조사 ──
/** 마지막 글자에 받침이 있는지. 한글로 끝나지 않으면 null */
export function hasBatchim(word: string): boolean | null {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0);
  if (!ch || code < 0xac00 || code > 0xd7a3) return null;
  return (code - 0xac00) % 28 !== 0;
}
/** 예: josa("미용실", "은", "는") → "미용실은". 한글로 끝나지 않으면 "은(는)" 처럼 둘 다 적는다. */
export function josa(word: string, withBatchim: string, without: string): string {
  const b = hasBatchim(word);
  return word + (b === null ? `${withBatchim}(${without})` : b ? withBatchim : without);
}

// ── AI 답변 예시 ──
export type AnswerDemo = { question: string; answer: string; /** 예시 답변 안에 사장님 가게 이름이 들어 있는지 */ mentioned: boolean };

/**
 * "AI에게 직접 물어보기" 연출용 질문과 답변 문장.
 * 실제 AI 를 부르지 않고, 저장된 전국 순위의 상위 가게 이름으로만 문장을 만든다.
 * 사장님 가게는 순위에 있을 때만 들어간다(없으면 없는 그대로).
 * 순위는 전국 기준이므로, 질문에 지역이 들어가도 답변은 "전국 기준"임을 문장 안에서 밝힌다.
 */
export function composeAnswer(input: { categoryName: string; region?: string | null; top: { rank: number; name: string }[]; shopName: string }): AnswerDemo | null {
  const top = [...input.top].sort((a, b) => a.rank - b.rank).slice(0, 5);
  if (top.length === 0) return null;
  const question = `${input.region ? `${input.region.trim()} ` : ""}${input.categoryName} 추천해줘`;
  const first = top.slice(0, 3).map((t) => t.name);
  const rest = top.slice(3).map((t) => t.name);
  const subject = `전국 기준으로 AI 답변에 가장 자주 나오는 ${josa(input.categoryName, "은", "는")}`;
  let answer = first.length === 1 ? `${subject} ${first[0]} 한 곳이에요.` : `${subject} ${first.join(", ")} 순이에요.`;
  if (rest.length > 0) answer += ` ${rest.join(", ")}도 함께 이름이 나와요.`;
  const key = compactName(input.shopName);
  return { question, answer, mentioned: !!key && top.some((t) => compactName(t.name) === key) };
}

// ── 순위 변동 ──
export type RankRecord = { weekStart: string; rank: number | null; /** 확인한 범위(상위 몇 곳). null 이면 전체를 확인한 것 */ coverage: number | null };
export type RankChange = { kind: "up" | "down" | "same" | "new" | "out"; text: string };

const DAY = 24 * 60 * 60 * 1000;
const weekGap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / (7 * DAY));

/**
 * 지난 기록과 이번 기록을 비교한 한 줄. 비교할 수 없으면 null(화면에서 숨긴다).
 * - 두 번 다 순위가 있으면 몇 계단 오르내렸는지
 * - 한쪽에만 순위가 있으면, 순위가 없던 쪽이 그 순위까지 확인한 기록일 때만 "새로 들어왔다/빠졌다"고 말한다
 */
export function rankChange(prev: RankRecord, cur: RankRecord): RankChange | null {
  if (!(prev.weekStart < cur.weekStart)) return null;
  const when = weekGap(prev.weekStart, cur.weekStart) === 1 ? "지난주" : "지난번 확인 때";
  if (prev.rank != null && cur.rank != null) {
    const diff = prev.rank - cur.rank;
    if (diff > 0) return { kind: "up", text: `${when}보다 ${diff}계단 올랐어요` };
    if (diff < 0) return { kind: "down", text: `${when}보다 ${-diff}계단 내려갔어요` };
    return { kind: "same", text: `${when}와 같은 순위예요` };
  }
  if (prev.rank == null && cur.rank != null) {
    if (prev.coverage != null && prev.coverage < cur.rank) return null;
    return { kind: "new", text: `${when}에는 순위에 없었는데, 이번에 ${cur.rank}위로 들어왔어요` };
  }
  if (prev.rank != null && cur.rank == null) {
    if (cur.coverage != null && cur.coverage < prev.rank) return null;
    return { kind: "out", text: `${when}에는 ${prev.rank}위였는데, 이번에는 ${cur.coverage ? `상위 ${cur.coverage}곳` : "순위"}에 이름이 보이지 않아요` };
  }
  return null;
}

// ── 대결 카드 ──
/** yes: 확인됨(있음) / no: 확인했지만 없음 / unknown: 확인 안 됨 */
export type DuelMark = "yes" | "no" | "unknown";
export type DuelCell = { mark: DuelMark; text: string };
export const DUEL_UNKNOWN: DuelCell = { mark: "unknown", text: "확인 안 됨" };

export type ShopFacts = {
  /** 공개 정보에 적힌 홈페이지 주소. 정보가 없다고 홈페이지가 없는 것은 아니므로 null 은 "확인 안 됨" */
  website: string | null;
  /** AI 가 이 가게를 답할 때 참고한 사이트 수. 확인하지 못했으면 null */
  sourceCount: number | null;
  mentions4w: number | null;
  trials4w: number | null;
};

const outOfTenShort = (part: number, whole: number) => {
  const k = Math.round((part / whole) * 10);
  return k < 1 ? "10번 중 1번이 안 되게" : `10번 중 ${Math.min(k, 10)}번`;
};

/** 대결 카드 한쪽(가게 하나)의 세 칸. facts 가 null 이면 전부 "확인 안 됨". absent 는 업체 조회에서 이름을 찾지 못한 경우. */
export function duelCells(facts: ShopFacts | null, opts: { absent?: boolean } = {}): { homepage: DuelCell; info: DuelCell; answers: DuelCell } {
  if (opts.absent) return { homepage: DUEL_UNKNOWN, info: DUEL_UNKNOWN, answers: { mark: "no", text: "이름을 찾지 못했어요" } };
  if (!facts) return { homepage: DUEL_UNKNOWN, info: DUEL_UNKNOWN, answers: DUEL_UNKNOWN };
  const homepage: DuelCell = facts.website ? { mark: "yes", text: "있음" } : DUEL_UNKNOWN;
  const info: DuelCell =
    facts.sourceCount == null ? DUEL_UNKNOWN
    : facts.sourceCount > 0 ? { mark: "yes", text: `AI가 참고한 사이트 ${facts.sourceCount}곳` }
    : { mark: "no", text: "참고한 사이트를 찾지 못했어요" };
  const answers: DuelCell =
    facts.mentions4w == null || facts.trials4w == null || facts.trials4w <= 0 ? DUEL_UNKNOWN
    : facts.mentions4w > 0 ? { mark: "yes", text: outOfTenShort(facts.mentions4w, facts.trials4w) }
    : { mark: "no", text: "10번 중 0번" };
  return { homepage, info, answers };
}

// ── 미션 ──
export const MISSIONS = [
  { id: "homepage", title: "홈페이지 만들기", hint: "가게 정보를 한곳에 모아 두는 첫걸음이에요." },
  { id: "info", title: "가게 정보 채우기", hint: "영업시간, 위치, 메뉴와 가격을 빠짐없이 적어 두세요." },
  { id: "reviews", title: "후기 모으기", hint: "단골 손님께 후기를 부탁해 보세요." },
] as const;
export type MissionId = (typeof MISSIONS)[number]["id"];
/** 미션 체크 상태를 기기에 저장할 때 쓰는 이름. 같은 가게·업종이면 다시 확인해도 이어진다. */
export const missionStorageKey = (shopName: string, categoryKey: string) => `missions:${categoryKey}:${compactName(shopName)}`;
