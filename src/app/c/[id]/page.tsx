import { notFound } from "next/navigation";
import { cache } from "react";
import { genrankBrand } from "@/game/links";
import { lossIn } from "@/game/reason";
import { kstDay } from "@/game/save";
import { teamsOf } from "@/game/stats";
import { playOut } from "@/game/runner";
import { Lineups } from "@/game/ui/draw";
import { LossLine } from "@/game/ui/LossLine";
import { weekText } from "@/game/ui/text";
import { readChallenge } from "@/lib/challenge";
import { weekly } from "@/site/data";
import { From, meta, Site } from "@/site/parts";

const load = cache((id: string) => readChallenge(id));
const today = () => kstDay(Date.now());
export async function generateMetadata({ params }: PageProps<"/c/[id]">) {
  const { id } = await params, c = await load(id).catch(() => null);
  if (!c) return meta("친구가 보낸 도전", "보낸 사람과 같은 선수, 같은 상대, 같은 난수로 붙는 1분 경기예요.", "/");
  const [a, b] = [c.start.home.name, c.start.away.name];
  return meta(`${a} ${c.us} : ${c.them} ${b}, 같은 조건으로 도전하기`, `보낸 사람은 ${a} 감독으로 ${c.us} 대 ${c.them}, 감독 평점 ${c.rating.toFixed(1)}이에요. 같은 선수, 같은 상대, 같은 난수로 바로 붙어 보세요. 데이터 출처: GenRank.com`, `/c/${id}`);
}
/** 도전 화면: 보낸 사람의 결과와, 똑같은 조건으로 시작하는 버튼 */
export default async function Page({ params }: PageProps<"/c/[id]">) {
  const { id } = await params, c = await load(id).catch(() => undefined), s = await weekly();
  if (c === null) notFound();
  if (!c || !s) return <Site snap={null}>{null}</Site>;
  const a = c.start.home.name, b = c.start.away.name, auto = playOut(c.start), end = { ...auto, score: { home: c.us, away: c.them }, goals: [] }, by = teamsOf(s);
  const own = [[c.homeId, a], [c.awayId, b]].flatMap(([t, name]) => { const href = genrankBrand(by.get(t)?.slug); return href ? [{ label: `${name} GenRank 페이지`, href }] : []; });
  // 오늘의 경기를 연습으로 미리 해 볼 수 없게, 그날은 진짜 오늘의 경기로 보낸다.
  const live = c.kind === "daily" && c.day === today();
  return (
    <Site snap={s} look="sheet">
      <div className="col"><section className="duel" data-challenge={id}>
        <p className="muted">친구가 보낸 도전</p>
        <h1 className="title-s">{`${a} 대 ${b}`}</h1>
        <p className="duel-score" aria-label={`${c.us} 대 ${c.them}`}><b>{c.us}</b><span>:</span><b>{c.them}</b></p>
        <p>{`보낸 사람은 ${a} 감독으로 ${c.us} 대 ${c.them}, 감독 평점 ${c.rating.toFixed(1)}을 받았어요.`}</p>
        <a className="btn btn-xl revenge" href={live ? "/?go=daily" : `/?c=${id}`} data-join>같은 조건으로 도전하기<small>{live ? "오늘의 경기라 전국 순위에도 올라요" : `${a} 감독으로 1분`}</small></a>
        <LossLine loss={lossIn(c.start, end)} week={c.week} />
        <From week={c.week} links={own} />
      </section>
      <section><h2>무엇이 같은가요</h2><ul className="same-list">
        <li>{`선수: ${a} 선발 다섯과 벤치, ${b} 선발 다섯과 벤치. 능력치는 ${weekText(c.week)} 값 그대로예요.`}</li>
        <li>난수: 공격이 오는 시각과 슛의 운이 똑같아요. 다른 것은 내 지시뿐이에요.</li>
        <li>{`가만히 두면 누가 해도 ${auto.score.home} 대 ${auto.score.away}로 끝나요.`}</li>
      </ul></section></div>
      <div className="col"><section><h2>두 팀의 선발</h2><Lineups us={c.start.home} them={c.start.away} names={[a, b]} /><From week={c.week} links={own} /></section></div>
    </Site>
  );
}
