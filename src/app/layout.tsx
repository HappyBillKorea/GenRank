import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { SITE } from "@/config/site";

export const metadata: Metadata = {
  title: { default: `${SITE.name} — AI가 추천하는 가게에 우리 가게가 있을까?`, template: `%s | ${SITE.name}` },
  description: "AI에게 추천을 물으면, 사장님 가게 대신 다른 가게 이름이 나옵니다. AI가 추천하는 가게들 사이에 우리 가게가 있는지 무료로 확인해 보세요.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#faf8f5" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
