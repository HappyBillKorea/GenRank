import { factsOf } from "@/game/facts";
import { weekText } from "@/game/ui/text";
import { weekly } from "@/site/data";
import { FactList, Index, meta, Site } from "@/site/parts";

export const generateMetadata = async () => {
  const s = await weekly(), f = s ? factsOf(s) : [];
  return meta("이번 주 발견: AI가 추천한 브랜드에서 찾은 뜻밖의 사실", f.length ? `${f.slice(0, 3).map((x) => x.title).join(". ")}. ${weekText(s!.week)}. 출처: GenRank.com` : "AI 추천 순위 50개 부문을 가로질러 찾은 사실을 매주 새로 보여 줘요.", "/finds");
};
export default async function Page() {
  const s = await weekly();
  return (
    <Site snap={s}>
      {s && <>
        <section><h1 className="title-s">이번 주 발견</h1><p>부문 하나만 봐서는 안 보이는 사실이에요. AI 추천 순위 {s.cats.length}개 부문을 한데 모아 셌고, 새 측정이 나오는 매주 바뀌어요.</p></section>
        <FactList facts={factsOf(s)} week={s.week} />
        <Index snap={s} />
      </>}
    </Site>
  );
}
