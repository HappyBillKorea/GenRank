import Link from "next/link";
import { notFound } from "next/navigation";
import { POS_NAME, positionOf } from "@/game/config";
import { genrankCategory, genrankQuestion, questionPath } from "@/game/links";
import { collectable } from "@/game/save";
import { teamsOf, type Snapshot } from "@/game/stats";
import { asks as readAsks, weekly } from "@/site/data";
import { categoryTitle } from "@/site/titles";
import { From, Index, meta, Picker, Records, Site } from "@/site/parts";

const load = (s: Snapshot, key: string) => {
  const c = s.cats.find((x) => x.key === key);
  if (!c) notFound();
  return { c, cards: [...teamsOf(s).values()].flatMap((t) => t.cards.filter((x) => x.cat === key)).sort((a, b) => a.rank - b.rank) };
};
export async function generateMetadata({ params }: PageProps<"/category/[key]">) {
  const s = await weekly();
  if (!s) return meta("부문 순위", "AI가 추천한 부문별 브랜드 순위예요.", "/");
  const { c, cards } = load(s, (await params).key);
  return meta(categoryTitle(c.name), `${cards.slice(0, 3).map((x) => `${x.team} ${x.rank}위`).join(", ")}. AI ${c.aiTotal}곳에 ${c.trials}번 물은 결과로 만든 선수 능력치를 비교해 보세요. 출처: GenRank.com`, `/category/${c.key}`);
}
export default async function Page({ params }: PageProps<"/category/[key]">) {
  const s = await weekly();
  if (!s) return <Site snap={null}>{null}</Site>;
  const { c, cards } = load(s, (await params).key), asks = (await readAsks())[c.key] ?? [];
  const fit = cards.filter((x) => collectable(s).some((t) => t.id === x.teamId)), loud = [...cards].sort((a, b) => b.mentions - a.mentions)[0];
  return (
    <Site snap={s}>
      <section data-category><h1 className="title-s">{c.name}</h1>
        <p>게임에서는 {POS_NAME[positionOf(c.key)]} 자리예요. AI {c.aiTotal}곳에서 최근 4주 동안 받은 답 {c.trials}번을 셌어요.{loud && ` 가장 자주 불린 이름은 ${loud.team}, ${loud.mentions}번이에요.${loud.rank > 1 ? ` 그런데 순위는 ${loud.rank}위예요.` : ""}`}</p>
        <From week={s.week} links={[{ label: `${c.name} 부문 GenRank 순위`, href: genrankCategory(c.key) }]} />
      </section>
      {fit.length >= 2 && <section><h2>이 부문 맞수 붙여 보기</h2><Picker teams={fit.map((x) => ({ id: x.teamId, name: x.team }))} a={fit[0].teamId} b={fit[1].teamId} /></section>}
      {asks.length > 0 && <section><h2>AI에게 이렇게 물었어요</h2><ul className="asks">{asks.map(([slug, text]) => <li key={slug}><Link href={questionPath(slug)}>{text}</Link><From week={s.week} links={[{ label: "이 질문의 GenRank 페이지", href: genrankQuestion(slug) }]} /></li>)}</ul><From week={s.week} links={[{ label: `${c.name} 부문 GenRank 순위`, href: genrankCategory(c.key) }]} /></section>}
      <section><h2>팀으로 나오는 브랜드 {cards.length}곳</h2><p className="muted">여러 부문에 오른 브랜드만 게임의 팀이 돼요. 빠진 순위까지 모두 보려면 GenRank.com의 전체 순위를 보세요.</p><Records snap={s} cards={cards} by="brand" /></section>
      <Index snap={s} />
    </Site>
  );
}
