// 한국어 조사: 앞 낱말의 마지막 글자 받침에 맞춰 고른다.
function lastHangul(word: string): number | null {
  const chars = Array.from(word.replace(/[\s’'"”)\]]+$/u, ""));
  const ch = chars[chars.length - 1];
  if (!ch) return null;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28; // 0 = 받침 없음, 8 = ㄹ
  if (/[0-9]/.test(ch)) return [1, 8, 8, 1, 0, 0, 1, 8, 1, 0][Number(ch)] ?? 0; // 영(ㅇ) 일(ㄹ) 이 삼(ㅁ) 사 오 육(ㄱ) 칠(ㄹ) 팔(ㄹ) 구
  // 로마자는 알파벳 이름으로 읽는다: 엘(L)·알(R)은 ㄹ, 엠(M)·엔(N)은 받침 있음, 나머지(에이·비·씨·와이…)는 받침 없음
  if (/[a-z]/i.test(ch)) return /[lr]/i.test(ch) ? 8 : /[mn]/i.test(ch) ? 4 : 0;
  return null;
}
const pick = (word: string, withB: string, without: string, both: string) => {
  const j = lastHangul(word);
  if (j == null) return both;
  return j === 0 ? without : withB;
};
/** 을/를 */
export const eul = (w: string) => w + pick(w, "을", "를", "을(를)");
/** 이/가 */
export const ga = (w: string) => w + pick(w, "이", "가", "이(가)");
/** 은/는 */
export const eun = (w: string) => w + pick(w, "은", "는", "은(는)");
/** 과/와 */
export const wa = (w: string) => w + pick(w, "과", "와", "과(와)");
/** 으로/로 (ㄹ 받침은 "로") */
export const ro = (w: string) => {
  const j = lastHangul(w);
  if (j == null) return w + "(으)로";
  return w + (j === 0 || j === 8 ? "로" : "으로");
};
/** 이에요/예요 */
export const ieyo = (w: string) => w + pick(w, "이에요", "예요", "이에요");
