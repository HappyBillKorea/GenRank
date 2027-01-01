import { readFileSync } from "node:fs";
import { join } from "node:path";
import { siteUrl } from "@/config/site";
import { DESCRIPTION, GAME_NAME, PAGE_TITLE } from "@/game/config";
import { OLD_SAVE_KEY, SAVE_KEY, startable } from "@/game/save";
import type { Snapshot } from "@/game/stats";
import { exampleOf, type Example } from "@/game/versus";
import type { Fact } from "@/game/facts";
import { Game } from "@/game/ui/Game";
import type { Board } from "@/game/board";
import { kstDay } from "@/game/save";
import type { First } from "@/game/ui/Landing";
import { asks, board, finds, weekly } from "@/site/data";

/** 검색 엔진이 읽는 구조화 데이터. 실제로 있는 사실만 적는다(평점이나 후기는 없다). */
const jsonLd = () => {
  const url = `${siteUrl()}/`;
  return {
    "@context": "https://schema.org", "@type": ["VideoGame", "WebApplication"], "@id": `${url}#game`,
    name: GAME_NAME, headline: PAGE_TITLE, description: DESCRIPTION, url, image: `${url}og.png`, inLanguage: "ko",
    genre: ["스포츠", "축구 감독 시뮬레이션"], gamePlatform: "웹 브라우저", playMode: "https://schema.org/SinglePlayer",
    applicationCategory: "GameApplication", operatingSystem: "Any", browserRequirements: "JavaScript 필요", isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
    isBasedOn: { "@type": "WebSite", name: "GenRank.com", url: "https://www.genrank.com" },
  };
};

/** 첫 화면에 꼭 필요한 색 · 여백 · 배치. 파일을 못 읽으면 비우고, 꾸밈은 평소처럼 파일로 온다. */
const FIRST_CSS = (() => {
  try {
    return ["tokens", "hero"].map((n) => readFileSync(join(process.cwd(), "src/app/styles", `${n}.css`), "utf8")).join("\n").replace(/<\//g, "<\\/");
  } catch {
    return "";
  }
})();

/** 열 때마다 다른 세 팀을 보여 주되, 서버와 브라우저가 같은 팀을 그리게 서버가 정한다. */
const pickFirst = (facts: Fact[], board: Board | null, example: Example | null, ask: First["ask"], now: number) => ({ facts, board, example, ask, seed: crypto.randomUUID(), now });
const clock = () => Date.now();
/** 고르는 칸에 처음 들어 있는 두 브랜드로 실제 100판을 붙인 결과 */
function pairOf(s: Snapshot): Example | null {
  const of = (name: string) => startable(s).find((t) => t.name === name), a = of("유니클로"), b = of("무신사 스탠다드");
  return a && b ? exampleOf(s, a, b) : null;
}

// 저장해 둔 이번 주 선수 자료만 읽는다. 이 화면은 GenRank 를 부르지 않는다.
export default async function Page() {
  const snapshot = await weekly(), now = clock(), first = pickFirst(await finds(), snapshot && (await board(kstDay(now))), snapshot && pairOf(snapshot), (await asks())["products-fashion-casual"]?.[0] ?? null, now);
  return (
    <>
      {/* 첫 화면에서 가장 큰 그림을 꾸밈 파일보다 먼저 받는다. */}
      <link rel="preload" as="image" href="/art/cover.webp" fetchPriority="high" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd()).replace(/</g, "\\u003c") }} />
      {FIRST_CSS && <style dangerouslySetInnerHTML={{ __html: FIRST_CSS }} />}
      {/* 하던 기록이 있는 기기에서는 처음 온 사람용 첫 화면을 잠깐이라도 보이지 않게 가린다. */}
      <script dangerouslySetInnerHTML={{ __html: `try{if(localStorage.getItem("${SAVE_KEY}")||localStorage.getItem("${OLD_SAVE_KEY}")||/[?&](team|a|go)=/.test(location.search))document.documentElement.dataset.played=""}catch(e){}` }} />
      <Game snapshot={snapshot} first={first} />
    </>
  );
}
