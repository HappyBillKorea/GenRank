// 오늘의 경기 전국 순위에서 화면과 서버가 함께 쓰는 값
export const BOARD_SHOWN = 20;
/** 참여자가 이보다 적으면 결과 카드에 순위를 넣지 않는다 */
export const BRAG_RANK_FROM = 3;
/** 참여자(또는 견줄 경기)가 이보다 적으면 "상위 N%"를 말하지 않는다 */
export const BRAG_PERCENT_FROM = 20;
/** 순위 기록을 보관하는 날 수 */
export const ENTRY_DAYS = 30;
export const NO_NAME = "익명 감독";

export type BoardRow = { rank: number; name: string; us: number; them: number; rating: number; me: boolean };
export type Board = { day: string; total: number; rows: BoardRow[]; mine: BoardRow | null; /** 계정 닉네임으로 올라가 있는지 */ named: boolean; /** 내 경기의 도전 주소 */ link: string | null };
/** 정렬에 쓰는 한 수: 감독 평점 → 골득실 → 넣은 골 */
export const scoreOf = (e: { us: number; them: number; rating: number }) => Math.round(e.rating * 10) * 10_000 + Math.min(99, Math.max(0, e.us - e.them + 50)) * 100 + Math.min(99, e.us);
export const percentOf = (rank: number, total: number) => Math.max(1, Math.ceil((rank / total) * 100));

/** 결과 카드의 자랑 한 줄. 견줄 사람이 적거나 자랑할 만한 자리(상위 절반)가 아니면 그 숫자를 뺀다. */
export function bragOf(rating: number, today: { rank: number; total: number } | null, recent: { rank: number; total: number } | null = null): string {
  const out = [`감독 평점 ${rating.toFixed(1)}`];
  if (today && today.total >= BRAG_RANK_FROM) out.push(`오늘 전국 ${today.rank}위`);
  const at = today ?? recent;
  if (at && at.total >= BRAG_PERCENT_FROM && percentOf(at.rank, at.total) <= 50) out.push(`상위 ${percentOf(at.rank, at.total)}%`);
  return out.join(" · ");
}
