import "server-only";
import sidoPaths from "@/data/kr-sido-paths.json";
import sggPaths from "@/data/kr-sgg-paths.json";
import { countsBySido, countsBySigungu, dongGroups } from "@/lib/dangol";
import { MAP_HEIGHT, MAP_WIDTH, SIDOS, SIGUNGUS, type Sido, type Sigungu } from "@/lib/regions";
import { sigunguTiles } from "@/lib/regions-dong";
import type { DongTileData, MapTile } from "@/components/dangol/TileMap";

// 지도 화면에 넘길 타일을 만든다: 행정구역 경계(정적 자료) + 찍힌 단골집 수(DB). GenRank 호출 0건.
// categoryKey 를 주면 그 음식 종류의 단골집만 센다(지도의 음식 종류 고르기).

type Box = [number, number, number, number];

/** 전국: 시도 타일 */
export async function nationTiles(categoryKey?: string | null): Promise<{ box: Box; tiles: MapTile[] }> {
  const counts = await countsBySido(categoryKey);
  const paths = sidoPaths as Record<string, string>;
  // 지도 틀에서 바다뿐인 가장자리는 잘라 낸다
  const box = SIDOS.reduce<Box>((v, s) => [Math.min(v[0], s.box[0]), Math.min(v[1], s.box[1]), Math.max(v[2], s.box[2]), Math.max(v[3], s.box[3])], [MAP_WIDTH, MAP_HEIGHT, 0, 0]);
  return {
    box,
    tiles: SIDOS.map((s) => ({ code: s.code, name: s.short, d: paths[s.code] ?? "", c: s.c, s: [s.box[2] - s.box[0], s.box[3] - s.box[1]] as [number, number], count: counts.get(s.code) ?? 0 })).filter((t) => t.d),
  };
}

/** 시도: 시군구 타일 */
export async function sidoTiles(sido: Sido, categoryKey?: string | null): Promise<{ box: Box; tiles: MapTile[] }> {
  const counts = await countsBySigungu(sido.code, categoryKey);
  const paths = sggPaths as Record<string, string>;
  return {
    box: sido.view,
    tiles: SIGUNGUS.filter((g) => g.sido === sido.code)
      .map((g) => ({ code: g.code, name: g.name, d: paths[g.code] ?? "", c: g.c, s: [g.b[2] - g.b[0], g.b[3] - g.b[1]] as [number, number], count: counts.get(g.code) ?? 0 }))
      .filter((t) => t.d),
  };
}

/** 시군구: 동 타일 + 동별 단골집 목록 */
export async function sigunguDongTiles(sgg: Sigungu, categoryKey?: string | null): Promise<{ box: Box; tiles: DongTileData[]; weekStart: string | null; shops: number } | null> {
  const [geo, data] = await Promise.all([sigunguTiles(sgg.code), dongGroups(sgg.code, categoryKey)]);
  if (!geo) return null;
  let shops = 0;
  const tiles = geo.dongs.map((d) => {
    const g = data.groups[d.code];
    shops += g?.count ?? 0;
    return {
      code: d.code, name: d.name, d: d.d, c: d.c, s: d.s, count: g?.count ?? 0, ranked: g?.ranked ?? false,
      shops: (g?.shops ?? []).map((v) => ({ id: v.id, name: v.name, categoryName: v.categoryName, status: v.status, rank: v.rank, rankCategory: v.rankCategory, lookups: v.lookups })),
    };
  });
  return { box: geo.box, tiles, weekStart: data.weekStart, shops };
}
