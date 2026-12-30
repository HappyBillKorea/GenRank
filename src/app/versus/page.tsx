import Link from "next/link";
import { redirect } from "next/navigation";
import { findTeam, versusPath } from "@/game/links";
import { collectable, startable } from "@/game/save";
import { rivalsOf } from "@/game/versus";
import { weekly } from "@/site/data";
import { Index, meta, Picker, Site } from "@/site/parts";

export const generateMetadata = () => meta("브랜드 맞대결: 두 브랜드를 골라 붙여 보기", "유니클로냐 무신사냐, 말로 다투지 말고 AI 추천 순위로 만든 축구팀으로 붙여 보세요. 100판을 치른 결과와 근거를 바로 보여 줘요.", "/versus");
export default async function Page({ searchParams }: PageProps<"/versus">) {
  const s = await weekly(), q = await searchParams, pick = (v: string | string[] | undefined) => (s && typeof v === "string" ? findTeam(s, v) : null);
  const a = pick(q.a), b = pick(q.b);
  if (a && b && a.id !== b.id) redirect(versusPath(a, b));
  return (
    <Site snap={s}>
      {s && <>
        <section><h1 className="title-s">어느 브랜드가 이길까?</h1><p>두 브랜드를 고르면 AI 추천 순위로 만든 팀끼리 100판을 붙여 보고, 어디서 갈렸는지 알려 줘요.</p>
          {q.a && q.b && <p role="alert" className="notice">{a && b ? "서로 다른 두 브랜드를 골라 주세요." : "이번 주 순위에 없는 브랜드예요. 아래에서 다시 골라 주세요."}</p>}
          <Picker teams={collectable(s)} a={a?.id ?? startable(s)[0]?.id} b={b && b.id !== a?.id ? b.id : startable(s)[1]?.id} /></section>
        <section><h2>많이 겹치는 맞수</h2><ul className="pairs">{startable(s).map((t) => { const r = rivalsOf(s, t, 1)[0]; return <li key={t.id}><Link href={versusPath(t, r)}>{t.name} 대 {r.name}</Link></li>; })}</ul></section>
        <Index snap={s} />
      </>}
    </Site>
  );
}
