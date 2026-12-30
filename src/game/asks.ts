// 질문 하나에 AI가 꺼낸 브랜드. 게임 계산에는 쓰지 않고, 순위의 근거로 보여 준다.
/** rows: [브랜드 id, 이름, 최근 4주에 나온 횟수, 꺼낸 AI 수]. 자주 나온 순서 */
export type Answer = { trials: number; ai: number; rows: [id: string, name: string, mentions: number, ai: number][] };
export type Answers = { week: string; q: Record<string, Answer> };
type Cell = { model_id: string; entity_id?: string | null; trials?: number | null; mentions?: number | null };
export const ANSWER_ROWS = 10;

export function answerOf(cells: Cell[], names: Map<string, string>): Answer | null {
  const asked = new Map<string, number>(), by = new Map<string, { n: number; ai: Set<string> }>();
  for (const c of cells) {
    asked.set(c.model_id, Math.max(asked.get(c.model_id) ?? 0, c.trials ?? 0));
    if (!c.entity_id || !names.has(c.entity_id) || !c.mentions) continue;
    const e = by.get(c.entity_id) ?? { n: 0, ai: new Set<string>() };
    e.n += c.mentions;
    e.ai.add(c.model_id);
    by.set(c.entity_id, e);
  }
  const trials = [...asked.values()].reduce((a, b) => a + b, 0);
  const rows = [...by].map(([id, e]): Answer["rows"][number] => [id, names.get(id)!, e.n, e.ai.size]).sort((a, b) => b[2] - a[2] || b[3] - a[3] || a[1].localeCompare(b[1], "ko")).slice(0, ANSWER_ROWS);
  return trials > 0 && rows.length ? { trials, ai: [...asked.values()].filter((n) => n > 0).length, rows } : null;
}
