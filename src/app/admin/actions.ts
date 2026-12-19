"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { FormState } from "@/app/actions";
import { LEAD_STATUS, PROSPECT_STATUS } from "@/config/labels";
import { checkAdminPassword, createAdminSession, destroyAdminSession, requireAdmin } from "@/lib/auth";
import { fetchCategoryCache, runPrefetchBatch, seedPrefetchTargets, syncCategoryList, syncRegions } from "@/lib/categories";
import { prisma } from "@/lib/db";
import { getDangol, setDangolHidden } from "@/lib/dangol";
import { statusLabel } from "@/lib/dangol-core";
import { createDiagnosis, runDetail } from "@/lib/diagnosis";
import { DraftContentSchema } from "@/lib/draft-schema";
import { createBusiness, updateBusiness } from "@/lib/drafts";
import { GenRankNotFound, GenRankUnavailable } from "@/lib/genrank/client";
import { consumeIpLimit, hasIpQuota } from "@/lib/ratelimit";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const orNull = (v: string) => (v === "" ? null : v);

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

// ── B1. 영업 대상 ──
const ProspectInput = z.object({
  name: z.string().min(1, "상호를 입력해 주세요.").max(60),
  categoryKey: z.string().max(200).nullable(),
  region: z.string().max(40).nullable(),
  address: z.string().max(200).nullable(),
  phone: z.string().max(40).nullable(),
  sourceUrl: z.string().max(500).nullable(),
  hasHomepage: z.boolean(),
  permissionGranted: z.boolean(),
  permissionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  status: z.string().refine((v) => v in PROSPECT_STATUS),
  memo: z.string().max(2000).nullable(),
});

/** 상태 변경에 따르는 규칙: 허락 없이는 전달 불가, 삭제 요청이면 시안 비공개. */
async function applyProspectRules(id: string) {
  const p = await prisma.prospect.findUnique({ where: { id } });
  if (p?.status === "delete_requested" && p.businessId) await prisma.business.update({ where: { id: p.businessId }, data: { status: "deleted" } });
}

export async function saveProspect(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = s(fd, "id");
  const parsed = ProspectInput.safeParse({
    name: s(fd, "name"), categoryKey: orNull(s(fd, "categoryKey")), region: orNull(s(fd, "region")), address: orNull(s(fd, "address")),
    phone: orNull(s(fd, "phone")), sourceUrl: orNull(s(fd, "sourceUrl")), hasHomepage: fd.get("hasHomepage") === "on",
    permissionGranted: fd.get("permissionGranted") === "on", permissionDate: orNull(s(fd, "permissionDate")),
    status: s(fd, "status") || "candidate", memo: orNull(s(fd, "memo")),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "입력값을 확인해 주세요." };
  const v = parsed.data;
  if (v.status === "permitted") v.permissionGranted = true;
  if (["delivered", "viewed"].includes(v.status) && !v.permissionGranted) return { error: "허락을 받은 뒤에만 ‘시안 전달함’으로 바꿀 수 있습니다. 허락 여부와 날짜를 먼저 기록해 주세요." };
  const data = {
    ...v,
    permissionDate: v.permissionGranted ? new Date((v.permissionDate ?? new Date().toISOString().slice(0, 10)) + "T00:00:00Z") : null,
  };
  if (id) {
    await prisma.prospect.update({ where: { id }, data });
    await applyProspectRules(id);
    revalidatePath("/admin", "layout");
    return { ok: true };
  }
  const created = await prisma.prospect.create({ data });
  revalidatePath("/admin", "layout");
  return { ok: true, redirectTo: `/admin/prospects/${created.id}` };
}

export async function setProspectStatus(fd: FormData) {
  await requireAdmin();
  const id = s(fd, "id"), status = s(fd, "status");
  if (!(status in PROSPECT_STATUS)) return;
  const p = await prisma.prospect.findUnique({ where: { id } });
  if (!p) return;
  if (["delivered", "viewed"].includes(status) && !p.permissionGranted) notice("/admin", `‘${p.name}’: 허락을 받은 뒤에만 시안을 전달할 수 있습니다.`);
  await prisma.prospect.update({
    where: { id },
    data: { status, ...(status === "permitted" && !p.permissionGranted ? { permissionGranted: true, permissionDate: new Date() } : {}) },
  });
  await applyProspectRules(id);
  revalidatePath("/admin", "layout");
}

/** 영업 대상 기록 삭제(개인정보 삭제 요청 처리). 연결된 시안은 비공개로 바꾼다. */
export async function deleteProspect(fd: FormData) {
  await requireAdmin();
  const p = await prisma.prospect.findUnique({ where: { id: s(fd, "id") } });
  if (p?.businessId) await prisma.business.update({ where: { id: p.businessId }, data: { status: "deleted" } });
  if (p) await prisma.prospect.delete({ where: { id: p.id } });
  redirect("/admin");
}

// ── B2. 진단 수집·시안 제작 ──
export async function adminFetchCategory(fd: FormData) {
  await requireAdmin();
  const key = s(fd, "key"), back = s(fd, "back") || "/admin/operations";
  let msg = "업종 데이터를 수집했습니다.";
  try {
    await fetchCategoryCache(key, "admin");
  } catch (e) {
    msg = genrankMessage(e);
  }
  revalidatePath("/admin", "layout");
  notice(back, msg);
}

export async function adminRunDiagnosis(fd: FormData) {
  await requireAdmin();
  const p = await prisma.prospect.findUnique({ where: { id: s(fd, "prospectId") } });
  if (!p) return;
  const back = `/admin/prospects/${p.id}`;
  if (!p.categoryKey) notice(back, "먼저 업종을 선택해 저장해 주세요.");
  if (p.name.trim().length < 2) notice(back, "상호가 너무 짧아 조회할 수 없습니다.");
  const d = await createDiagnosis({ name: p.name, categoryKey: p.categoryKey!, region: p.region, bucket: "admin" });
  if (!d) notice(back, "업종 데이터를 찾을 수 없습니다. 전환·운영에서 카테고리 목록을 동기화해 주세요.");
  if (p.businessId) await prisma.diagnosis.update({ where: { id: d!.id }, data: { businessId: p.businessId } });
  const outcome = await runDetail(d!.id, "admin");
  revalidatePath(back);
  notice(back, outcome === "done" ? "업체 조회를 마쳤습니다." : "GenRank 호출 예산이 부족해 업체 조회를 하지 못했습니다. 캐시 기반 결과만 표시합니다.");
}

/** 관리자 시안 저장: prospectId 가 있으면 새 시안 생성, businessId 가 있으면 수정. */
export async function adminSaveDraft(ctx: { prospectId?: string; businessId?: string }, payload: unknown): Promise<FormState> {
  await requireAdmin();
  const parsed = DraftContentSchema.safeParse(payload);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "입력값을 확인해 주세요." };
  if (ctx.businessId) {
    await updateBusiness(ctx.businessId, parsed.data);
    revalidatePath("/admin", "layout");
    return { ok: true };
  }
  const b = await createBusiness(parsed.data, "admin");
  if (ctx.prospectId) {
    const p = await prisma.prospect.update({ where: { id: ctx.prospectId }, data: { businessId: b.id } });
    // 이 대상에 대해 미리 돌려 둔 진단을 시안에 연결한다.
    if (p.categoryKey) {
      const d = await prisma.diagnosis.findFirst({ where: { searchName: p.name, categoryKey: p.categoryKey, businessId: null }, orderBy: { createdAt: "desc" } });
      if (d) await prisma.diagnosis.update({ where: { id: d.id }, data: { businessId: b.id } });
    }
  }
  revalidatePath("/admin", "layout");
  return { ok: true, redirectTo: `/admin/drafts/${b.id}` };
}

/** 시안 상태: draft(시안) / published(홈페이지 전환) / deleted(비공개) */
export async function setBusinessStatus(fd: FormData) {
  await requireAdmin();
  const id = s(fd, "id"), status = s(fd, "status"), back = s(fd, "back") || `/admin/drafts/${id}`;
  if (!["draft", "published", "deleted"].includes(status)) return;
  await prisma.business.update({ where: { id }, data: { status } });
  revalidatePath("/admin", "layout");
  notice(back, status === "published" ? "홈페이지로 전환했습니다. (점검·가격 블록 제거, 검색 노출 허용)" : status === "deleted" ? "시안을 비공개 처리했습니다." : "시안 상태로 되돌렸습니다.");
}

export async function setBusinessSlug(fd: FormData) {
  await requireAdmin();
  const id = s(fd, "id"), slug = s(fd, "slug").toLowerCase(), back = `/admin/drafts/${id}`;
  if (!/^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/.test(slug)) notice(back, "주소는 영문 소문자·숫자·하이픈 3~50자로 입력해 주세요.");
  const taken = await prisma.business.findUnique({ where: { slug } });
  if (taken && taken.id !== id) notice(back, "이미 사용 중인 주소입니다.");
  await prisma.business.update({ where: { id }, data: { slug } });
  revalidatePath("/admin", "layout");
  notice(back, "주소를 변경했습니다. 이전 링크는 더 이상 열리지 않습니다.");
}

// ── B3. 신청·리드 ──
export async function setLeadStatus(fd: FormData) {
  await requireAdmin();
  const status = s(fd, "status");
  if (!(status in LEAD_STATUS)) return;
  await prisma.lead.update({ where: { id: s(fd, "id") }, data: { status } });
  revalidatePath("/admin/leads");
}
export async function setApplicationStatus(fd: FormData) {
  await requireAdmin();
  const id = s(fd, "id"), status = s(fd, "status");
  if (!(status in LEAD_STATUS)) return;
  await prisma.application.update({ where: { id }, data: { status } });
  await prisma.lead.updateMany({ where: { type: "application", refId: id }, data: { status } });
  revalidatePath("/admin", "layout");
}

// ── B4. 운영 ──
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
    await seedPrefetchTargets("admin");
    const r = await syncRegions("admin");
    msg = `카테고리 ${c}개, 지역 ${r}개를 동기화했습니다.`;
  } catch (e) {
    msg = genrankMessage(e);
  }
  revalidatePath("/admin", "layout");
  notice("/admin/operations", msg);
}

/** 밀린 업종(캐시가 없거나 6일 넘은 것)을 지금 수집한다. 몇 분 걸리므로 응답 뒤에 이어서 실행한다. */
export async function adminRunPrefetch() {
  await requireAdmin();
  if (!process.env.GENRANK_API_KEY) notice("/admin/operations", "GENRANK_API_KEY가 설정되지 않았습니다.");
  after(async () => {
    const log = await runPrefetchBatch({ bucket: "admin", trigger: "admin" }).catch((e) => [`실패: ${(e as Error).message}`]);
    console.log("[prefetch:admin]", log.join(" | "));
  });
  notice("/admin/operations", "수집을 시작했습니다. 업종 하나에 30초쯤 걸리니, 2~3분 뒤 이 화면을 새로고침해 결과를 확인해 주세요.");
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

/** 단골집을 영업 대상 후보로 옮겨 적는다(가게 이름·업종·동과 조회 횟수 메모만). */
export async function addDangolProspect(fd: FormData) {
  await requireAdmin();
  const v = await getDangol(s(fd, "id"));
  if (!v) return;
  const created = await prisma.prospect.create({
    data: {
      name: v.name.slice(0, 60), categoryKey: v.categoryKey, region: v.regionName.slice(0, 40), status: "candidate",
      memo: `단골집 지도에서 ${v.lookups}번 찍힌 가게 (${statusLabel(v)}${v.rank != null ? `, 전국 ${v.rank}위` : ""})`,
    },
  });
  revalidatePath("/admin", "layout");
  redirect(`/admin/prospects/${created.id}`);
}
