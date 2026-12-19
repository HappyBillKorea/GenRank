// scripts/build-kr-map.mjs 가 만든 파일이다. 직접 고치지 않는다.
// 동(행정동) 타일은 시도별 파일로 나뉘어 있고, 필요한 시도만 그때 읽는다.
export const DONG_FILES: Record<string, () => Promise<{ default: unknown }>> = {
  "11": () => import("./11.json"),
  "12": () => import("./12.json"),
  "26": () => import("./26.json"),
  "27": () => import("./27.json"),
  "28": () => import("./28.json"),
  "30": () => import("./30.json"),
  "31": () => import("./31.json"),
  "36": () => import("./36.json"),
  "41": () => import("./41.json"),
  "43": () => import("./43.json"),
  "44": () => import("./44.json"),
  "47": () => import("./47.json"),
  "48": () => import("./48.json"),
  "50": () => import("./50.json"),
  "51": () => import("./51.json"),
  "52": () => import("./52.json"),
};
