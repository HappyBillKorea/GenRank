// 모두 붙여 보기: 선수층이 두꺼운 24팀이 서로 100판씩 치른 표. 부문 순위에는 없고 붙여 봐야 보이는 관계를 여기서 찾는다.
import { collectable, teamPower } from "./save";
import type { Snapshot } from "./stats";
import { versus, warm } from "./versus";

export const TABLE_TEAMS = 24;
export type Line = { id: string; win: number; draw: number; loss: number };
/** upsets: 전력이 낮은데도 크게 이기는 짝. 놀라운 순서 */
export type Table = { v: 2; week: string; rows: Line[]; upsets: { a: string; b: string }[] };
/** 한 부문에서 한 AI는 자주 꺼내고 다른 AI는 한 번도 꺼내지 않은 브랜드 */
export type Split = { cat: string; id: string; hi: { name: string; mentions: number; trials: number }; lo: { name: string; trials: number } };
/** 스냅샷에 없어서 주간 갱신 때 따로 셈해 두는 것 */
export type Extra = { table: Table | null; splits: Split[] };
export const NO_EXTRA: Extra = { table: null, splits: [] };

export const points = (r: Line) => r.win * 3 + r.draw;
/** 100판에서 30판 넘게 벌어지면 우연으로 보기 어렵다(표준편차의 3배). */
const SURE = 30;

/** 오래 걸리는 계산이라 네 판마다 rest 로 다른 요청에 자리를 내준다. */
export async function buildTable(s: Snapshot, rest: () => Promise<void> = async () => {}, size = TABLE_TEAMS): Promise<Table> {
  const teams = [...collectable(s)].sort((a, b) => b.cards.length - a.cards.length || teamPower(b) - teamPower(a) || (a.id < b.id ? -1 : 1)).slice(0, size);
  const rows: Line[] = teams.map((t) => ({ id: t.id, win: 0, draw: 0, loss: 0 })), turns: { a: string; b: string; k: number }[] = [];
  for (let i = 0; i < teams.length; i++) for (let j = i + 1; j < teams.length; j++) {
    await warm(s, teams[i], teams[j], rest);
    const v = versus(s, teams[i], teams[j]), lead = v.win - v.loss, gap = teamPower(teams[j]) - teamPower(teams[i]);
    for (const [r, w, l] of [[rows[i], v.win, v.loss], [rows[j], v.loss, v.win]] as const) [r.win, r.draw, r.loss] = [r.win + w, r.draw + v.draw, r.loss + l];
    if (Math.abs(lead) >= SURE && Math.abs(gap) >= 5 && lead > 0 === gap > 0) {
      const [a, b] = lead > 0 ? [i, j] : [j, i];
      turns.push({ a: teams[a].id, b: teams[b].id, k: Math.abs(gap) + Math.abs(lead) / 5 });
    }
  }
  return { v: 2, week: s.week, rows: rows.sort((x, y) => points(y) - points(x)), upsets: turns.sort((x, y) => y.k - x.k).slice(0, 8).map(({ a, b }) => ({ a, b })) };
}
