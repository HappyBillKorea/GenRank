"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { LIMITS } from "@/config/site";
import { BURST_WINDOW_MINUTES } from "@/config/dangol";
import { isKeywordKey, keywordOf } from "@/lib/category-key";
import { resolveKeyword } from "@/lib/categories";
import { cleanShopName } from "@/lib/dangol-core";
import { lookupDangol, type Candidate } from "@/lib/dangol";
import { allowBurst, deviceToken, refundBurst, sweepGuards } from "@/lib/dangol-guard";
import { checkBot, consumeMemoryLimit } from "@/lib/ratelimit";

export type DangolFormState = {
  error?: string;
  /** 이름이 헷갈리는 가게들. 방문자가 고르면 pick 과 함께 다시 보낸다. */
  candidates?: Candidate[];
};

const BURST_MESSAGE = `짧은 시간에 여러 곳을 찍으셨어요. ${BURST_WINDOW_MINUTES}분쯤 뒤에 다시 찍어 주세요.`;

/**
 * 내 단골집 조회. 저장하는 것은 가게 이름·업종·동·조회 횟수뿐이고, 누가 조회했는지는 남기지 않는다.
 * 저장되면 결과 화면으로 보낸다.
 */
export async function lookupMyDangol(_prev: DangolFormState, fd: FormData): Promise<DangolFormState> {
  const rawKey = String(fd.get("categoryKey") ?? "").slice(0, 200);
  const dongCode = String(fd.get("dong") ?? "");
  const pick = fd.get("pick") ? String(fd.get("pick")).slice(0, 120) : null;
  const cleaned = cleanShopName(String(fd.get("name") ?? ""));
  if (!cleaned.ok) return { error: cleaned.error };
  if (!rawKey) return { error: "업종을 선택해 주세요." };
  if (!/^\d{10}$/.test(dongCode)) return { error: "지역을 동까지 선택해 주세요." };
  if (!checkBot(fd.get("token"), fd.get("website"))) return { error: "요청을 확인하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요." };

  // 장난·조작 방지: 기기별 연속 등록 제한 + 접속 주소별 제한(메모리에서만 센다)
  const device = await deviceToken();
  if (!(await consumeMemoryLimit("dangol", LIMITS.ipDangolPerDay))) return { error: "오늘은 여기까지예요. 내일 다시 찍어 주세요." };
  if (device.fresh && !(await consumeMemoryLimit("dangol_new", LIMITS.ipDangolNewPer10Min, BURST_WINDOW_MINUTES * 60 * 1000))) return { error: BURST_MESSAGE };
  // 저장 1곳을 1번으로 센다. 후보만 보여 주고 끝난 요청은 아래에서 되돌리므로, 후보를 고르는 두 번째 요청까지 합쳐 1번이다.
  if (!(await allowBurst(device.token))) return { error: BURST_MESSAGE };

  // 목록에 없는 업종 이름은 저장된 업종 목록에서만 맞춰 본다(GenRank 호출 없음)
  let categoryKey: string | null = rawKey;
  if (isKeywordKey(rawKey)) categoryKey = (await resolveKeyword(keywordOf(rawKey), null)).key;
  else if (!(await prisma.category.findUnique({ where: { key: rawKey }, select: { key: true } }))) categoryKey = null;
  const result = categoryKey
    ? await lookupDangol({ name: cleaned.name, categoryKey, dongCode, pick, device: device.token })
    : ({ kind: "error", message: "업종을 목록에서 골라 주세요." } as const);
  if (result.kind !== "saved") {
    await refundBurst(device.token).catch(() => {});
    return result.kind === "error" ? { error: result.message } : { candidates: result.candidates };
  }
  void sweepGuards().catch(() => {});
  redirect(`/dangol/shop/${result.id}?new=1${result.counted ? "" : "&again=1"}`);
}
