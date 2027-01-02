import Link from "next/link";
import { brandPath, genrankBrand, genrankCategory } from "@/game/links";
import { rivalsOf } from "@/game/versus";
import { countOf, dividesOf } from "@/game/votes";
import { weekText } from "@/game/ui/text";
import { votes, weekly } from "@/site/data";
import { From, Index, meta, Name, Site } from "@/site/parts";
import { Bars, HOW } from "@/site/votes";

export const generateMetadata = async () => {
  const s = await weekly(), top = s ? dividesOf(s, await votes())[0] : undefined;
  return meta("AI 의견 갈림: 같은 브랜드를 AI마다 다르게 추천할까", top ? `가장 갈린 브랜드는 ${top.team.name}, 갈림 지수 ${top.d.index}. ${top.d.card.label} 부문에서 ${top.d.votes[0].name}는 ${countOf(top.d.votes[0])}, ${top.d.votes[top.d.votes.length - 1].name}는 ${countOf(top.d.votes[top.d.votes.length - 1])} 꺼냈어요. ${weekText(s!.week)}. 출처: GenRank.com` : "어떤 AI는 자주 꺼내고 어떤 AI는 한 번도 꺼내지 않는 브랜드를 AI별 언급 수로 찾아요. 출처: GenRank.com", "/split");
};
export default async function Page() {
  const s = await weekly(), list = s ? dividesOf(s, await votes()) : [], top = list.slice(0, 5);
  return (
    <Site snap={s} look="paper">
      {s && <>
        <section className="masthead"><h1>AI 의견 갈림</h1><p className="dateline"><span>{weekText(s.week)}</span><span>브랜드 {list.length}팀</span><span>AI {top[0]?.d.votes.length ?? 0}곳</span></p><p>어떤 AI에게 묻느냐에 따라 추천에서 사라지는 브랜드가 있어요. AI별 언급 수로 브랜드 {list.length}팀의 갈림 정도를 쟀어요.</p><p className="muted">{HOW}</p></section>
        {!list.length && <p role="status" className="notice">이번 주 AI별 언급 수를 아직 받지 못했어요. 자료가 오면 여기에 나와요.</p>}
        {!!list.length && <h2>가장 갈린 브랜드</h2>}
        <ol className="facts">{top.map(({ team: t, d }) => { const href = genrankBrand(t.slug), foe = rivalsOf(s, t, 1)[0]; return (
          <li key={t.id} data-divide={d.index}><h3 className="split-title"><b>{d.index}</b><span><Name t={t} /><small>AI 의견 갈림 지수</small></span></h3><p>{d.card.catName} {d.card.rank}위. AI마다 이름을 꺼낸 비율이에요.</p><Bars votes={d.votes} label={`${d.card.catName} 부문에서 AI마다 ${t.name}를 꺼낸 비율`} />
            <From week={s.week} links={[{ label: `${d.card.label} 부문 GenRank 순위`, href: genrankCategory(d.card.cat) }, ...(href ? [{ label: `${t.name} GenRank 페이지`, href }] : [])]} />
            <p className="acts-line"><a className="go" href={`/?a=${t.id}&b=${foe.id}`}>{t.name} 감독으로 {foe.name}전 시작</a><Link href={`${brandPath(t)}#votes`}>{t.name} 자세히</Link></p></li>); })}</ol>
        {list.length > 5 && <section><h2>나머지 브랜드</h2><table className="gauges divides"><thead><tr><th scope="col">브랜드</th><th scope="col">지수</th></tr></thead><tbody>
          {list.slice(5).map(({ team: t, d }) => <tr key={t.id}><th scope="row"><Name t={t} /> <Link className="inside" href={`${brandPath(t)}#votes`}>팀 화면</Link><small>{d.card.label}: {d.votes[0].name} {countOf(d.votes[0])}, {d.votes[d.votes.length - 1].name} {countOf(d.votes[d.votes.length - 1])} <a className="out" href={genrankCategory(d.card.cat)} target="_blank" rel="noopener">{d.card.label} 부문 GenRank 순위</a></small></th><td>{d.index}</td></tr>)}
        </tbody></table><From week={s.week} links={[]} /></section>}
        <Index snap={s} />
      </>}
    </Site>
  );
}
