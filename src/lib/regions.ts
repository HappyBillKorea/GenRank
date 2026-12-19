// 단골집 지도용 행정구역(시도·시군구) 목록. 서버·화면 공용, DB·API 접근 없음.
// 자료는 scripts/build-kr-map.mjs 가 만든 src/data/kr-regions.json (출처는 그 파일의 attribution).
// 동(행정동) 자료는 크기가 커서 서버에서만 읽는다 → src/lib/regions-dong.ts
//
// 코드 체계: 시도 2자리, 시군구 5자리, 동 10자리(행정표준코드). 동 코드의 앞 5자리가 시군구, 앞 2자리가 시도다.
import data from "@/data/kr-regions.json";

type Box = [number, number, number, number];
export type Sido = {
  code: string; name: string; /** "서울" */ short: string;
  /** 안쪽의 한 점(이름을 적는 자리) */ c: [number, number];
  /** 가장 넓은 덩어리의 틀 */ box: Box;
  r: number;
  /** 시도 화면에 담을 범위(먼 섬은 뺀 것) */ view: Box;
};
export type Sigungu = { code: string; sido: string; name: string; c: [number, number]; r: number; /** 가장 넓은 덩어리의 틀 */ b: Box };

export const MAP_WIDTH: number = data.width;
export const MAP_HEIGHT: number = data.height;
export const MAP_ATTRIBUTION: string = data.attribution;
export const SIDOS = data.sido as unknown as Sido[];
export const SIGUNGUS = data.sgg as unknown as Sigungu[];
/** 전국의 동(행정동) 수 */
export const DONG_TOTAL: number = data.dongs;

const sidoByCode = new Map(SIDOS.map((s) => [s.code, s]));
const sggByCode = new Map(SIGUNGUS.map((s) => [s.code, s]));

export const findSido = (code: string | null | undefined): Sido | null => (code ? sidoByCode.get(code) ?? null : null);
export const findSigungu = (code: string | null | undefined): Sigungu | null => (code ? sggByCode.get(code) ?? null : null);

/** "서울 강남구" 처럼 짧게 적은 시군구 이름. 시도와 이름이 같은 곳(세종)은 한 번만 적는다. */
export function sigunguLabel(g: Sigungu): string {
  const s = sidoByCode.get(g.sido);
  if (!s) return g.name;
  return s.short === g.name.replace(/시$/, "") ? s.short : `${s.short} ${g.name}`;
}

/** 폼의 선택 상자에 쓰는 가벼운 목록 (시도와 시군구) */
export type RegionChoice = { code: string; name: string; parent: string | null };
export function regionChoices(): RegionChoice[] {
  return [
    ...SIDOS.map((s) => ({ code: s.code, name: s.name, parent: null })),
    ...[...SIGUNGUS].sort((a, b) => a.name.localeCompare(b.name, "ko")).map((g) => ({ code: g.code, name: g.name, parent: g.sido })),
  ];
}
