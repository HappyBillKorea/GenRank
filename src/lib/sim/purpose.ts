// 사용 목적 입력(누가 · 선물인지 · 어떤 상황).
// 이 값은 위험도 점수에 넣지 않는다. 후회 장면과 체크리스트의 문장, 그리고 질문 목록에서 "입력한 낱말이 들어 있는 질문"을
// 표시하는 데만 쓴다. 목적 일치도는 GenRank 질문 목록에서 고른 질문 하나로만 계산한다(risk.ts).
// 제품 링크로 들어오면 그 질문을 제품 이름·가격대로 자동으로 골라 두고(product/parse.ts), 사용자가 바꿀 수 있다.

export type WhoKey = "me" | "parents" | "kid" | "partner" | "friend";

export const WHO: { key: WhoKey; label: string; words: string[] }[] = [
  { key: "me", label: "내가 써요", words: [] },
  { key: "parents", label: "부모님", words: ["부모님", "어르신", "시니어", "효도", "어버이"] },
  { key: "kid", label: "아이", words: ["아이", "아기", "유아", "신생아", "어린이", "키즈", "육아"] },
  { key: "partner", label: "배우자·연인", words: ["여자친구", "남자친구", "연인", "아내", "남편", "배우자", "커플"] },
  { key: "friend", label: "친구·동료", words: ["친구", "동료", "지인"] },
];
const GIFT_WORDS = ["선물", "기념일", "생일"];

const PARTICLE = /(에서|으로|에게|한테|까지|부터|처럼|하고|은|는|이|가|을|를|에|의|로|와|과|도|만)$/u;
const STOP = new Set(["추천", "제품", "좋은", "사용", "쓰는", "쓸", "때", "있는", "하는", "위한", "그냥", "주로"]);

/** 직접 적은 상황에서 낱말을 뽑는다(두 글자 이상). */
export function noteTokens(note: string): string[] {
  const out: string[] = [];
  for (const raw of note.split(/[\s,.·/!?()~'"‘’“”]+/u)) {
    let w = raw.trim();
    if (Array.from(w).length >= 3) w = w.replace(PARTICLE, "");
    if (Array.from(w).length < 2 || STOP.has(w) || /^\d+$/.test(w)) continue;
    if (!out.includes(w)) out.push(w);
  }
  return out.slice(0, 6);
}

/** 질문 목록에서 표시만 하는 힌트 낱말 (점수 계산에는 쓰지 않는다) */
export function hintWords(c: { who: WhoKey | null; gift: boolean; note: string }): string[] {
  const w = WHO.find((x) => x.key === c.who)?.words ?? [];
  return [...w, ...(c.gift ? GIFT_WORDS : []), ...noteTokens(c.note)];
}
export function hasHint(text: string, words: string[]): boolean {
  const t = text.replace(/\s+/g, "");
  return words.some((w) => t.includes(w.replace(/\s+/g, "")));
}

export const whoLabel = (k: WhoKey | null) => (k && k !== "me" ? WHO.find((x) => x.key === k)?.label ?? null : null);
