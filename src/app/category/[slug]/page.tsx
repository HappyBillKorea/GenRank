import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Simulator } from "@/components/Simulator";
import { getBundle, refreshBundle } from "@/lib/bundle";
import { categoryPath, featuredEntries, getCatalog, resolveEntry, type CatalogEntry } from "@/lib/catalog";
import { parseConditions, priceOf, type Conditions } from "@/lib/sim/conditions";
import { categoryPage, weekLabel } from "@/lib/sim/links";
import { catalogForVisitor } from "@/lib/site-data";
import { mayFetchForVisitor, take, visitor } from "@/lib/visitor";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const entry = resolveEntry((await getCatalog()).entries, slug)?.entry;
  if (!entry) return { title: "제품군을 찾지 못했어요" };
  const description = `${entry.name} 사기 전에 3분. 고민 중인 ${entry.name} 후보마다 AI 추천의 근거가 얼마나 단단한지 GenRank.com 측정 자료로 따져, 후회 위험도와 산 뒤 후회할 수 있는 장면을 보여 드려요.`;
  return {
    title: `${entry.name} 사기 전 후회 위험도`,
    description,
    alternates: { canonical: categoryPath(entry) },
    openGraph: { title: `${entry.name}, 사도 후회 안 할까?`, description, url: categoryPath(entry) },
  };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const catalog = await catalogForVisitor();
  const found = resolveEntry(catalog.entries, slug);
  // 흔히 부르는 이름(/category/무선이어폰)으로 들어오면 GenRank 제품군 주소로 보낸다. 조건은 그대로 붙인다.
  if (found && found.via !== "exact") {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "from") qs.set(k, v);
    let asked = slug;
    try {
      asked = decodeURIComponent(slug);
    } catch {
      /* 이미 풀린 값 */
    }
    if (found.via === "alias") qs.set("from", asked.slice(0, 30));
    const q = qs.toString();
    redirect(`${categoryPath(found.entry)}${q ? `?${q}` : ""}`);
  }
  const entry = found?.entry;
  const from = typeof sp.from === "string" && sp.from.length <= 30 ? sp.from : null;
  if (!entry) {
    if (catalog.entries.length > 0) notFound();
    return (
      <main className="wrap grid grid-cols-1 gap-4 py-10">
        <h1 className="text-[26px] font-extrabold">GenRank 제품군 목록을 받지 못했어요</h1>
        <p className="text-sub">{catalog.error ?? "잠시 뒤 다시 열어 주세요."}</p>
        <Link href="/" className="link w-fit">
          처음으로
        </Link>
      </main>
    );
  }
  const cond = parseConditions(sp);
  const pick = typeof sp.pick === "string" && sp.pick.length <= 120 ? sp.pick : null;

  return (
    <main className="wrap grid grid-cols-1 gap-8 py-6 sm:py-10">
      <header className="grid gap-3">
        <Link href="/" className="inline-flex w-fit items-center gap-1 text-[14px] font-semibold text-sub hover:text-ink">
          <ArrowLeft size={16} aria-hidden /> 다른 제품 넣기
        </Link>
        <h1 className="text-[28px] leading-[1.2] font-extrabold tracking-[-0.03em] sm:text-[36px]">{entry.name}, 사기 전에 후회할 장면부터 보세요</h1>
        <p className="max-w-[40rem] text-[16px] leading-relaxed text-sub">
          AI가 추천했다는 {entry.name} 후보가 몇 곳의 AI에게, 어떤 질문에서, 얼마나 꾸준히 추천됐는지 GenRank.com 측정 자료로 따져 후회 위험도를 계산해요.
        </p>
        {from && (
          <p className="note">
            ‘{from}’ 제품군은 GenRank에 따로 없어서, GenRank의 ‘{entry.name}’ 제품군 자료로 보여 드려요. 아래 질문 중 내 제품에 맞는 질문을 고르세요.
          </p>
        )}
      </header>
      <Suspense fallback={<Loading name={entry.name} />}>
        <Data entry={entry} cond={cond} pick={pick} featured={featuredEntries(catalog.entries).filter((e) => e.key !== entry.key).slice(0, 6)} />
      </Suspense>
    </main>
  );
}

function Loading({ name }: { name: string }) {
  return (
    <div className="panel grid gap-2 p-5" role="status">
      <p className="font-bold">{name} 측정 자료를 불러오는 중이에요</p>
      <p className="text-[14px] text-sub">이번 주에 처음 여는 제품군이면 GenRank에서 받아 오느라 10초쯤 걸릴 수 있어요. 한 번 받은 자료는 저장해 두고 새 주 측정이 나올 때까지 바로 보여 드려요.</p>
    </div>
  );
}

async function Data({ entry, cond, pick, featured }: { entry: CatalogEntry; cond: Conditions; pick: string | null; featured: CatalogEntry[] }) {
  const v = await visitor();
  const res = await getBundle(entry, { cands: cond.cands, question: cond.question, pick }, { bucket: "visit", mayFetch: () => (v.bot ? false : mayFetchForVisitor()) });
  if (res.needsRefresh && !v.bot && take(`refresh:${entry.key}`, 1, 30 * 60 * 1000)) {
    after(() => refreshBundle(entry, "batch").catch((e) => console.error(`[refresh:visit] ${entry.key} ${(e as Error).message}`)));
  }

  if (res.kind === "missing")
    return (
      <Problem title="GenRank 자료를 지금 받지 못했어요" body={`${res.reason}. 자료를 지어내지 않고 여기서 멈췄어요. 잠시 뒤 다시 열어 주세요.`} entry={entry} featured={featured} retry />
    );
  if (res.kind === "empty") return <Problem title="아직 측정 데이터가 없어요" body={`${res.reason} GenRank가 측정을 시작하면 여기서 바로 볼 수 있어요.`} entry={entry} featured={featured} />;

  const b = res.bundle;
  return (
    <div className="grid gap-6">
      <p className="text-[14px] text-sub">
        {weekLabel(b.weekStart)} · 순위 매겨진 브랜드 {b.total ?? "–"}곳 · AI 서비스 {b.surfaces.length}곳 · 질문 {b.questions.length}개 · 출처:{" "}
        <a className="link" href={categoryPage(b.category.key)} target="_blank" rel="noopener">
          GenRank.com {b.category.name} <ExternalLink size={12} className="inline" aria-hidden />
        </a>
      </p>
      {(b.stale || b.problems.length > 0) && (
        <div className="panel grid gap-1 p-4 text-[14px]" role="status">
          {b.stale && <p className="font-semibold">GenRank에 새 주 측정이 나왔는데 아직 지난 측정 자료예요. 곧 새로 읽어 와요.</p>}
          {b.problems.map((p) => (
            <p key={p} className="text-sub">
              {p}
            </p>
          ))}
        </div>
      )}
      {cond.item && <FromLink cond={cond} category={b.category.name} question={b.questions.find((q) => q.slug === cond.question)?.text ?? null} />}
      <Simulator bundle={b} initial={cond} initialPick={pick ?? (cond.item ? (b.candidates.find((c) => c.origin === "user")?.key ?? null) : null)} />
    </div>
  );
}

/** 링크에서 읽어 자동으로 채운 값. 읽지 못한 값은 읽지 못했다고 적는다. */
function FromLink({ cond, category, question }: { cond: Conditions; category: string; question: string | null }) {
  const price = priceOf(cond, cond.cands[0]);
  const rows: [string, string][] = [
    ["제품", cond.item!],
    ["제품군", category],
    ["브랜드", cond.cands[0] ?? "읽지 못했어요"],
    ["가격", price != null ? `약 ${price.toLocaleString("ko-KR")}만원` : "읽지 못했어요"],
    ["가까운 질문", question ?? "제품 이름과 맞는 질문이 없어 목적 일치는 빼고 계산했어요"],
  ];
  return (
    <section className="panel grid gap-3 p-4 sm:p-5" aria-labelledby="link-h" data-from-link>
      <h2 id="link-h" className="text-[17px] font-extrabold">
        자동으로 채운 값
      </h2>
      <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-sub">{k}</dt>
            <dd className="font-semibold [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="note">점수는 이 모델 하나가 아니라 브랜드 기준이에요. GenRank가 브랜드 단위로 측정하기 때문이에요. 질문과 가격은 아래에서 바꿀 수 있고, 제품군이나 브랜드를 잘못 읽었으면 첫 화면에 제품 이름을 적어 다시 넣어 주세요.</p>
    </section>
  );
}

function Problem({ title, body, entry, featured, retry }: { title: string; body: string; entry: CatalogEntry; featured: CatalogEntry[]; retry?: boolean }) {
  return (
    <div className="grid gap-5">
      <div className="panel grid gap-2 p-5" role="alert">
        <p className="text-[18px] font-extrabold">{title}</p>
        <p className="leading-relaxed text-sub">{body}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
          {retry && (
            <a className="link" href={categoryPath(entry)}>
              다시 시도
            </a>
          )}
          <a className="link" href={categoryPage(entry.key)} target="_blank" rel="noopener">
            GenRank.com {entry.name} 페이지
          </a>
        </p>
      </div>
      {featured.length > 0 && (
        <p className="text-[15px]">
          다른 제품군:{" "}
          {featured.map((f, i) => (
            <span key={f.key}>
              {i > 0 && " · "}
              <Link className="link" href={categoryPath(f)}>
                {f.name}
              </Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
