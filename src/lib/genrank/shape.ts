import "server-only";
import { prisma } from "@/lib/db";

// GenRank 가게 개요(GET /entities/{id}/overview)의 "실제 응답"에 어떤 필드가 오는지 적어 둔다.
// 값은 적지 않는다. 필드 이름과, 가게 설명(entity.description)이 채워져 왔는지의 건수만 남긴다.
// 문서에는 description 이 "문자열 또는 null"로 적혀 있어서, 실제로 채워져 오는지는 받아 봐야 안다.
// 기록은 app_state("overview_shape")에 쌓이고, 관리자 화면(전환·운영)과 서버 로그에서 볼 수 있다.

const KEY = "overview_shape";
export type OverviewShape = {
  /** 확인한 응답 수 */
  checked: number;
  /** 그중 entity.description 이 빈 값이 아닌 문자열로 온 수 */
  withDescription: number;
  /** 응답 맨 위의 필드 이름들 */
  top: string[];
  /** entity 안의 필드 이름들 */
  entity: string[];
  lastAt: string;
};

const keysOf = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v as object) : []);
const merge = (a: string[], b: string[]) => [...new Set([...a, ...b])].sort();

/** 개요 응답 하나의 모양을 기록한다. 실패해도 본 흐름에는 영향을 주지 않는다. */
export async function noteOverviewShape(raw: unknown): Promise<void> {
  try {
    const top = keysOf(raw);
    if (top.length === 0) return;
    const ent = (raw as { entity?: unknown }).entity;
    const desc = (ent as { description?: unknown } | undefined)?.description;
    const has = typeof desc === "string" && desc.trim() !== "";
    const prev = ((await prisma.appState.findUnique({ where: { key: KEY } }))?.value ?? null) as OverviewShape | null;
    const next: OverviewShape = {
      checked: (prev?.checked ?? 0) + 1,
      withDescription: (prev?.withDescription ?? 0) + (has ? 1 : 0),
      top: merge(prev?.top ?? [], top),
      entity: merge(prev?.entity ?? [], keysOf(ent)),
      lastAt: new Date().toISOString(),
    };
    await prisma.appState.upsert({ where: { key: KEY }, create: { key: KEY, value: next }, update: { value: next } });
    console.info(`[genrank] overview 응답 필드 확인 ${next.checked}건째: description=${desc == null ? "null" : typeof desc === "string" ? `문자열(${desc.length}자)` : typeof desc} · entity=[${keysOf(ent).join(",")}] · top=[${top.join(",")}]`);
  } catch {
    /* 기록 실패는 무시한다 */
  }
}

export async function getOverviewShape(): Promise<OverviewShape | null> {
  return ((await prisma.appState.findUnique({ where: { key: KEY } }))?.value ?? null) as OverviewShape | null;
}
