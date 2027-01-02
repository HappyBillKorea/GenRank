import Link from "next/link";
import { notFound } from "next/navigation";
import { DEPTH_NAME, MIN_TEAM_CARDS } from "@/game/config";
import { saidOf } from "@/game/asks";
import { eul, ga, ieyo } from "@/game/ko";
import { brandPath, findTeam, genrankBrand, genrankCategory, genrankQuestion, questionPath, versusPath } from "@/game/links";
import { collectable, depthOf, startable, teamPower } from "@/game/save";
import type { Snapshot } from "@/game/stats";
import { rivalsOf, versus, VERSUS_GAMES } from "@/game/versus";
import { Depth } from "@/game/ui/bits";
import { lineup } from "@/game/daily";
import { lineOf } from "@/game/power";
import { Lineups, PowerLine } from "@/game/ui/draw";
import { artOf, teamCount, weekText } from "@/game/ui/text";
import { countOf, divideOf } from "@/game/votes";
import { answers, asks, finds, powers, votes, weekly } from "@/site/data";
import { brandTitle } from "@/site/titles";
import { Bars, HOW } from "@/site/votes";
import { FactList, From, Index, meta, Name, Records, Site } from "@/site/parts";

const load = (s: Snapshot, name: string) => {
  const t = findTeam(s, name);
  if (!t || !collectable(s).some((x) => x.id === t.id)) notFound();
  return t;
};
export async function generateMetadata({ params }: PageProps<"/brand/[name]">) {
  const s = await weekly();
  if (!s) return meta("브랜드 팀", "AI 추천 순위로 만든 브랜드 팀이에요.", "/");
  const t = load(s, (await params).name), c = t.cards[0];
  return meta(brandTitle(t), `${t.name}의 가장 높은 순위는 ${c.catName} ${c.rank}위. 부문별 순위와 AI 언급 수로 만든 선수단을 보고 바로 붙여 보세요. 출처: GenRank.com`, brandPath(t));
}
export default async function Page({ params }: PageProps<"/brand/[name]">) {
  const s = await weekly();
  if (!s) return <Site snap={null}>{null}</Site>;
  const heard = await votes(), weeks = await powers();
  const t = load(s, (await params).name), best = t.cards[0], all = t.cards.filter((c) => c.ai === c.aiTotal).length, can = startable(s).some((x) => x.id === t.id), rivals = rivalsOf(s, t), line = lineOf(weeks, t.id, s.week), gap = line.length > 1 ? line[line.length - 1].power - line[line.length - 2].power : 0, href = genrankBrand(t.slug);
  const most = [...t.cards].filter((c) => c.trials > 0).sort((x, y) => y.mentions / y.trials - x.mentions / x.trials)[0], d = divideOf(t, heard), facts = (await finds()).filter((f) => f.teams.includes(t.id));
  const own = [...(href ? [{ label: `${t.name} GenRank 페이지`, href }] : []), { label: `${best.label} 부문 GenRank 순위`, href: genrankCategory(best.cat) }];
  const told = await answers(), list = await asks(), said = [...new Map(t.cards.flatMap((c) => saidOf(t, c.cat, list, told)).map((q) => [q.slug, q])).values()].sort((x, y) => y.n / y.trials - x.n / x.trials);
  const named = said.filter((q) => q.n > 0).slice(0, 4), silent = said.filter((q) => q.n === 0).slice(0, 4);
  return (
    <Site snap={s} look="sheet">
      <div className="col"><section className="club-top" data-brand>
        {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
        <img src={artOf(best.cat)} alt="" />
        <div><h1 className="title-s"><Name t={t} /></h1><p>{teamCount(t)} · {DEPTH_NAME[depthOf(t.cards.length)]}</p><Depth cards={t.cards} /></div>
        <p className="rec-power"><b>{teamPower(t)}</b>팀 전력</p>
      </section>
      <section>
        <p>AI는 {s.cats.length}개 부문 중 {t.cards.length}개에서 {t.name} 이름을 꺼냈어요. 가장 높은 순위는 {best.catName} {ieyo(`${best.rank}위`)}.{all > 0 && ` AI ${best.aiTotal}곳이 모두 아는 부문은 ${all}개예요.`}{most && most !== best && ` 가장 자주 불린 곳은 1등 부문이 아니라 ${most.label} 부문으로, 100번 물으면 ${Math.round((most.mentions / most.trials) * 100)}번 나와요.`}</p>
        <From week={s.week} links={own} />
        {can ? <a className="btn btn-xl" href={`/?team=${t.id}`} data-take>{t.name} 감독 맡기</a> : <a className="btn btn-xl" href={`/?a=${t.id}&b=${rivals[0].id}`} data-friendly>{t.name} 감독으로 {rivals[0].name}전 하기</a>}
      </section>
      <section data-power={line.length}><h2>주마다 바뀐 팀 전력</h2>
        {line.length > 1 ? <><PowerLine name={t.name} points={line} /><p>{gap ? `${weekText(line[line.length - 2].week)} 때보다 전력이 ${Math.abs(gap)} ${gap > 0 ? "올랐어요" : "내려갔어요"}.` : `${weekText(line[line.length - 2].week)} 때와 전력이 같아요.`}</p></> : <p>{weeks.length > 1 ? `지난 ${weeks.length - 1}주 동안에는 ${MIN_TEAM_CARDS}개 부문에서 50위 안에 들지 못해 팀이 아니었어요. 이번 주에 새로 생긴 팀이에요.` : "견줄 지난주 기록이 아직 없어요. 다음 측정부터 그래프가 그려져요."}</p>}
        <p className="muted">GenRank.com의 주별 부문 순위를 저장해 두고, 모든 주를 순위만으로 똑같이 계산했어요. AI 언급 수까지 보고 선발을 고르는 위의 팀 전력 {teamPower(t)}와는 조금 다를 수 있어요.</p>
        <From week={s.week} links={own} /></section>
      <section><h2>붙여 볼 만한 상대</h2><ul className="foes">{rivals.map((r) => { const v = versus(s, t, r); return <li key={r.id}><Link href={versusPath(t, r)}><b>{r.name}전</b><span>{v.win}승 {v.draw}무 {v.loss}패</span><span className="share3" aria-hidden>{([["win", v.win], ["draw", v.draw], ["loss", v.loss]] as const).map(([k, n]) => n > 0 && <i key={k} className={k} style={{ flexGrow: n }} />)}</span></Link></li>; })}</ul><p className="muted">감독 없이 {VERSUS_GAMES}판씩 붙인 결과예요.</p></section>
      </div><div className="col"><section><h2>선발 배치</h2><Lineups us={lineup(t)} names={[t.name]} /><From week={s.week} links={own} /></section>
      {d && <section id="votes" data-divide={d.index}><h2>AI 의견 갈림 지수 {d.index}</h2>
        <p>{d.index >= 20 ? <>{eul(d.card.catName)} 물었을 때 가장 갈려요. {ga(d.votes[0].name)} 가장 자주 꺼내고({countOf(d.votes[0])}), {ga(d.votes[d.votes.length - 1].name)} 가장 외면해요({countOf(d.votes[d.votes.length - 1])}).</> : <>AI마다 의견이 비슷해요. 가장 갈린 {d.card.catName} 부문에서도 차이가 {d.index}%p예요.</>}</p>
        <Bars votes={d.votes} label={`${d.card.catName} 부문에서 AI마다 ${t.name}를 꺼낸 비율`} />
        <From week={s.week} links={[{ label: `${d.card.label} 부문 GenRank 순위`, href: genrankCategory(d.card.cat) }]} />
        {d.cats.length > 1 && <><h3>순위에 오른 {d.cats.length}개 부문을 모두 더하면</h3><Bars votes={d.total} label={`모든 부문에서 AI마다 ${t.name}를 꺼낸 비율`} />
          <p className="muted">부문별 지수: {d.cats.map((c) => `${c.card.label} ${c.gap}`).join(", ")}</p></>}
        <p className="muted">{HOW} <Link href="/split">가장 갈린 브랜드 모두 보기</Link></p></section>}
      {named.length > 0 && <section id="words" data-words><h2>이렇게 물으면 {ga(t.name)} 나와요</h2>
        <p>순위에 오른 부문의 질문 {said.length}개 가운데 {said.filter((q) => q.n > 0).length}개의 답에 나왔어요.</p>
        {([["자주 나온 질문", named], ["한 번도 안 나온 질문", silent]] as const).filter(([, l]) => l.length).map(([h, l]) => <div key={h}><h3>{h}</h3><ul className="asks said">{l.map((q) => <li key={q.slug}><Link href={questionPath(q.slug)}>{q.text}</Link><p><b>{q.trials}번 중 {q.n}번</b>{q.n === 0 && ` (가장 많이 나온 이름은 ${q.top.name}, ${q.top.n}번)`}</p><From week={s.week} links={[{ label: "이 질문의 GenRank 페이지", href: genrankQuestion(q.slug) }]} /></li>)}</ul></div>)}
      </section>}
      {facts.length > 0 && <section><h2>{t.name}에서 찾은 이번 주 발견</h2><FactList facts={facts} week={s.week} /></section>}
      <section><h2>선수단: 순위에 오른 부문 {t.cards.length}개</h2><Records snap={s} cards={t.cards} by="category" /></section>
      <Index snap={s} /></div>
    </Site>
  );
}
