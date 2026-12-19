import type { Metadata, Viewport } from "next";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";
import { MAIN_NAME, SITE } from "@/config/site";

// 메인은 단골집 지도다. 사장님용 화면들은 저마다 제목을 따로 적는다.
export const metadata: Metadata = {
  title: { default: `${MAIN_NAME} — AI는 내 단골집을 알까?`, template: `%s | ${SITE.name}` },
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
