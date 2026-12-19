import "server-only";
import { DONG_FILES } from "@/data/kr-dong";
import { findSido, findSigungu, sigunguLabel, type Sido, type Sigungu } from "@/lib/regions";

// 동(행정동) 타일 자료. 시도별 파일(src/data/kr-dong/<시도 코드>.json)을 필요할 때만 읽는다.
// 좌표는 전국 지도와 같은 평면 좌표다. 타일은 동의 경계일 뿐, 가게의 위치가 아니다.

export type DongTile = {
  /** 행정표준코드 10자리 */
  code: string;
  name: string;
  /** 타일 안쪽의 한 점(이름을 적는 자리) */
  c: [number, number];
  /** 가장 넓은 덩어리의 가로·세로 크기 */
  s: [number, number];
  /** SVG 경로 */
  d: string;
};
export type SigunguTiles = { box: [number, number, number, number]; dongs: DongTile[] };

const loaded = new Map<string, Promise<Record<string, SigunguTiles>>>();
function loadSido(sido: string): Promise<Record<string, SigunguTiles>> | null {
  const load = DONG_FILES[sido];
  if (!load) return null;
  let p = loaded.get(sido);
  if (!p) {
    p = load().then((m) => m.default as Record<string, SigunguTiles>);
    loaded.set(sido, p);
  }
  return p;
}

/** 시군구 하나의 동 타일 전부. 모르는 코드는 null */
export async function sigunguTiles(sggCode: string): Promise<SigunguTiles | null> {
  if (!/^\d{5}$/.test(sggCode)) return null;
  const file = await loadSido(sggCode.slice(0, 2));
  return file?.[sggCode] ?? null;
}

/** 폼의 "동" 선택 상자에 쓰는 목록 (이름순) */
export async function dongChoices(sggCode: string): Promise<{ code: string; name: string }[]> {
  const tiles = await sigunguTiles(sggCode);
  return (tiles?.dongs ?? []).map((d) => ({ code: d.code, name: d.name })).sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
}

export type DongRef = { code: string; name: string; sigungu: Sigungu; sido: Sido; /** "서울 강남구 역삼1동" */ label: string };

/** 동 코드를 푼다. 모르는 코드는 null */
export async function findDong(code: string | null | undefined): Promise<DongRef | null> {
  if (!code || !/^\d{10}$/.test(code)) return null;
  const sigungu = findSigungu(code.slice(0, 5));
  const sido = findSido(code.slice(0, 2));
  if (!sigungu || !sido) return null;
  const tile = (await sigunguTiles(sigungu.code))?.dongs.find((d) => d.code === code);
  return tile ? { code, name: tile.name, sigungu, sido, label: `${sigunguLabel(sigungu)} ${tile.name}` } : null;
}
