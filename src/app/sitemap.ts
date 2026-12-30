import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";
import { brandPath, categoryPath, versusPath } from "@/game/links";
import { collectable, startable } from "@/game/save";
import { weekly } from "@/site/data";

// 브랜드 · 부문 · 대표 맞대결까지 모두 알린다. 새 측정 주가 나오면 고친 날짜가 바뀐다.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const s = await weekly(), at = s?.fetchedAt, page = (path: string, priority: number) => ({ url: siteUrl() + path, lastModified: at, changeFrequency: "weekly" as const, priority });
  const pairs = s ? startable(s).flatMap((a, i, all) => all.slice(i + 1).map((b) => (a.id < b.id ? versusPath(a, b) : versusPath(b, a)))) : [];
  return [
    page("/", 1), page("/versus", 0.9), page("/finds", 0.9), page("/split", 0.9),
    ...(s ? [...collectable(s).map((t) => page(brandPath(t), 0.7)), ...s.cats.map((c) => page(categoryPath(c.key), 0.7)), ...pairs.map((p) => page(p, 0.5))] : []),
    { url: `${siteUrl()}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
