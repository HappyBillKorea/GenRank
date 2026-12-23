import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { cachedGet, readLatestRun, type LatestRun } from "@/lib/genrank/cache";
import { waitForMinuteWindow } from "@/lib/genrank/budget";
import { MatrixResponse, RankingsResponse } from "@/lib/genrank/schemas";
import { POOL_PER_CATEGORY, positionOf, SQUAD_CATEGORIES, TRACK_PER_CATEGORY, type Pos } from "./config";
import type { Snapshot } from "./stats";

// 게임 화면은 app_state 의 game_snapshot 한 줄만 읽는다. GenRank 를 부르는 것은 refreshGame(주간 갱신)뿐이다.
const KEY = "game_snapshot";
type Rankings = z.infer<typeof RankingsResponse>;
type Matrix = z.infer<typeof MatrixResponse>;
type Cat = Snapshot["cats"][number];

export function buildCategory(key: string, r: Rankings, m: Matrix): Cat | null {
  const scored = new Set(m.surfaces.filter((s) => (s.role ?? "scored") === "scored").map((s) => s.model_id));
  if (scored.size === 0 || !r.category?.name_ko) return null;
  const ai = new Map(m.rows.map((x) => [x.id, x.cells.filter((c) => scored.has(c.model_id) && (c.mentions ?? 0) > 0).length]));
  const rows = r.rankings
    .slice()
    .sort((a, b) => a.rank - b.rank)
    // 언급 수를 받지 못한 브랜드는 체력을 지어낼 수 없으므로 선수로 쓰지 않는다.
    .filter((x) => ai.has(x.id))
    .map((x): Cat["rows"][number] => [x.id, x.name, x.rank, x.previous_rank ?? null, ai.get(x.id)!]);
  return rows.length >= POOL_PER_CATEGORY ? { key, name: r.category.name_ko, aiTotal: scored.size, rows } : null;
}

async function load(): Promise<Snapshot | null> {
  const row = await prisma.appState.findUnique({ where: { key: KEY } });
  return (row?.value ?? null) as Snapshot | null;
}

/** 화면용: 저장해 둔 자료만 읽는다. 없으면 null(가짜 브랜드를 만들지 않는다). */
export async function readSnapshot(): Promise<Snapshot | null> {
  const [s, run] = await Promise.all([load(), readLatestRun()]);
  return s && { ...s, stale: !!run?.week && run.week > s.week };
}

const playable = (cats: Cat[]) => {
  const n = (p: Pos) => cats.filter((c) => positionOf(c.key) === p).length;
  return n("FW") >= 1 && n("MF") >= 1 && n("DF") >= 1 && n("GK") >= 1;
};

/** 주간 갱신. 카테고리마다 순위 1건 · AI 언급 수 1건. 이번 주 저장본이 있으면 부르지 않는다. */
export async function refreshGame(run: LatestRun | null): Promise<string> {
  const limit = String(TRACK_PER_CATEGORY);
  const cats: Cat[] = [];
  const weeks: string[] = [];
  let waiting = 0;
  let failed = 0; // 연속 실패. 3번이면 API 가 멈춘 것으로 보고 이번 회차에는 더 부르지 않는다(3시간 뒤 다시 확인).
  for (const key of SQUAD_CATEGORIES) {
    const get = async (what: "rankings" | "matrix") => {
      const path = `/categories/${key}/${what}`;
      const o = { bucket: "batch" as const, purpose: `game-${what}`, run };
      const saved = await cachedGet(path, { limit }, { ...o, allowFetch: false });
      if (saved.kind === "not_found" || (saved.kind === "ok" && !saved.stale)) return saved;
      if (failed >= 3 || !(await waitForMinuteWindow(1))) return saved;
      const got = await cachedGet(path, { limit }, { ...o, allowFetch: true });
      failed = got.kind === "missing" || (got.kind === "ok" && got.stale) ? failed + 1 : 0;
      return got;
    };
    const [rk, mx] = [await get("rankings"), await get("matrix")];
    if (rk.kind === "not_found" || mx.kind === "not_found") continue; // GenRank 에서 없어진 카테고리
    if (rk.kind !== "ok" || mx.kind !== "ok" || rk.stale || mx.stale) {
      waiting += 1;
      continue;
    }
    const r = RankingsResponse.safeParse(rk.body), m = MatrixResponse.safeParse(mx.body);
    const cat = r.success && m.success ? buildCategory(key, r.data, m.data) : null;
    if (!cat || !r.data?.week_start) continue;
    cats.push(cat);
    weeks.push(r.data.week_start);
  }
  const old = await load();
  const week = weeks.sort().at(-1);
  // 한 주의 자료가 모두 모였을 때만 바꾼다. 갱신 도중이나 API 장애 때는 지난 자료로 계속 플레이한다.
  // 처음(저장본 없음)에는 네 포지션이 갖춰지면 열고, 같은 주라면 카테고리가 늘어날 때마다 바꾼다.
  const better = !!week && playable(cats) && (waiting === 0 || !old || (old.week === week && cats.length > old.cats.length));
  if (better) {
    const value: Snapshot = { week, fetchedAt: new Date().toISOString(), stale: false, cats };
    await prisma.appState.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
  }
  return `선수단 ${cats.length}/${SQUAD_CATEGORIES.length} 카테고리 · ${week ?? "?"} 주${waiting ? ` · 못 받음 ${waiting}` : ""}${better ? " · 저장" : ""}`;
}
