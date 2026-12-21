"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { checkAdminPassword, createAdminSession, destroyAdminSession, requireAdmin } from "@/lib/auth";
import { fetchCategoryCache, runPrefetchBatch, seedPrefetchTargets, syncCategoryList, syncRegions } from "@/lib/categories";
import { prisma } from "@/lib/db";
import { setDangolHidden } from "@/lib/dangol";
import { GenRankNotFound, GenRankUnavailable } from "@/lib/genrank/client";
import { consumeIpLimit, hasIpQuota } from "@/lib/ratelimit";

export type FormState = { error?: string };

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function genrankMessage(e: unknown): string {
  if (e instanceof GenRankUnavailable)
    return e.reason === "budget" ? "오늘 GenRank 호출 예산(또는 분당 한도)이 부족합니다." : e.reason === "rate_limited" ? "GenRank가 429를 응답했습니다. 재시도하지 않았습니다." : e.reason === "no_key" ? "GENRANK_API_KEY가 설정되지 않았습니다." : `GenRank 호출 실패: ${e.message}`;
  if (e instanceof GenRankNotFound) return "GenRank에서 해당 항목을 찾지 못했습니다.";
  throw e;
}
const notice = (path: string, msg: string) => redirect(`${path}${path.includes("?") ? "&" : "?"}notice=${encodeURIComponent(msg)}`);

// ── 로그인 ──
export async function login(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await hasIpQuota("login_fail"))) return { error: "로그인 시도가 너무 많습니다. 내일 다시 시도해 주세요." };
  if (!process.env.ADMIN_PASSWORD) return { error: "ADMIN_PASSWORD 환경변수가 설정되지 않았습니다." };
  if (!checkAdminPassword(s(fd, "password"))) {
    await consumeIpLimit("login_fail");
    return { error: "비밀번호가 올바르지 않습니다." };
  }
  await createAdminSession();
  redirect("/admin");
}
export async function logout() {
  await destroyAdminSession();
  redirect("/admin/login");
}

// ── 단골집 관리 ──
/** 단골집 항목 숨김/해제. 숨긴 항목은 피드·랭킹·지도·비교 카드에서 빠진다. */
export async function setDangolHiddenAction(fd: FormData) {
  await requireAdmin();
  const id = s(fd, "id");
  if (!(await prisma.dangolShop.findUnique({ where: { id }, select: { id: true } }))) return;
  await setDangolHidden(id, s(fd, "hidden") === "1");
  revalidatePath("/admin/dangol");
  const back = s(fd, "back");
  if (back.startsWith("/admin/dangol")) redirect(back);
}

// ── 운영: 카테고리 순위 자료 수집 ──
export async function adminFetchCategory(fd: FormData) {
  await requireAdmin();
  let msg = "카테고리 순위 자료를 수집했습니다.";
  try {
    await fetchCategoryCache(s(fd, "key"), "admin");
  } catch (e) {
    msg = genrankMessage(e);
  }
  revalidatePath("/admin", "layout");
  notice("/admin/operations", msg);
}
export async function togglePrefetch(fd: FormData) {
  await requireAdmin();
  await prisma.category.update({ where: { key: s(fd, "key") }, data: { prefetch: s(fd, "on") === "1" } });
  revalidatePath("/admin/operations");
}
export async function syncLists() {
  await requireAdmin();
  let msg: string;
  try {
    const c = await syncCategoryList("admin");
    await seedPrefetchTargets();
    const r = await syncRegions("admin");
    msg = `카테고리 ${c}개, 지역 ${r}개를 동기화했습니다.`;
  } catch (e) {
    msg = genrankMessage(e);
  }
  revalidatePath("/admin", "layout");
  notice("/admin/operations", msg);
}

/** 밀린 카테고리(캐시가 없거나 6일 넘은 것)을 지금 수집한다. 몇 분 걸릴 수 있어 응답 뒤에 이어서 실행한다. */
export async function adminRunPrefetch() {
  await requireAdmin();
  if (!process.env.GENRANK_API_KEY) notice("/admin/operations", "GENRANK_API_KEY가 설정되지 않았습니다.");
  after(async () => {
    const log = await runPrefetchBatch({ bucket: "admin", trigger: "admin" }).catch((e) => [`실패: ${(e as Error).message}`]);
    console.log("[prefetch:admin]", log.join(" | "));
  });
  notice("/admin/operations", "수집을 시작했습니다. 카테고리 하나에 20초쯤 걸리니, 2~3분 뒤 이 화면을 새로고침해 결과를 확인해 주세요.");
}
