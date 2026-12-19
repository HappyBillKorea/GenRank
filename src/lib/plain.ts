/** 비율을 "10번 중 ○번" 같은 쉬운 말로 바꾼다. (GenRank 는 건수만 주므로 화면에서 계산한다) */
export function outOfTen(part: number, whole: number): string {
  if (whole <= 0 || part <= 0) return "10번 중 0번";
  const k = Math.round((part / whole) * 10);
  return k < 1 ? "10번 중 1번이 안 되게" : `10번 중 ${Math.min(k, 10)}번`;
}

/** "10번 중 ○번"의 ○ (0~10). 1번이 안 되는 경우는 0. */
export function tenth(part: number, whole: number): number {
  if (whole <= 0 || part <= 0) return 0;
  return Math.min(10, Math.round((part / whole) * 10));
}
