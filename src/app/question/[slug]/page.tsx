import Link from "next/link";
import { notFound } from "next/navigation";
import { ANSWER_SHOWN } from "@/game/asks";
import { brandPath, categoryPath, genrankBrand, genrankCategory, genrankQuestion } from "@/game/links";
import { collectable } from "@/game/save";
import { shortCat, teamsOf, type Snapshot } from "@/game/stats";
import { answers, asks, weekly } from "@/site/data";
import { questionTitle } from "@/site/titles";
import { From, Index, meta, Site } from "@/site/parts";

/** 질문 하나와 그 질문을 물은 부문들. 물은 적 없는 질문의 화면은 만들지 않는다. */
async function load(s: Snapshot, raw: string) {
  let slug = raw;
  try { slug = decodeURIComponent(raw); } catch { /* 잘못 적힌 주소 */ }
  const all = await asks(), cats = s.cats.filter((c) => all[c.key]?.some(([x]) => x === slug)), text = cats.length ? all[cats[0].key].find(([x]) => x === slug)![1] : null;
  // 질문 목록 자체를 못 읽었으면 없는 화면이 아니라 자료를 기다리는 화면이다.
  if (!Object.keys(all).length) return null;
  if (!text) notFound();
  return { slug, text, cats, answer: (await answers())?.q[slug] ?? null };
}
export async function generateMetadata({ params }: PageProps<"/question/[slug]">) {
  const s = await weekly();
  if (!s) return meta("AI에게 물은 질문", "AI에게 실제로 물은 질문과 AI가 꺼낸 브랜드예요.", "/finds");
  const q = await load(s, (await params).slug);
  if (!q) return meta("AI에게 물은 질문", "AI에게 실제로 물은 질문과 AI가 꺼낸 브랜드예요.", "/finds");
  const { slug, text, answer } = q;
  return meta(questionTitle(text), `${answer ? `${answer.rows.slice(0, 3).map(([, n, k]) => `${n} ${answer.trials}번 중 ${k}번`).join(", ")}. ` : ""}AI에게 실제로 물은 질문과 자주 나온 브랜드를 보고, 팀으로 붙여 보세요. 출처: GenRank.com`, `/question/${encodeURIComponent(slug)}`);
}
export default async function Page({ params }: PageProps<"/question/[slug]">) {
  const s = await weekly();
  if (!s) return <Site snap={null}>{null}</Site>;
  const q = await load(s, (await params).slug);
  if (!q) return <Site snap={null}>{null}</Site>;
  const { slug, text, cats, answer } = q, all = teamsOf(s), ok = new Set(collectable(s).map((t) => t.id));
  const fit = (answer ? answer.rows.map(([id]) => id) : [...all.values()].flatMap((t) => t.cards.filter((c) => c.cat === cats[0].key)).sort((a, b) => a.rank - b.rank).map((c) => c.teamId)).filter((id) => ok.has(id)).slice(0, 2).map((id) => all.get(id)!);
  return (
    <Site snap={s}>
      <section data-question><h1 className="title-s">“{text}”</h1><p>AI에게 실제로 물은 질문이에요.{answer && ` 최근 4주 동안 AI ${answer.ai}곳에서 답을 ${answer.trials}번 받았어요.`}</p>
        <From week={s.week} links={[{ label: `“${text}” GenRank 페이지`, href: genrankQuestion(slug) }]} /></section>
      <section><h2>답에 자주 나온 브랜드</h2>
        {answer ? <ol className="answers">{answer.rows.slice(0, ANSWER_SHOWN).map(([id, name, n, ai]) => { const t = ok.has(id) ? all.get(id)! : null; return (
          <li key={id}><b>{all.get(id)?.slug ? <a href={genrankBrand(all.get(id)!.slug)!} target="_blank" rel="noopener">{t?.name ?? name}</a> : name}</b>{t && <Link className="inside" href={brandPath(t)}>팀 화면</Link>}<span>{answer.trials}번 중 {n}번, AI {answer.ai}곳 중 {ai}곳</span><i aria-hidden><i style={{ width: `${Math.min(100, (n / answer.trials) * 100)}%` }} /></i></li>); })}</ol>
          : <p role="status" className="notice">이 질문의 이번 주 답을 아직 받지 못했어요. 위의 GenRank.com 링크에서 볼 수 있어요.</p>}</section>
      {fit.length === 2 && <section><h2>{fit[0].name} 대 {fit[1].name}</h2><p>{answer ? "이 질문의 답에 가장 자주 나온 두 팀이에요. 붙이면 누가 이길까요?" : `${cats[0].name} 부문에서 순위가 가장 높은 두 팀이에요. 붙이면 누가 이길까요?`}</p><a className="btn btn-xl" href={`/versus?a=${fit[0].id}&b=${fit[1].id}`}>100판 붙여 보기</a></section>}
      <section><h2>이 질문이 들어가는 부문</h2><ul className="asks">{cats.map((c) => <li key={c.key}><Link href={categoryPath(c.key)}>{c.name} 순위와 선수 보기</Link><From week={s.week} links={[{ label: `${shortCat(c.name)} 부문 GenRank 순위`, href: genrankCategory(c.key) }]} /></li>)}</ul></section>
      <Index snap={s} />
    </Site>
  );
}
