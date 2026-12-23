import { connection } from "next/server";
import { siteUrl } from "@/config/site";
import { DESCRIPTION, GAME_NAME, PAGE_TITLE } from "@/game/config";
import { readSnapshot } from "@/game/server";
import { Game } from "@/game/ui/Game";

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

// 저장해 둔 이번 주 선수 자료만 읽는다. 이 화면은 GenRank 를 부르지 않는다.
export default async function Page() {
  await connection();
  const snapshot = await readSnapshot().catch((e: Error) => {
    console.error(`[game] 선수 자료를 읽지 못함: ${e.message}`);
    return null;
  });
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd()).replace(/</g, "\\u003c") }} />
      <Game snapshot={snapshot} />
    </>
  );
}
