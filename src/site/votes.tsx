import { rateOf, countOf, percent, type Vote } from "@/game/votes";

/** AI마다 몇 번 꺼냈는지. 위가 가장 자주 꺼낸 AI, 아래가 외면한 AI */
export function Bars({ votes, label }: { votes: Vote[]; label: string }) {
  return (
    <ul className="votes" aria-label={label} data-votes>
      {votes.map((v) => (
        <li key={v.name} data-none={v.mentions === 0 || undefined}>
          <span>{v.name}</span><b>{percent(v)}%</b>
          <i aria-hidden><i style={{ width: `${rateOf(v) * 100}%` }} /></i>
          <small>{v.mentions === 0 ? `${v.trials}번 물어도 0번` : countOf(v)}</small>
        </li>
      ))}
    </ul>
  );
}
export const HOW = "갈림 지수는 한 부문에서 가장 자주 꺼낸 AI와 가장 드물게 꺼낸 AI의 언급률 차이예요. 0이면 모두 같은 의견, 100이면 한 AI는 늘 꺼내고 다른 AI는 한 번도 꺼내지 않은 거예요. 최근 4주 동안 10번 넘게 물은 AI끼리만 견줘요.";
