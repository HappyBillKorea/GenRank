import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "@fontsource/black-han-sans/400.css";
import "./globals.css";
import { siteUrl } from "@/config/site";
import { DESCRIPTION, GAME_NAME, TAGLINE } from "@/game/config";

const title = `${GAME_NAME} — ${TAGLINE}`;
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title,
  description: DESCRIPTION,
  applicationName: GAME_NAME,
  keywords: ["브랜드 게임", "감독 게임", "카드 수집 게임", "축구 감독 게임", "GenRank"],
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "ko_KR", siteName: GAME_NAME, title, description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title, description: DESCRIPTION },
  appleWebApp: { capable: true, title: GAME_NAME, statusBarStyle: "default" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0f6538" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
