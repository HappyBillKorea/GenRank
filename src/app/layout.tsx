import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "@fontsource/black-han-sans/400.css";
import "./globals.css";
import { siteUrl } from "@/config/site";
import { DESCRIPTION, GAME_NAME, PAGE_TITLE as title } from "@/game/config";

// 대표 이미지는 scripts/og.cjs 가 실제 경기 화면을 찍어 만든 정적 그림이다.
const image = { url: "/og.png", width: 1200, height: 630, alt: `${GAME_NAME} 경기 화면`, type: "image/png" };
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title,
  description: DESCRIPTION,
  applicationName: GAME_NAME,
  keywords: ["브랜드 게임", "감독 게임", "카드 수집 게임", "축구 감독 게임", "GenRank"],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: { type: "website", locale: "ko_KR", siteName: GAME_NAME, title, description: DESCRIPTION, url: "/", images: [image] },
  twitter: { card: "summary_large_image", title, description: DESCRIPTION, images: [image] },
  appleWebApp: { capable: true, title: GAME_NAME, statusBarStyle: "black" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0a120e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
