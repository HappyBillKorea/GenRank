import Link from "next/link";
import { notFound } from "next/navigation";
import { findTeam, brandPath, genrankBrand, genrankCategory, versusPath } from "@/game/links";
import { eun, ga } from "@/game/ko";
import { lossOf } from "@/game/reason";
import { collectable, startable, teamPower } from "@/game/save";
import { LossLine } from "@/game/ui/LossLine";
import type { Snapshot } from "@/game/stats";
import { CLOSE, rivalsOf, versus, VERSUS_GAMES } from "@/game/versus";
import { lineup } from "@/game/daily";
import { reasonOf } from "@/game/ui/card";
import { Lineups } from "@/game/ui/draw";
import { Steps } from "@/game/ui/Steps";
import { ShareCard } from "@/game/ui/ShareCard";
import { artOf, weekText } from "@/game/ui/text";
import { weekly } from "@/site/data";
import { versusTitle } from "@/site/titles";
import { From, meta, Name, Picker, Site } from "@/site/parts";

const load = (s: Snapshot, p: { a: string; b: string }) => {
  const a = findTeam(s, p.a), b = findTeam(s, p.b), ok = (id: string) => collectable(s).some((t) => t.id === id);
  if (!a || !b || a.id === b.id || !ok(a.id) || !ok(b.id)) notFound();
  return { a, b, v: versus(s, a, b) };
};
export async function generateMetadata({ params }: PageProps<"/versus/[a]/[b]">) {
  const s = await weekly();
  if (!s) return meta("브랜드 맞대결", "두 브랜드를 AI 추천 순위로 만든 팀으로 붙여 봐요.", "/versus");
  const { a, b, v } = load(s, await params), [x, y] = a.id < b.id ? [a, b] : [b, a];
  return meta(versusTitle(a.name, b.name, v, VERSUS_GAMES), `AI가 추천한 순위로 만든 팀끼리 붙였어요. 함께 오른 부문 ${v.shared.length}개의 순위와 승부가 갈린 이유까지. 출처: GenRank.com`, versusPath(x, y));
}
export default async function Page({ params }: PageProps<"/versus/[a]/[b]">) {
  const s = await weekly();
  if (!s) return <Site snap={null}>{null}</Site>;
  const { a, b, v } = load(s, await params), lead = Math.abs(v.win - v.loss) < CLOSE ? null : v.win > v.loss ? a : b, mad = lead === a ? b : a, foe = mad === a ? b : a;
  const best = [...v.gauges].sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b))[0], up = best && best.a !== best.b ? (best.a > best.b ? a : b) : null;
  const faces = [a.cards[0].cat, (b.cards.find((c) => artOf(c.cat) !== artOf(a.cards[0].cat)) ?? b.cards[0]).cat];
  const own = [a, b].flatMap((t) => { const href = genrankBrand(t.slug); return href ? [{ label: `${t.name} GenRank 페이지`, href }] : []; });
  const other = rivalsOf(s, a, 4).find((t) => t.id !== b.id)!, league = [a, b, ...startable(s)].find((t) => startable(s).includes(t))!;
  const ahead = v.shared.filter((c) => c.a.rank < c.b.rank).length;
  return (
    <Site snap={s} look="sheet">
      <div className="col"><section className="duel" data-versus>
        <div className="duel-art" aria-hidden>{faces.map((cat, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림
          <img key={i} src={artOf(cat)} alt="" />))}</div>
        <h1 className="title-s">{a.name} 대 {b.name}</h1>
        <p className="duel-score" aria-label={`${v.win}승 ${v.draw}무 ${v.loss}패`}><b>{v.win}</b><span>승</span><b>{v.draw}</b><span>무</span><b>{v.loss}</b><span>패</span></p>
        <a className="btn btn-xl revenge" href={`/?a=${mad.id}&b=${foe.id}`} data-friendly>직접 지휘해 뒤집기<small>{mad.name} 감독으로 1분</small></a>
        <div className="two"><Link className="btn btn-sub" href={versusPath(a, other)} data-swap>상대 바꿔 다시 붙이기</Link><a className="btn btn-sub" href={`/?team=${league.id}`} data-league>리그 시작하기</a></div>
        <LossLine loss={v.win === v.loss ? null : lossOf(lineup(v.win < v.loss ? a : b), lineup(v.win < v.loss ? b : a))} week={s.week} />
        <From week={s.week} links={own} />
        <p>{lead ? `감독 없이 ${VERSUS_GAMES}판을 붙이면 ${ga(lead.name)} 더 많이 이겨요.` : `감독 없이 ${VERSUS_GAMES}판을 붙이면 팽팽해요. 지휘하기에 따라 뒤집히는 사이예요.`} 한 판 평균 {v.goals[0].toFixed(1)} 대 {v.goals[1].toFixed(1)}이에요.</p>
        <ShareCard card={{ label: `${VERSUS_GAMES}판 붙인 결과`, left: { name: a.name, art: artOf(faces[0]) }, right: { name: b.name, art: artOf(faces[1]) }, score: [v.win, v.draw, v.loss], line: reasonOf(v, a.name, b.name), week: weekText(s.week) }} path={versusPath(a, b)} text={`${a.name} 대 ${b.name}, ${VERSUS_GAMES}판 붙이면 ${v.win}승 ${v.draw}무 ${v.loss}패`} alt={`${a.name} 대 ${b.name} ${v.win}승 ${v.draw}무 ${v.loss}패, ${reasonOf(v, a.name, b.name)}`} />
        <p className="muted">교체와 승부처 선택으로 결과를 바꿔 보세요.</p>
        <p className="acts-line center"><a href={`/?a=${foe.id}&b=${mad.id}`}>{foe.name} 감독으로 붙기</a><Link href={versusPath(b, a)}>{b.name} 편에서 보기</Link></p>
      </section>
      </div><div className="col"><section><h2>두 팀의 선발</h2><Lineups us={lineup(a)} them={lineup(b)} names={[a.name, b.name]} /><p className="muted">말 하나가 순위에 오른 부문 하나, 숫자는 그 순위로 만든 기본 능력치예요. 유소년은 모자란 자리를 채운 선수라 GenRank 기록이 없어요.</p><From week={s.week} links={own} /></section>
      <section><h2>어디서 갈렸을까</h2>
        <p>{up ? `${ga(up.name)} ${best.name}에서 가장 크게 앞서요. ${eun(best.name)} ${best.why}에서 나온 값이에요.` : "다섯 능력치가 거의 같아요."}</p>
        <table className="gauges"><thead><tr><th scope="col">능력치</th><th scope="col">{a.name}</th><th scope="col">{b.name}</th></tr></thead><tbody>
          {v.gauges.map((g) => <tr key={g.name}><th scope="row">{g.name}<small>{g.why}</small></th><td data-up={g.a > g.b || undefined}>{g.a}</td><td data-up={g.b > g.a || undefined}>{g.b}</td></tr>)}
        </tbody></table>
        <From week={s.week} links={own} />
      </section>
      <section><h2>함께 오른 부문 {v.shared.length}개</h2>
        {v.shared.length === 0 ? <p>두 브랜드가 함께 순위에 오른 부문은 없어요. 서로 다른 분야의 팀이 맞붙는 경기예요.</p> : <>
          <p>{a.name} {ahead}개, {b.name} {v.shared.length - ahead}개 부문에서 앞서요.</p>
          <ul className="sames">{v.shared.map((c) => <li key={c.a.cat}><b>{c.a.catName}</b><span data-up={c.a.rank < c.b.rank || undefined}><Name t={a} /> {c.a.rank}위</span><span data-up={c.b.rank < c.a.rank || undefined}><Name t={b} /> {c.b.rank}위</span><From week={s.week} links={[{ label: `${c.a.label} 부문 GenRank 순위`, href: genrankCategory(c.a.cat) }]} /></li>)}</ul></>}
      </section>
      <section><h2>이 다음에는</h2><Steps now={1} /></section>
      <section><h2>다른 상대와 붙여 보기</h2><Picker teams={collectable(s)} a={a.id} b={rivalsOf(s, a, 4).find((t) => t.id !== b.id)?.id} />
        <ul className="pairs">{[a, b].map((t) => <li key={t.id}><Link href={brandPath(t)}>{t.name} 선수단 보기 (전력 {teamPower(t)})</Link></li>)}</ul>
        <p className="muted">경기 결과는 AI 추천 순위로 만든 게임 속 승부예요. 어느 브랜드의 제품이 더 좋은지를 뜻하지 않아요.</p></section></div>
    </Site>
  );
}
