import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { siteUrl } from "@/config/site";
import { categoryPath, getCatalog } from "@/lib/catalog";

// 제품군마다 따로 열리는 주소를 모두 싣는다(저장해 둔 GenRank 제품군 목록 기준).
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = siteUrl();
  const catalog = await getCatalog();
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/how`, changeFrequency: "monthly", priority: 0.5 },
    ...catalog.entries.map((e) => ({ url: `${base}${categoryPath(e)}`, lastModified: catalog.fetchedAt ? new Date(catalog.fetchedAt) : now, changeFrequency: "weekly" as const, priority: 0.7 })),
  ];
}
