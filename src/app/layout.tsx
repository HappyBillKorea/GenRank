import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { MAIN_NAME } from "@/config/site";

export const metadata: Metadata = {
  title: { default: `${MAIN_NAME} — AI는 내 단골집을 알까?`, template: `%s | ${MAIN_NAME}` },
  description: "내 단골집 이름을 넣으면 AI가 아는 집인지 바로 알려 드려요. 다른 사람들 단골집과, 단골집이 모여 있는 동네도 지도로 구경해 보세요.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#faf8f5" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className="h-full antialiased" data-scroll-behavior="smooth">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
