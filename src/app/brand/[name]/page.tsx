import Link from "next/link";
import { notFound } from "next/navigation";
import { DEPTH_NAME } from "@/game/config";
import { factsOf } from "@/game/facts";
import { eun, ieyo } from "@/game/ko";
import { brandPath, findTeam, genrankBrand, versusPath } from "@/game/links";
import { collectable, depthOf, startable, teamPower } from "@/game/save";
import type { Snapshot } from "@/game/stats";
import { rivalsOf, versus, VERSUS_GAMES } from "@/game/versus";
import { Depth } from "@/game/ui/bits";
import { artOf, teamCount } from "@/game/ui/text";
import { weekly } from "@/site/data";
import { FactList, From, Index, meta, Records, Site } from "@/site/parts";

const load = (s: Snapshot, name: string) => {
  const t = findTeam(s, name);
  if (!t || !collectable(s).some((x) => x.id === t.id)) notFound();
  return t;
};
export async function generateMetadata({ params }: PageProps<"/brand/[name]">) {
  const s = await weekly();
  if (!s) return meta("브랜드 팀", "AI 추천 순위로 만든 브랜드 팀이에요.", "/");
  const t = load(s, (await params).name), c = t.cards[0];
  return meta(`${t.name} 팀 전력 ${teamPower(t)}, AI가 ${t.cards.length}개 부문에서 떠올린 브랜드`, `${t.name}의 가장 높은 순위는 ${c.catName} ${c.rank}위. 부문별 순위와 AI 언급 수로 만든 선수단을 보고 바로 붙여 보세요. 출처: GenRank.com`, brandPath(t));
}
export default async function Page({ params }: PageProps<"/brand/[name]">) {
  const s = await weekly();
  if (!s) return <Site snap={null}>{null}</Site>;
  const t = load(s, (await params).name), best = t.cards[0], all = t.cards.filter((c) => c.ai === c.aiTotal).length, can = startable(s).some((x) => x.id === t.id), rivals = rivalsOf(s, t), href = genrankBrand(t.slug);
  const most = [...t.cards].filter((c) => c.trials > 0).sort((x, y) => y.mentions / y.trials - x.mentions / x.trials)[0], facts = factsOf(s).filter((f) => f.title.includes(t.name) || f.body.includes(`${t.name} `) || f.body.includes(eun(t.name)));
  return (
    <Site snap={s}>
      <section className="club-top" data-brand>
        {/* eslint-disable-next-line @next/next/no-img-element -- 이미 알맞은 크기로 만들어 둔 그림 */}
        <img src={artOf(best.cat)} alt="" />
        <div><h1 className="title-s">{t.name}</h1><p>{teamCount(t)} · {DEPTH_NAME[depthOf(t.cards.length)]}</p><Depth cards={t.cards} /></div>
        <p className="rec-power"><b>{teamPower(t)}</b>팀 전력</p>
      </section>
      <section>
        <p>AI는 {s.cats.length}개 부문 중 {t.cards.length}개에서 {t.name} 이름을 꺼냈어요. 가장 높은 순위는 {best.catName} {ieyo(`${best.rank}위`)}.{all > 0 && ` AI ${best.aiTotal}곳이 모두 아는 부문은 ${all}개예요.`}{most && most !== best && ` 가장 자주 불린 곳은 1등 부문이 아니라 ${most.label} 부문으로, 100번 물으면 ${Math.round((most.mentions / most.trials) * 100)}번 나와요.`}</p>
        {href && <From week={s.week} links={[{ label: `${t.name} 페이지`, href }]} />}
        {can ? <a className="btn btn-xl" href={`/?team=${t.id}`} data-take>{t.name} 감독 맡기</a> : <a className="btn btn-xl" href={`/?a=${t.id}&b=${rivals[0].id}`} data-friendly>{t.name} 감독으로 {rivals[0].name}전 하기</a>}
      </section>
      <section><h2>붙여 볼 만한 상대</h2><ul className="pairs">{rivals.map((r) => { const v = versus(s, t, r); return <li key={r.id}><Link href={versusPath(t, r)}>{r.name}전 {VERSUS_GAMES}판에 {v.win}승 {v.draw}무 {v.loss}패</Link></li>; })}</ul></section>
      {facts.length > 0 && <section><h2>{t.name}에서 찾은 이번 주 발견</h2><FactList facts={facts} week={s.week} /></section>}
      <section><h2>선수단: 순위에 오른 부문 {t.cards.length}개</h2><Records snap={s} cards={t.cards} by="category" /></section>
      <Index snap={s} />
    </Site>
  );
}
