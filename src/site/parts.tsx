// 서버에서 그리는 읽는 화면(브랜드 · 부문 · 맞대결 · 발견)의 공통 조각
import type { Metadata } from "next";
import Link from "next/link";
import { GAME_NAME } from "@/game/config";
import type { Fact } from "@/game/facts";
import { FactItem } from "@/game/ui/FactItem";
import { brandPath, categoryPath, genrankBrand, genrankCategory } from "@/game/links";
import { collectable } from "@/game/save";
import { statsOf, teamsOf, type BrandTeam, type CardData, type Snapshot } from "@/game/stats";
import { Face, Source } from "@/game/ui/bits";
import { StateScreen } from "@/game/ui/StateScreen";
import { whyEmpty } from "./data";
import { RankScale } from "@/game/ui/draw";
import { weekText } from "@/game/ui/text";

/** 화면마다 제 제목 · 설명 · 대표 주소를 단다. 공유 그림은 각 폴더의 opengraph-image.tsx 가 만든다. */
export const meta = (title: string, description: string, path: string): Metadata => ({
  title: `${title} | ${GAME_NAME}`, description, alternates: { canonical: path },
  openGraph: { type: "article", locale: "ko_KR", siteName: GAME_NAME, title, description, url: path },
  twitter: { card: "summary_large_image", title, description },
});

/** look: PC 에서의 판짜기. paper 는 신문 1면, sheet 는 왼쪽에 요약을 세워 둔 두 단 */
export function Site({ snap, look, children }: { snap: Snapshot | null; look?: "paper" | "sheet"; children: React.ReactNode }) {
  return (
    <div className="site">
      <header className="site-head"><Link href="/" className="logo">{GAME_NAME}</Link><nav aria-label="둘러보기"><Link href="/today">오늘</Link><Link href="/versus">맞대결</Link><Link href="/finds">발견</Link><Link href="/split">의견 갈림</Link></nav></header>
      <main className={`site-main ${look ? `look-${look}` : ""}`}>{snap ? children : <Waiting />}</main>
      {snap && <Source snap={snap} />}
    </div>
  );
}
/** 자료를 읽지 못했을 때. 비었는지, 늦는지, 오류인지에 따라 안내가 다르다(src/game/states.ts) */
export async function Waiting() {
  return <StateScreen state={await whyEmpty()} />;
}
export const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a className="out" href={href} target="_blank" rel="noopener">{children}</a>;

/** 순위 옆의 브랜드 이름. 누르면 GenRank.com 의 그 브랜드 페이지로 간다 */
export const Name = ({ t }: { t: Pick<BrandTeam, "name" | "slug"> }) => { const href = genrankBrand(t.slug); return href ? <a className="brandname" href={href} target="_blank" rel="noopener">{t.name}</a> : <>{t.name}</>; };
/** 자료 바로 옆에 붙는 출처: GenRank 의 그 페이지와 측정 주 */
export function From({ week, links }: { week: string; links: { label: string; href: string }[] }) {
  return <p className="from"><span>출처: GenRank.com · {weekText(week)}</span>{links.map((l) => <Out key={l.href + l.label} href={l.href}>{l.label}</Out>)}</p>;
}
export function FactList({ facts, week }: { facts: Fact[]; week: string }) {
  return (
    <ol className="facts" data-facts>
      {facts.map((f) => <FactItem key={f.key} fact={f} week={week} />)}
    </ol>
  );
}

const moved = (c: CardData) => (c.prev == null ? "지난주 기록 없음" : c.prev > c.rank ? `지난주 ${c.prev}위에서 ${c.prev - c.rank}계단 올라옴` : c.prev < c.rank ? `지난주 ${c.prev}위에서 ${c.rank - c.prev}계단 내려감` : "지난주와 같은 순위");
/** 한 줄 = 한 기록. by 가 brand 면 이름이 브랜드, 아니면 부문이다. */
export function Records({ snap, cards, by }: { snap: Snapshot; cards: CardData[]; by: "brand" | "category" }) {
  const teams = new Map(collectable(snap).map((t) => [t.id, t])), every = teamsOf(snap);
  return (
    <ul className="recs" data-records>
      {cards.map((c) => {
        const t = teams.get(c.teamId), name = by === "brand" ? c.team : c.catName, href = by === "category" ? categoryPath(c.cat) : t ? brandPath(t) : null, own = by === "brand" ? genrankBrand(every.get(c.teamId)?.slug) : null, out = own ?? genrankCategory(c.cat), inside = by === "brand" ? "팀 화면" : "부문 화면";
        const why = [c.trials > 0 && `100번 물으면 ${Math.max(1, Math.round((c.mentions / c.trials) * 100))}번 나옴`, c.asked != null && `질문 ${c.questions}개 중 ${Math.min(c.asked, c.questions)}개에 등장`, !!c.sources && `참고한 사이트 ${c.sources}곳`].filter(Boolean);
        return (
          <li key={c.id}>
            <Face cat={c.cat} />
            <div><b className="rec-name"><a href={out} target="_blank" rel="noopener">{name}</a></b>{href && <Link className="inside" href={href}>{inside}</Link>}
              <p><strong>{c.rank}위</strong> · {moved(c)} · AI {c.aiTotal}곳 중 {c.ai}곳이 언급</p>
              <RankScale rank={c.rank} prev={c.prev} />
              <p className="muted">{why.join(" · ")}</p>
              <From week={snap.week} links={[{ label: own ? `${c.team} GenRank 페이지` : `${c.label} 부문 GenRank 순위`, href: out }]} />
            </div>
            <span className="rec-power"><b>{statsOf(c).base}</b>능력치</span>
          </li>
        );
      })}
    </ul>
  );
}

/** 두 브랜드를 고르는 칸. 자바스크립트 없이도 움직인다. */
export function Picker({ teams, a, b }: { teams: Pick<BrandTeam, "id" | "name">[]; a?: string; b?: string }) {
  const list = [...teams].sort((x, y) => x.name.localeCompare(y.name, "ko"));
  const box = (name: string, value: string | undefined, label: string) => <select name={name} defaultValue={value} aria-label={label}>{list.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>;
  return <form className="picker" action="/versus" data-picker>{box("a", a, "첫 번째 브랜드")}<span aria-hidden>대</span>{box("b", b, "두 번째 브랜드")}<button className="btn">붙여 보기</button></form>;
}
export function Index({ snap }: { snap: Snapshot }) {
  return (
    <div className="index">
      <details><summary>브랜드 {collectable(snap).length}팀 모두 보기</summary><p>{collectable(snap).map((t) => <Link key={t.id} href={brandPath(t)}>{t.name}</Link>)}</p></details>
      <details><summary>부문 {snap.cats.length}개 모두 보기</summary><p>{snap.cats.map((c) => <Link key={c.key} href={categoryPath(c.key)}>{c.name}</Link>)}</p></details>
    </div>
  );
}
