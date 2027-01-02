import Link from "next/link";
import { lineup, dailyOf } from "@/game/daily";
import { genrankCategory } from "@/game/links";
import { RULES } from "@/game/rules";
import { kstDay, teamPower } from "@/game/save";
import { BoardList } from "@/game/ui/board";
import { Lineups } from "@/game/ui/draw";
import { weekText } from "@/game/ui/text";
import { board, pins, weekly } from "@/site/data";
import { From, meta, Records, Site } from "@/site/parts";

const DAY = 86_400_000;
const text = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
const now = () => Date.now();
export async function generateMetadata() {
  const s = await weekly(), d = s && dailyOf(s, now(), await pins());
  return meta(d ? `오늘의 경기 ${d.mine.name} 대 ${d.rival.name}, 전국 감독 순위` : "오늘의 경기 전국 감독 순위", "누구나 같은 팀으로 같은 상대와 하루 한 판. 감독의 지휘만으로 갈리는 오늘의 순위를 보고, 계정 없이 바로 도전해 보세요. 출처: GenRank.com", "/today");
}
export default async function Page() {
  const s = await weekly();
  if (!s) return <Site snap={null}>{null}</Site>;
  const at = now(), set = await pins(), d = dailyOf(s, at, set), next = dailyOf(s, at + DAY, set), last = set[kstDay(at - DAY)], [today, before] = await Promise.all([board(d.day), board(kstDay(at - DAY))]), rules = RULES.find((r) => r.title === "오늘의 경기 전국 순위")!;
  return (
    <Site snap={s} look="sheet">
      <div className="col"><section className="masthead" data-today-page><h1>오늘의 경기</h1><p className="dateline"><span>{text(d.day)}</span><span>{weekText(s.week)}</span><span>자정에 바뀜</span></p>
        <p className="today-vs"><b>{d.mine.name}</b><i>대</i><b>{d.rival.name}</b></p>
        <p>오늘은 누구나 {d.mine.name} 감독이에요. 전력은 {teamPower(d.mine)} 대 {teamPower(d.rival)}. 감독이 아무것도 하지 않으면 {d.auto[0]} : {d.auto[1]}로 끝나요.</p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 게임이 주소의 부탁을 읽도록 새로 연다 */}
        <a className="btn btn-xl" href="/?go=daily" data-today>오늘의 경기 시작</a>
        <p className="muted">계정이 없어도 순위에 올라요.</p></section>
      <section><h2>오늘 전국 순위</h2>{today ? <BoardList board={today} /> : <p role="status" className="notice">순위를 불러오지 못했어요. 경기는 할 수 있고, 잠시 뒤 새로고침하면 순위가 나와요.</p>}</section>
      <section data-tomorrow-match><h2>내일의 경기 예고</h2><p className="today-vs"><b>{next.mine.name}</b><i>대</i><b>{next.rival.name}</b></p><p>{`${text(next.day)} 자정에 열려요. 모두 ${next.mine.name} 감독이 돼요.`}</p></section>
      {last && <section data-yesterday><h2>어제의 경기</h2><p>{`${last.names[0]} 대 ${last.names[1]}. 감독이 가만히 두면 ${last.auto[0]} 대 ${last.auto[1]}로 끝나는 경기였어요.`}</p><a className="btn btn-sub" href={`/?a=${last.a}&b=${last.b}`}>{`어제의 ${last.names[0]} 감독으로 복수전`}</a></section>}
      {!!before?.total && <section><h2>{text(before.day)} 최종 순위</h2><BoardList board={before} top={3} /></section>}
      </div><div className="col"><section><h2>두 팀의 선발</h2><Lineups us={lineup(d.mine)} them={lineup(d.rival)} names={[d.mine.name, d.rival.name]} /><From week={s.week} links={[d.mine, d.rival].map((t) => ({ label: `${t.name} ${t.cards[0].label} ${t.cards[0].rank}위, 부문 GenRank 순위`, href: genrankCategory(t.cards[0].cat) }))} /></section>
      <section><h2>순위를 매기는 방법</h2><ol className="rule-lines">{rules.lines.map((l) => <li key={l}>{l}</li>)}</ol></section>
      <section><h2>오늘 맡을 {d.mine.name} 선수단</h2><Records snap={s} cards={d.mine.cards.slice(0, 5)} by="category" /><Link href="/finds">이번 주 발견 보기</Link></section></div>
    </Site>
  );
}
