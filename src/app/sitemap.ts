import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";
import { brandPath, categoryPath, questionPath, versusPath } from "@/game/links";
import { collectable, startable } from "@/game/save";
import { asks, weekly } from "@/site/data";

// 브랜드 · 부문 · 대표 맞대결까지 모두 알린다. 새 측정 주가 나오면 고친 날짜가 바뀐다.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const s = await weekly();
  // 자료를 못 읽은 순간에 짧은 목록을 주면 검색 엔진이 나머지 화면이 없어진 줄 안다. 오류로 알려 다음에 다시 읽게 한다.
  if (!s) throw new Error("이번 주 자료를 읽지 못해 sitemap 을 만들지 않음");
  const at = s.fetchedAt, page = (path: string, priority: number) => ({ url: siteUrl() + path, lastModified: at, changeFrequency: "weekly" as const, priority });
  const pairs = s ? startable(s).flatMap((a, i, all) => all.slice(i + 1).map((b) => (a.id < b.id ? versusPath(a, b) : versusPath(b, a)))) : [];
  const known = new Set(s?.cats.map((c) => c.key)), slugs = s ? [...new Set(Object.entries(await asks()).flatMap(([k, l]) => (known.has(k) ? l.map(([x]) => x) : [])))].sort() : [];
  return [
    page("/", 1), page("/today", 0.9), page("/versus", 0.9), page("/finds", 0.9), page("/split", 0.9),
    ...(s ? [...collectable(s).map((t) => page(brandPath(t), 0.7)), ...s.cats.map((c) => page(categoryPath(c.key), 0.7)), ...slugs.map((x) => page(questionPath(x), 0.5)), ...pairs.map((p) => page(p, 0.5))] : []),
    { url: `${siteUrl()}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
