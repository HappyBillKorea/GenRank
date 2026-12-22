import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { HEADLINE, SERVICE_NAME, siteUrl } from "@/config/site";

const description =
  "큰돈 쓰는 구매 전날 밤, 고민 중인 제품을 넣으면 AI 추천의 근거가 얼마나 단단한지 GenRank.com 측정 자료로 따져 후회 위험도와 후회할 수 있는 장면을 보여 드려요.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${SERVICE_NAME} — ${HEADLINE}`, template: `%s | ${SERVICE_NAME}` },
  description,
  applicationName: SERVICE_NAME,
  openGraph: { type: "website", locale: "ko_KR", siteName: SERVICE_NAME, title: SERVICE_NAME, description },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f2f0ea" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
