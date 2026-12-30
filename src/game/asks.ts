// 질문 하나에 AI가 꺼낸 브랜드. 게임 계산에는 쓰지 않고, 순위의 근거로 보여 준다.
/** rows: [브랜드 id, 이름, 최근 4주에 나온 횟수, 꺼낸 AI 수]. 자주 나온 순서 */
export type Answer = { trials: number; ai: number; rows: [id: string, name: string, mentions: number, ai: number][] };
export type Answers = { week: string; q: Record<string, Answer> };
type Cell = { model_id: string; entity_id?: string | null; trials?: number | null; mentions?: number | null };
export const ANSWER_ROWS = 80;
/** 질문 화면에 보여 주는 브랜드 수 */
export const ANSWER_SHOWN = 10;
/** 부문 키 → [질문 slug, 질문] */
export type Asks = Record<string, [slug: string, text: string][]>;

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

/** 한 브랜드가 질문 하나에 나온 횟수 */
export type Said = { slug: string; text: string; n: number; trials: number; top: { id: string; name: string; n: number } };
/** 답을 이만큼은 받은 질문끼리만 견준다 */
const MIN_ANSWERS = 20;
/** 한 부문의 질문마다 이 브랜드가 몇 번 나왔는지. 자주 나온 질문부터. 저장한 답에 이름이 없고 목록이 잘리지 않았을 때만 0번이라고 센다. */
export function saidOf({ id, name: own }: { id: string; name: string }, cat: string, asks: Asks, answers: Answers | null): Said[] {
  return (asks[cat] ?? []).flatMap(([slug, text]) => {
    const a = answers?.q[slug], mine = a?.rows.find((r) => r[0] === id);
    if (!a || a.trials < MIN_ANSWERS || (!mine && a.rows.length >= ANSWER_ROWS)) return [];
    // 그 브랜드의 제품이나 앱이 다른 이름으로 나왔을 수 있으면(예: LG전자와 "LG 퓨리케어", 올리브영과 "올리브영 앱") 0번이라고 말할 수 없으므로 견주지 않는다.
    const start = own.replace(/\s/g, "").slice(0, 2).toLowerCase();
    if (a.rows.some((r) => r[0] !== id && r[1].replace(/\s/g, "").toLowerCase().includes(start))) return [];
    const [tid, name, n] = a.rows[0];
    return [{ slug, text, n: mine?.[2] ?? 0, trials: a.trials, top: { id: tid, name, n } }];
  }).sort((x, y) => y.n / y.trials - x.n / x.trials || (x.slug < y.slug ? -1 : 1));
}

/** 두 질문이 얼마나 비슷한 말인지(0~1): 두 글자씩 끊어 겹치는 비율 */
export function alike(a: string, b: string): number {
  const cut = (s: string) => { const t = s.replace(/[^\p{L}\p{N}]/gu, ""); return new Set(Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2))); };
  const x = cut(a), y = cut(b), both = [...x].filter((k) => y.has(k)).length;
  return both / Math.max(1, x.size + y.size - both);
}
