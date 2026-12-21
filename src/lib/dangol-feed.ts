import "server-only";
import { dangolStats, recentDangol } from "@/lib/dangol";
import { statusLabel, type AiStatus } from "@/lib/dangol-core";

/** 피드 한 줄에 필요한 것만 (화면이 주기적으로 받아 간다) */
export type FeedItem = { id: string; name: string; categoryName: string; regionName: string; /** 동 코드(지도에서 방금 찍힌 곳을 표시하는 데 쓴다) */ regionCode: string; lookups: number; lastSeenAt: string; status: AiStatus; statusLabel: string };
export type FeedData = { items: FeedItem[]; shops: number; dongs: number; /** 이 목록을 만든 시각("방금/5분 전"의 기준) */ now: number };

export async function feedItems(take = 12): Promise<FeedData> {
  const [rows, stats] = await Promise.all([recentDangol(take), dangolStats()]);
  return {
    items: rows.map((v) => ({ id: v.id, name: v.name, categoryName: v.categoryName, regionName: v.regionName, regionCode: v.regionCode, lookups: v.lookups, lastSeenAt: v.lastSeenAt, status: v.status, statusLabel: statusLabel(v) })),
    shops: stats.shops,
    dongs: stats.dongs,
    now: Date.now(),
  };
}
