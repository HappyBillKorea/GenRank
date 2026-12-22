import type { MetadataRoute } from "next";
import { SERVICE_NAME } from "@/config/site";

// 안드로이드 크롬에서 홈 화면에 추가하면 쇼핑 앱의 '공유' 목록에 이 서비스가 나온다(share_target).
// 안드로이드는 링크를 url 이 아니라 text 에 넣어 보내는 일이 많아서 /add 에서 세 값을 모두 읽는다.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SERVICE_NAME,
    short_name: "구매 후회 방지",
    description: "제품 링크를 넣으면 사기 전에 후회 위험도를 보여 드려요.",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f2f0ea",
    theme_color: "#f2f0ea",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: { action: "/add", method: "GET", params: { title: "title", text: "text", url: "url" } },
  };
}
