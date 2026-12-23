// 포메이션 자리 좌표
const X: Record<number, number[]> = { 1: [50], 2: [27, 73] };
/** 포메이션 자리 좌표(%). y 는 우리 골문이 100 */
export function spots(roles: string[], tight = false): { x: number; y: number }[] {
  const y: Record<string, number> = tight ? { GK: 87, DF: 63, MF: 39, FW: 14 } : { GK: 87, DF: 65, MF: 41, FW: 15 };
  const n: Record<string, number> = {}, seen: Record<string, number> = {};
  for (const r of roles) n[r] = (n[r] ?? 0) + 1;
  // 좁은 경기장에서는 한 줄로 겹치지 않게 혼자 선 선수를 옆으로 비킨다.
  const alone = (r: string) => (!tight || n[r] !== 1 || n.MF === 2 ? null : r === "DF" ? 74 : r === "FW" ? 64 : r === "MF" && n.FW === 1 ? 38 : null);
  return roles.map((r) => ({ x: alone(r) ?? X[n[r]][(seen[r] = (seen[r] ?? 0) + 1) - 1], y: y[r] }));
}
