import Link from "next/link";
import { connection } from "next/server";
import { CheckForm } from "@/components/CheckForm";
import { SavedPreview } from "@/components/SavedList";
import { DIFFERENCE, HEADLINE, TAGLINE } from "@/config/site";
import { categoryPath, featuredEntries, searchWords } from "@/lib/catalog";
import { catalogForVisitor } from "@/lib/site-data";

const STEPS = [
  { t: "무엇을 살지 넣어요", d: "제품군, 예산, 누가 어떤 상황에서 쓰는지, 고민 중인 후보를 넣어요." },
  { t: "내 목적에 가까운 질문을 골라요", d: "GenRank가 매주 AI 서비스들에 실제로 묻는 질문 가운데 내 상황과 가장 가까운 것을 골라요." },
  { t: "후보마다 후회 위험도를 봐요", d: "추천한 AI 수, 고른 질문에서 언급됐는지, 순위 변동, AI마다 갈리는 정도로 점수와 등급을 계산해요." },
  { t: "후회 장면과 체크리스트로 마무리해요", d: "근거가 약한 곳을 장면으로 보고, 확인할 것을 다 체크하면 구매 준비가 끝나요." },
];

export default async function Home() {
  await connection();
  const catalog = await catalogForVisitor();
  const featured = featuredEntries(catalog.entries);
  const opt = (e: (typeof catalog.entries)[number]) => ({ name: e.name, slug: e.slug, brands: e.brands, also: searchWords(e) });

  return (
    <main>
      <section className="wrap grid grid-cols-1 gap-8 pt-8 pb-12 sm:pt-14">
        <div className="grid gap-3">
          <p className="eyebrow">{TAGLINE}</p>
          <h1 className="text-[32px] leading-[1.15] font-extrabold tracking-[-0.035em] sm:text-[46px]">{HEADLINE}</h1>
          <p className="max-w-[38rem] text-[17px] leading-relaxed text-sub">
            내일 큰돈 쓰기 전날 밤, 두 제품 사이에서 고민 중이라면. “AI가 추천했다”는 그 추천이 몇 곳의 AI에게서, 어떤 질문에서 나왔는지 GenRank.com 측정 자료로 따져 보고, 산 뒤에 후회할 수 있는 장면을 먼저 보여 드려요.
          </p>
        </div>
        <div className="panel p-5 sm:p-7">
          {catalog.entries.length === 0 && (
            <p role="status" className="mb-5 text-[14px] text-sub">
              GenRank 제품군 목록을 아직 받지 못했어요{catalog.error ? ` (${catalog.error})` : ""}. 잠시 뒤 새로 고쳐 주세요.
            </p>
          )}
          <CheckForm options={catalog.entries.map(opt)} featured={featured.map(opt)} />
        </div>
        <SavedPreview />
      </section>

      <section className="border-t border-line">
        <div className="wrap grid gap-10 py-12 sm:grid-cols-[1fr_1.3fr]">
          <div>
            <h2 className="h-section">3분 동안 하는 일</h2>
            <p className="mt-2 text-sub">순위표를 다시 보여 주지 않아요. 조건을 바꿔 가며 후회 위험을 미리 겪어 보는 곳이에요.</p>
          </div>
          <ol className="grid gap-5">
            {STEPS.map((s, i) => (
              <li key={s.t} className="grid grid-cols-[2rem_1fr] gap-3">
                <span className="text-[22px] leading-none font-extrabold text-accent tabular-nums">{i + 1}</span>
                <span>
                  <b className="block text-[17px]">{s.t}</b>
                  <span className="text-[15px] leading-relaxed text-sub">{s.d}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t border-ink">
        <div className="wrap py-10">
          <p className="text-[22px] leading-snug font-extrabold tracking-[-0.02em] sm:text-[28px]">{DIFFERENCE.first}</p>
          <p className="mt-2 text-[17px] leading-relaxed sm:text-[19px]">{DIFFERENCE.second}</p>
          <p className="mt-4 text-[15px]">
            <Link href="/how" className="link">
              후회 위험도는 이렇게 계산해요
            </Link>
          </p>
        </div>
      </section>

      {featured.length > 0 && (
        <section className="border-t border-line">
          <div className="wrap py-10">
            <h2 className="text-[18px] font-bold">제품군 바로 열기</h2>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[16px]">
              {featured.map((e) => (
                <li key={e.key}>
                  <Link href={categoryPath(e)} className="link">
                    {e.name} 후회 위험도
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </main>
  );
}
