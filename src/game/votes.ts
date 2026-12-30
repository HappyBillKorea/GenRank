// AI 의견 갈림: 같은 브랜드를 AI마다 얼마나 다르게 꺼내는지. GenRank 매트릭스(AI별 답변 수와 언급 수)를 그대로 옮겨 두고 센다.
import { collectable } from "./save";
import type { BrandTeam, CardData, Snapshot } from "./stats";

/** cats[부문].trials[i] = models[i] 에게 물은 횟수(0 은 자료 없음), rows[브랜드][i] = 그중 이 브랜드를 꺼낸 횟수 */
export type Votes = { v: 1; week: string; models: string[]; cats: Record<string, { trials: number[]; rows: Record<string, number[]> }> };
export type Vote = { name: string; mentions: number; trials: number };
/** index: 가장 갈린 부문에서 가장 자주 꺼낸 AI와 가장 드물게 꺼낸 AI의 언급률 차이(%p, 0~100) */
export type Divide = { index: number; card: CardData; votes: Vote[]; cats: { card: CardData; gap: number; hi: Vote; lo: Vote }[]; total: Vote[] };

/** 이보다 적게 물은 AI는 우연에 흔들리므로 견주지 않는다. */
export const MIN_ASKED = 10;
export const rateOf = (v: Vote) => v.mentions / v.trials;
export const percent = (v: Vote) => Math.round(rateOf(v) * 100);
const order = (a: Vote, b: Vote) => rateOf(b) - rateOf(a) || b.trials - a.trials || (a.name < b.name ? -1 : 1);

export function divideOf(t: BrandTeam, v: Votes | null): Divide | null {
  if (!v) return null;
  const sum = v.models.map((name): Vote => ({ name, mentions: 0, trials: 0 })), out: (Divide["cats"][number] & { votes: Vote[] })[] = [];
  for (const card of t.cards) {
    const c = v.cats[card.cat], row = c?.rows[t.id];
    if (!row) continue;
    const votes = v.models.map((name, i): Vote => ({ name, mentions: row[i], trials: c.trials[i] })).filter((x) => x.trials >= MIN_ASKED).sort(order);
    if (votes.length < 2) continue;
    v.models.forEach((_, i) => { if (c.trials[i] >= MIN_ASKED) [sum[i].mentions, sum[i].trials] = [sum[i].mentions + row[i], sum[i].trials + c.trials[i]]; });
    const hi = votes[0], lo = votes[votes.length - 1];
    out.push({ card, votes, hi, lo, gap: Math.round((rateOf(hi) - rateOf(lo)) * 100) });
  }
  if (!out.length) return null;
  out.sort((a, b) => b.gap - a.gap || a.card.rank - b.card.rank);
  return { index: out[0].gap, card: out[0].card, votes: out[0].votes, cats: out.map(({ card, gap, hi, lo }) => ({ card, gap, hi, lo })), total: sum.filter((x) => x.trials > 0).sort(order) };
}
/** 갈림이 큰 순서. 다른 주의 자료면 비운다. */
export const dividesOf = (s: Snapshot, v: Votes | null): { team: BrandTeam; d: Divide }[] =>
  v?.week !== s.week ? [] : collectable(s).flatMap((team) => { const d = divideOf(team, v); return d ? [{ team, d }] : []; }).sort((a, b) => b.d.index - a.d.index || a.d.card.rank - b.d.card.rank || (a.team.id < b.team.id ? -1 : 1));
/** "28번 중 16번" */
export const countOf = (v: Vote) => `${v.trials}번 중 ${v.mentions}번`;
