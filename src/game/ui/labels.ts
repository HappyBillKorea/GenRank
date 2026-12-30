// 경기 화면의 이름표 자리. 서로 겹치지 않고 경기장 밖으로 나가지 않게 놓는다. 화면과 떨어진 순수 코드다.

/** 이름표 하나. x · y 는 발밑, head 는 머리 꼭대기(화면 px). full 은 등번호와 이름, short 은 등번호만의 폭 */
export type Tag = { id: string; x: number; y: number; head: number; full: number; short: number; first: boolean };
export type Spot = { x: number; y: number; w: number; short: boolean; slot: number };
/** 이름표가 피해야 할 자리(배너, 다시보기의 검은 띠) */
export type Box = { x: number; y: number; w: number; h: number };
export const LABEL_H = 25;
const EDGE = 9, GAP = 4;

type Slot = { short: boolean; up: boolean; row: number; shift: number };
/** 앞에 있을수록 먼저 시도한다: 발밑 → 머리 위 → 한 줄 더 → 옆으로 비켜서. 그래도 자리가 없으면 등번호만 남긴다. */
const SLOTS: Slot[] = [false, true].flatMap((short) => [
  ...[0, 1].flatMap((row) => [false, true].map((up) => ({ short, up, row, shift: 0 }))),
  ...[-0.55, 0.55, -1, 1].flatMap((shift) => [false, true].map((up) => ({ short, up, row: 0, shift }))),
  ...(short ? [1, 2, 3, 4].flatMap((row) => [-1, 0, 1].flatMap((shift) => [false, true].map((up) => ({ short, up, row, shift })))) : []),
]);

const hit = (a: Spot, b: Spot) => a.x < b.x + b.w + GAP && b.x < a.x + a.w + GAP && a.y < b.y + LABEL_H + GAP && b.y < a.y + LABEL_H + GAP;
const under = (s: Spot, b: Box) => s.x < b.x + b.w + GAP && b.x < s.x + s.w + GAP && s.y < b.y + b.h + GAP && b.y < s.y + LABEL_H + GAP;
const at = (t: Tag, slot: number, w: number, h: number): Spot => {
  const s = SLOTS[slot], wide = Math.min(s.short ? t.short : t.full, w - EDGE * 2);
  const x = t.x - wide / 2 + s.shift * (wide / 2 + 12), y = s.up ? t.head - LABEL_H - 1 - s.row * (LABEL_H + GAP) : t.y + s.row * (LABEL_H + GAP);
  return { x: Math.min(w - EDGE - wide, Math.max(EDGE, x)), y: Math.min(h - EDGE - LABEL_H, Math.max(EDGE, y)), w: wide, short: s.short, slot };
};

/** w × h 안에 모두 놓는다. last 는 직전에 쓴 자리로, 아직 비어 있으면 그대로 두어 이름표가 이리저리 튀지 않게 한다. block 자리에는 놓지 않는다. */
export function place(tags: Tag[], w: number, h: number, last: Map<string, number> = new Map(), block: Box[] = []): Map<string, Spot> {
  const out = new Map<string, Spot>(), put: Spot[] = [], taken = (s: Spot) => put.some((p) => hit(p, s)) || block.some((b) => under(s, b));
  // 공을 가진 선수가 먼저 좋은 자리를 고르고, 그다음은 앞에 선 선수부터다.
  for (const t of [...tags].sort((a, b) => Number(b.first) - Number(a.first) || b.y - a.y || (a.id < b.id ? -1 : 1))) {
    const free = (slot: number) => { const s = at(t, slot, w, h); return taken(s) ? null : s; };
    const old = last.get(t.id);
    let spot = old == null || SLOTS[old].short ? null : free(old); // 등번호만 남은 이름표는 자리가 나면 바로 이름을 되찾는다
    for (let i = 0; !spot && i < SLOTS.length; i++) spot = free(i);
    // 여기까지 오는 일은 거의 없다. 그래도 등번호는 빈칸을 훑어 반드시 보이게 한다.
    for (let y = EDGE; !spot && y <= h - EDGE - LABEL_H; y += LABEL_H + GAP) for (let x = EDGE; !spot && x <= w - EDGE - t.short; x += t.short + GAP) {
      const s = { x, y, w: t.short, short: true, slot: SLOTS.length - 1 };
      if (!taken(s)) spot = s;
    }
    if (!spot) continue;
    put.push(spot);
    out.set(t.id, spot);
  }
  return out;
}
