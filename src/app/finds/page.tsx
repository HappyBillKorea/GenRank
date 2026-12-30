import Link from "next/link";
import { weekText } from "@/game/ui/text";
import { brandPath } from "@/game/links";
import { shiftOf } from "@/game/power";
import { teamsOf } from "@/game/stats";
import { finds, powers, weekly } from "@/site/data";
import { FactList, Index, meta, Site } from "@/site/parts";

export const generateMetadata = async () => {
  const s = await weekly(), f = await finds();
  return meta("이번 주 발견: AI가 추천한 브랜드에서 찾은 뜻밖의 사실", f.length ? `${f.slice(0, 3).map((x) => x.title).join(". ")}. ${weekText(s!.week)}. 출처: GenRank.com` : "AI 추천 순위 50개 부문을 가로질러 찾은 사실을 매주 새로 보여 줘요.", "/finds");
};
export default async function Page() {
  const s = await weekly(), shift = s && shiftOf(await powers(), s.week), rows = s?.cats.flatMap((c) => c.rows) ?? [], moved = rows.filter((r) => r[2] != null && r[2] !== r[1]).length;
  const name = (x: { id: string; from: number; to: number }) => { const t = teamsOf(s!).get(x.id); return t && <Link href={brandPath(t)}>{t.name} {x.from} → {x.to}</Link>; };
  return (
    <Site snap={s} look="paper">
      {s && <>
        <section className="masthead"><h1>이번 주 발견</h1><p className="dateline"><span>{weekText(s.week)}</span><span>부문 {s.cats.length}개</span><span>발견 {(await finds()).length}건</span></p><p>부문 하나만 봐서는 안 보이는 사실이에요. AI 추천 순위 {s.cats.length}개 부문을 한데 모아 셌고, 새 측정이 나오는 매주 바뀌어요.</p></section>
        <section data-shift><h2>지난주와 달라진 점</h2><p className="shift">순위 기록 {rows.length}개 중 {moved}개가 움직였어요.{shift && <> 전력이 오른 팀 {shift.up}곳, 내린 팀 {shift.down}곳.{shift.best && <> 가장 크게 오른 팀은 {name(shift.best)}</>}{shift.worst && <>{shift.best ? ", " : " "}가장 크게 내린 팀은 {name(shift.worst)}</>}{(shift.best || shift.worst) && "."}</>}</p></section>
        <h2>발견한 사실</h2>
        <FactList facts={await finds()} week={s.week} />
        <Index snap={s} />
      </>}
    </Site>
  );
}
