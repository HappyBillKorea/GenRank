import { SOURCE } from "../config";
import type { Loss } from "../reason";
import { weekText } from "./text";

/** 진 이유 한 줄과, 그 변수가 나온 GenRank 페이지 */
export function LossLine({ loss, week }: { loss: Loss | null; week: string }) {
  if (!loss) return null;
  return <div className="loss" data-loss><p><b>진 이유</b> {loss.text}</p><p className="from"><span>{`${SOURCE} · ${weekText(week)}`}</span><a className="out" href={loss.href} target="_blank" rel="noopener">{loss.label}</a></p></div>;
}
