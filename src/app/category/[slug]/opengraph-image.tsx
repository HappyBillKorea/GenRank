import { SERVICE_NAME } from "@/config/site";
import { findEntry, getCatalog } from "@/lib/catalog";
import { ogImage, OG_SIZE } from "@/lib/og";

export const alt = "제품군별 구매 후회 위험도";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = findEntry((await getCatalog()).entries, slug);
  const name = entry?.name ?? decodeURIComponent(slug);
  return ogImage({
    eyebrow: SERVICE_NAME,
    title: `${name}, 사도 후회 안 할까?`,
    lines: ["후보마다 AI 추천의 근거를 따져", "후회 위험도와 후회할 장면을 먼저 봐요"],
    foot: "추천한 AI 수 · 내 목적 질문 · 순위 변동 · AI마다 갈림",
  });
}
