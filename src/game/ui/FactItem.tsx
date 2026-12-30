import Link from "next/link";
import { SOURCE } from "../config";
import type { Fact } from "../facts";
import { FactArt } from "./draw";
import { weekText } from "./text";

/** 발견 하나: 사실 → 근거 수치 → 왜 의외인지 → 출처 → 그 팀으로 바로 경기 */
export function FactItem({ fact: f, week }: { fact: Fact; week: string }) {
  return (
    <li data-fact={f.key}>
      <FactArt draw={f.draw} />
      <h3>{f.title}</h3>
      <p>{f.body}</p>
      <dl className="nums-line">{f.nums.map(([k, v, href]) => <div key={k}><dt>{k}</dt><dd>{href ? <a href={href} target="_blank" rel="noopener">{v}</a> : v}</dd></div>)}</dl>
      <p className="why">{f.why}</p>
      <p className="only"><b>이 서비스가 아니면 알 수 없던 이유</b> {f.only}</p>
      <p className="was"><b>지난주와 비교</b> {f.was}</p>
      <p className="from"><span>{SOURCE} · {weekText(week)}</span>{f.proof.map((p) => <a key={p.href + p.label} className="out" href={p.href} target="_blank" rel="noopener">{p.label}</a>)}</p>
      <p className="acts-line"><a className="go" href={f.play.href}>{f.play.label}</a><Link href={f.more.href}>{f.more.label}</Link></p>
    </li>
  );
}
