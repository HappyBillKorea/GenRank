// 단골집 지도용 행정구역 자료를 만든다. (개발할 때만 직접 실행한다. 서버·빌드에서는 돌지 않는다)
//
//   node scripts/build-kr-map.mjs <행정동 경계 GeoJSON 경로> [버전 표기]
//
// 원자료: 통계청 통계지리정보서비스(SGIS, https://sgis.kostat.go.kr)가 공공누리 제1유형으로 개방한 행정동 경계를
// vuski/admdongkor(https://github.com/vuski/admdongkor)가 가공해 CC BY 4.0 으로 배포하는 파일
// (예: ver20261001/HangJeongDong_ver20261001.geojson).
//
// 하는 일
// 1. 행정동을 시군구(sgg)로 묶고, 시도마다 화면에 맞는 정밀도로 선을 줄인다(mapshaper).
// 2. 경위도를 평면 좌표(세로 1000 기준)로 옮겨 SVG 경로 문자열로 만든다.
// 3. src/data/kr-regions.json(시도·시군구 이름과 중심점), kr-sido-paths.json, kr-sgg-paths.json 을 쓴다.
// 4. 동(행정동) 타일을 시군구 화면 크기에 맞춰 줄여 src/data/kr-dong/<시도 코드>.json 으로 쓴다.
//
// 지도는 동 단위 타일까지만 그린다. 가게의 실제 주소는 모르므로 지도 위에 점(핀)을 찍지 않는다.
// 동 코드는 행정표준코드 10자리(adm_cd2)를 쓴다. 앞 2자리가 시도, 앞 5자리가 시군구 코드다.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const input = process.argv[2];
const version = process.argv[3] || (/ver(\d{8})/.exec(input || "")?.[1] ?? "");
if (!input) {
  console.error("사용법: node scripts/build-kr-map.mjs <행정동 GeoJSON> [버전]");
  process.exit(1);
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "src", "data");
const tmp = mkdtempSync(path.join(tmpdir(), "krmap-"));
const ms = (...args) => execFileSync("npx", ["--yes", "mapshaper@0.6.102", ...args], { stdio: ["ignore", "ignore", "inherit"], maxBuffer: 1 << 28 });
const read = (f) => JSON.parse(readFileSync(f, "utf8"));

// ── 평면 좌표: 한국은 좁아서 위도 36도 기준의 단순 등거리 투영으로 충분하다 ──
const LNG0 = 124.55, LNG1 = 131.0, LAT0 = 33.05, LAT1 = 38.65;
const K = Math.cos((36 * Math.PI) / 180);
const S = 1000 / (LAT1 - LAT0);
const WIDTH = Math.round((LNG1 - LNG0) * K * S);
const px = ([lng, lat]) => [(lng - LNG0) * K * S, (LAT1 - lat) * S];
const r1 = (n) => Math.round(n * 10) / 10;

const polysOf = (g) => (!g ? [] : g.type === "Polygon" ? [g.coordinates] : g.coordinates);
function pathOf(geometry) {
  let d = "";
  for (const poly of polysOf(geometry))
    for (const ring of poly) {
      const pts = ring.map(px).filter(([x]) => x >= -5 && x <= WIDTH + 5); // 독도 등 틀 밖의 섬은 그리지 않는다
      if (pts.length < 4) continue;
      let [cx, cy] = [r1(pts[0][0]), r1(pts[0][1])];
      let seg = `M${cx} ${cy}`;
      let n = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const x = r1(pts[i][0]), y = r1(pts[i][1]);
        if (x === cx && y === cy) continue;
        seg += `l${r1(x - cx)} ${r1(y - cy)}`; // 상대 좌표가 더 짧다
        cx = x; cy = y; n++;
      }
      if (n >= 2) d += seg + "z";
    }
  return d;
}
function boxAndArea(geometry) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, area = 0;
  for (const poly of polysOf(geometry))
    poly.forEach((ring, ri) => {
      const pts = ring.map(px).filter(([x]) => x >= -5 && x <= WIDTH + 5);
      let a = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        a += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
        if (ri === 0) { x0 = Math.min(x0, pts[i][0]); y0 = Math.min(y0, pts[i][1]); x1 = Math.max(x1, pts[i][0]); y1 = Math.max(y1, pts[i][1]); }
      }
      area += (ri === 0 ? 1 : -1) * Math.abs(a / 2);
    });
  return { box: [x0, y0, x1, y1].map(r1), area };
}
/** 가장 넓은 덩어리(본토)만의 틀. 확대해 볼 때 먼 섬 때문에 화면이 작아지지 않게 한다. */
function mainBox(geometry) {
  let best = null, bestArea = 0;
  for (const poly of polysOf(geometry)) {
    const g = { type: "Polygon", coordinates: poly };
    const { box, area } = boxAndArea(g);
    if (area > bestArea) { bestArea = area; best = box; }
  }
  return best;
}

const SHORT = {
  서울특별시: "서울", 부산광역시: "부산", 대구광역시: "대구", 인천광역시: "인천", 광주광역시: "광주", 대전광역시: "대전", 울산광역시: "울산",
  세종특별자치시: "세종", 경기도: "경기", 강원특별자치도: "강원", 강원도: "강원", 충청북도: "충북", 충청남도: "충남", 전북특별자치도: "전북", 전라북도: "전북",
  전라남도: "전남", 경상북도: "경북", 경상남도: "경남", 제주특별자치도: "제주", 전남광주통합특별시: "전남광주",
};
const shortOf = (name) => SHORT[name] ?? name.replace(/(특별자치시|특별자치도|통합특별시|특별시|광역시|도)$/, "");
// "수원시장안구" → "수원시 장안구"
const sggLabel = (name) => name.replace(/^(.+?시)(.+[구군])$/, "$1 $2");

// 1) 시군구로 묶기 + 중심점(도형 안쪽의 한 점)
const sggRaw = path.join(tmp, "sgg.geojson");
ms(input, "-dissolve", "sgg", "copy-fields=sido,sidonm,sggnm", "-o", sggRaw);
const centers = path.join(tmp, "centers.geojson");
ms(sggRaw, "-points", "inner", "-o", centers);
const sidoCentersFile = path.join(tmp, "sido-centers.geojson");
ms(sggRaw, "-dissolve", "sido", "copy-fields=sidonm", "-points", "inner", "-o", sidoCentersFile);

// 2) 시도별 폭에 맞춰 선 줄이기 (휴대폰 화면에서 그 시도를 가득 채워 볼 때 1픽셀 안팎)
const raw = read(sggRaw);
const sidoCodes = [...new Set(raw.features.map((f) => f.properties.sido))].sort();
const M_PER_DEG = 111_320;
const sggFeatures = [];
for (const code of sidoCodes) {
  let w0 = Infinity, w1 = -Infinity;
  for (const f of raw.features.filter((x) => x.properties.sido === code))
    for (const poly of polysOf(f.geometry)) for (const [lng] of poly[0]) { w0 = Math.min(w0, lng); w1 = Math.max(w1, lng); }
  const widthM = (w1 - w0) * K * M_PER_DEG;
  const tol = Math.round(Math.min(700, Math.max(110, (widthM / 350) * 1.1)));
  const island = Math.min(14, Math.max(1.5, ((tol * 7) / 1000) ** 2));
  const f = path.join(tmp, `sgg-${code}.geojson`);
  ms(sggRaw, "-filter", `sido=="${code}"`, "-simplify", "dp", `interval=${tol}`, "keep-shapes", "-filter-islands", `min-area=${island}km2`, "-clean", "-o", f, "precision=0.00001");
  sggFeatures.push(...read(f).features);
}
// 전국 화면용 시도 윤곽은 더 성기게
const sidoFile = path.join(tmp, "sido.geojson");
ms(sggRaw, "-dissolve", "sido", "copy-fields=sidonm", "-simplify", "dp", "interval=1300", "keep-shapes", "-filter-islands", "min-area=25km2", "-clean", "-o", sidoFile, "precision=0.00001");

// 3) 좌표 옮기기 + 파일 쓰기
const centerOf = new Map(read(centers).features.map((f) => [f.properties.sgg, px(f.geometry.coordinates).map(r1)]));
const sidoCenterOf = new Map(read(sidoCentersFile).features.map((f) => [f.properties.sido, px(f.geometry.coordinates).map(r1)]));
const sido = read(sidoFile).features
  .map((f) => {
    const { area } = boxAndArea(f.geometry);
    return {
      code: f.properties.sido, name: f.properties.sidonm, short: shortOf(f.properties.sidonm),
      c: sidoCenterOf.get(f.properties.sido), box: mainBox(f.geometry), r: r1(Math.sqrt(area / Math.PI) * 0.35),
      d: pathOf(f.geometry),
    };
  })
  .sort((a, b) => a.code.localeCompare(b.code));
const sgg = sggFeatures
  .map((f) => {
    const { area } = boxAndArea(f.geometry);
    return {
      code: f.properties.sgg, sido: f.properties.sido, name: sggLabel(f.properties.sggnm),
      c: centerOf.get(f.properties.sgg), r: r1(Math.sqrt(area / Math.PI) * 0.42),
      b: mainBox(f.geometry), // 가장 넓은 덩어리의 틀 (이름을 적을 자리가 있는지, 시도 화면에 어디까지 담을지 볼 때 쓴다)
      d: pathOf(f.geometry),
    };
  })
  .sort((a, b) => a.code.localeCompare(b.code));
// 시도 화면에 담을 범위: 그 시도의 시군구를 모두 담되, 혼자서 화면을 크게 넓히는 먼 섬(울릉군 등)은 뺀다.
// (빠진 시군구도 지도 아래 목록에서는 고를 수 있다)
for (const s of sido) {
  const union = (list) => list.reduce((v, g) => [Math.min(v[0], g.b[0]), Math.min(v[1], g.b[1]), Math.max(v[2], g.b[2]), Math.max(v[3], g.b[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  const areaOf = (v) => (v[2] - v[0]) * (v[3] - v[1]);
  let mine = sgg.filter((g) => g.sido === s.code);
  for (;;) {
    if (mine.length < 4) break;
    const all = areaOf(union(mine));
    // 빼면 화면이 35% 넘게 줄고, 그렇게 줄어드는 넓이에 비해 자기 땅은 아주 작은 시군구 = 바다 건너 먼 섬
    const out = mine.find((g) => {
      const rest = areaOf(union(mine.filter((x) => x !== g)));
      return rest < all * 0.65 && areaOf(g.b) < (all - rest) * 0.2;
    });
    if (!out) break;
    mine = mine.filter((g) => g !== out);
  }
  s.view = union(mine).map(r1);
}

const attribution =
  "행정구역 경계: 통계청 통계지리정보서비스(SGIS, 공공누리 제1유형)의 행정동 경계를 vuski/admdongkor 가 가공한 자료(CC BY 4.0)를 줄여서 사용";
mkdirSync(out, { recursive: true });
const strip = ({ d, ...rest }) => { void d; return rest; };
writeFileSync(path.join(out, "kr-regions.json"), JSON.stringify({ attribution, version, width: WIDTH, height: 1000, sido: sido.map(strip), sgg: sgg.map(strip) }));
writeFileSync(path.join(out, "kr-sido-paths.json"), JSON.stringify(Object.fromEntries(sido.map((s) => [s.code, s.d]))));
writeFileSync(path.join(out, "kr-sgg-paths.json"), JSON.stringify(Object.fromEntries(sgg.map((s) => [s.code, s.d]))));
for (const f of ["kr-regions.json", "kr-sido-paths.json", "kr-sgg-paths.json"]) console.log(f, readFileSync(path.join(out, f)).length, "bytes");
console.log(`시도 ${sido.length}개, 시군구 ${sgg.length}개, 화면 ${WIDTH}x1000`);

// 4) 동(행정동) 타일: 시군구 하나를 휴대폰 화면에 가득 채워 볼 때 1픽셀 안팎이 되도록 시군구마다 다른 간격으로 줄인다.
const src = read(input);
const VIEW = 300; // 시군구 화면의 긴 쪽을 이만큼의 점으로 본다
const span = new Map(); // 시군구 코드 → { lng0, lng1, lat0, lat1 }
for (const f of src.features) {
  const s = span.get(f.properties.sgg) ?? { lng0: Infinity, lng1: -Infinity, lat0: Infinity, lat1: -Infinity };
  for (const poly of polysOf(f.geometry))
    for (const [lng, lat] of poly[0]) { s.lng0 = Math.min(s.lng0, lng); s.lng1 = Math.max(s.lng1, lng); s.lat0 = Math.min(s.lat0, lat); s.lat1 = Math.max(s.lat1, lat); }
  span.set(f.properties.sgg, s);
}
const spanM = (code) => { const s = span.get(code); return Math.max((s.lng1 - s.lng0) * K, s.lat1 - s.lat0) * M_PER_DEG; };
for (const f of src.features) {
  if (!f.properties.adm_cd2.startsWith(f.properties.sgg)) throw new Error(`동 코드가 시군구 코드로 시작하지 않는다: ${f.properties.adm_nm}`);
  f.properties = { code: f.properties.adm_cd2, sgg: f.properties.sgg, sido: f.properties.sido, name: f.properties.adm_nm.replace(f.properties.sidonm, "").trim().replace(f.properties.sggnm, "").trim(), tol: Math.round(Math.min(450, Math.max(8, spanM(f.properties.sgg) / VIEW))) };
}
const dongIn = path.join(tmp, "dong-in.geojson");
writeFileSync(dongIn, JSON.stringify(src));
const dongFile = path.join(tmp, "dong.geojson");
ms(dongIn, "-simplify", "dp", "variable", "interval=tol", "keep-shapes", "-clean", "-o", dongFile, "precision=0.000001");
const dongCenters = path.join(tmp, "dong-centers.geojson");
ms(dongFile, "-points", "inner", "-o", dongCenters);
const dongCenterOf = new Map(read(dongCenters).features.map((f) => [f.properties.code, px(f.geometry.coordinates)]));

const ringArea = (pts) => { let a = 0; for (let i = 0; i < pts.length - 1; i++) a += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]; return Math.abs(a / 2); };
const bySido = new Map();
let dongCount = 0;
for (const f of read(dongFile).features) {
  const { code, sgg: sggCode, sido: sidoCode, name } = f.properties;
  const unitSpan = spanM(sggCode) / (M_PER_DEG / S); // 평면 좌표로 본 시군구의 긴 쪽
  const dec = unitSpan < 60 ? 100 : 10; // 좁은 시군구는 소수 둘째 자리까지(줄임 간격보다 거칠게 반올림하지 않는다)
  const rd = (n) => Math.round(n * dec) / dec;
  const minArea = (unitSpan / VIEW * 4) ** 2; // 화면에서 4x4 점보다 작은 섬은 그리지 않는다(가장 넓은 덩어리는 늘 그린다)
  const polys = polysOf(f.geometry)
    .map((poly) => poly.map((ring) => ring.map(px)))
    .map((poly) => ({ poly, area: ringArea(poly[0]) }))
    .sort((a, b) => b.area - a.area)
    .filter((p, i) => i === 0 || p.area >= minArea);
  let d = "";
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  // 가장 넓은 덩어리의 크기: 화면에서 타일 안에 동 이름을 적을 자리가 있는지 볼 때 쓴다
  const mx = polys[0].poly[0].map((p) => p[0]), my = polys[0].poly[0].map((p) => p[1]);
  const size = [rd(Math.max(...mx) - Math.min(...mx)), rd(Math.max(...my) - Math.min(...my))];
  for (const { poly } of polys)
    poly.forEach((pts, ri) => {
      let [cx, cy] = [rd(pts[0][0]), rd(pts[0][1])];
      let seg = `M${cx} ${cy}`;
      let n = 0;
      for (let i = 1; i < pts.length - 1; i++) {
        const x = rd(pts[i][0]), y = rd(pts[i][1]);
        if (x === cx && y === cy) continue;
        seg += `l${rd(x - cx)} ${rd(y - cy)}`;
        cx = x; cy = y; n++;
      }
      if (n < 2) return;
      d += seg + "z";
      if (ri === 0) for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    });
  if (!d) throw new Error(`그릴 수 없는 동: ${name}`);
  const c = dongCenterOf.get(code) ?? [(x0 + x1) / 2, (y0 + y1) / 2];
  const sidoMap = bySido.get(sidoCode) ?? new Map();
  const entry = sidoMap.get(sggCode) ?? { box: [Infinity, Infinity, -Infinity, -Infinity], dongs: [] };
  entry.box = [Math.min(entry.box[0], x0), Math.min(entry.box[1], y0), Math.max(entry.box[2], x1), Math.max(entry.box[3], y1)];
  entry.dongs.push({ code, name, c: [rd(c[0]), rd(c[1])], s: size, d });
  sidoMap.set(sggCode, entry);
  bySido.set(sidoCode, sidoMap);
  dongCount++;
}
const dongOut = path.join(out, "kr-dong");
mkdirSync(dongOut, { recursive: true });
let dongBytes = 0;
for (const [sidoCode, sidoMap] of bySido) {
  const obj = {};
  for (const [sggCode, entry] of [...sidoMap].sort((a, b) => a[0].localeCompare(b[0])))
    obj[sggCode] = { box: entry.box.map((n) => Math.round(n * 100) / 100), dongs: entry.dongs.sort((a, b) => a.code.localeCompare(b.code)) };
  const text = JSON.stringify(obj);
  dongBytes += text.length;
  writeFileSync(path.join(dongOut, `${sidoCode}.json`), text);
}
const codes = [...bySido.keys()].sort();
writeFileSync(
  path.join(dongOut, "index.ts"),
  `// scripts/build-kr-map.mjs 가 만든 파일이다. 직접 고치지 않는다.\n// 동(행정동) 타일은 시도별 파일로 나뉘어 있고, 필요한 시도만 그때 읽는다.\nexport const DONG_FILES: Record<string, () => Promise<{ default: unknown }>> = {\n${codes.map((c) => `  "${c}": () => import("./${c}.json"),`).join("\n")}\n};\n`,
);
// 전국의 동 수를 지역 목록 파일에 적어 둔다 ("전국 ○개 동 가운데 ○곳에 단골집이 찍혔어요"에 쓴다)
const regionsFile = path.join(out, "kr-regions.json");
writeFileSync(regionsFile, JSON.stringify({ ...read(regionsFile), dongs: dongCount }));
console.log(`동 ${dongCount}개, 시도 파일 ${codes.length}개, 합계 ${dongBytes} bytes`);
