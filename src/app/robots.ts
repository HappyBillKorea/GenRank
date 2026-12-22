import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";

// 검색 노출: 모든 화면을 연다. 브라우저용 내부 요청 주소(/api/)만 뺀다.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }], sitemap: `${siteUrl()}/sitemap.xml` };
}
