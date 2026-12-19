"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkBot, consumeIpLimit } from "@/lib/ratelimit";
import { getCategoryView } from "@/lib/categories";
import { createDiagnosis, runDetail } from "@/lib/diagnosis";
import { createBusiness } from "@/lib/drafts";
import { ContactSchema, SelfDraftSchema } from "@/lib/draft-schema";

export type FormState = {
  error?: string; ok?: boolean; slug?: string; deferred?: boolean; redirectTo?: string;
  /** 확인 중 화면의 카운트업에 쓰는 값: 이 업종에서 AI 답변에 이름이 나온 가게 수(저장된 순위 자료 기준). 자료가 없으면 비운다. */
  found?: number;
};

const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "입력값을 확인해 주세요.";

// ── A1 → A2: 1단계 진단 (캐시 기반) ──
const DiagnosisInput = z.object({
  name: z.string().trim().min(2, "가게 이름을 2자 이상 입력해 주세요.").max(60),
  categoryKey: z.string().min(1, "업종을 선택해 주세요.").max(200),
  regionId: z.string().max(100).optional(),
  region: z.string().trim().max(40).optional(),
});

export async function startDiagnosis(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = DiagnosisInput.safeParse({
    name: fd.get("name"), categoryKey: fd.get("categoryKey"),
    regionId: fd.get("regionId") || undefined, region: fd.get("region") || undefined,
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  if (!checkBot(fd.get("token"), fd.get("website"))) return { error: "요청을 확인하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요." };
  if (!(await consumeIpLimit("diagnosis"))) return { error: "오늘 무료로 확인할 수 있는 횟수(5회)를 모두 쓰셨어요. 내일 다시 이용해 주세요." };

  let region = parsed.data.region ?? null;
  let regionId: string | null = null;
  if (parsed.data.regionId) {
    const r = await prisma.region.findUnique({ where: { id: parsed.data.regionId } });
    if (r) {
      regionId = r.id;
      const parent = r.parentId ? await prisma.region.findUnique({ where: { id: r.parentId } }) : null;
      region = parent ? `${parent.nameKo} ${r.nameKo}` : r.nameKo;
    }
  }
  const d = await createDiagnosis({ name: parsed.data.name, categoryKey: parsed.data.categoryKey, region, regionId });
  if (!d) return { error: "선택한 업종을 찾을 수 없습니다. 업종을 다시 선택해 주세요." };
  // 화면에서 "확인 중" 연출을 보여 주는 경우(anim=1)에는 연출이 끝난 뒤 브라우저가 이동한다.
  // 스크립트 없이 폼이 그대로 제출된 경우에는 서버가 바로 결과 화면으로 보낸다.
  if (fd.get("anim") !== "1") redirect(`/diagnosis/${d.id}`);
  const view = await getCategoryView(d.categoryKey);
  const found = view?.source === "cache" ? (view.total ?? view.rankings.length) : undefined;
  return { redirectTo: `/diagnosis/${d.id}`, found };
}

// ── A2: 2단계 상세 (연락처 입력 후에만 업체 검색) ──
export async function requestDetail(_prev: FormState, fd: FormData): Promise<FormState> {
  const id = String(fd.get("diagnosisId") ?? "");
  const contact = ContactSchema.safeParse(fd.get("contact"));
  if (!contact.success) return { error: firstError(contact.error) };
  if (fd.get("consent") !== "on") return { error: "개인정보 수집·이용에 동의해 주세요." };
  if (!checkBot(fd.get("token"), fd.get("website"))) return { error: "요청을 확인하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요." };
  const d = await prisma.diagnosis.findUnique({ where: { id } });
  if (!d) return { error: "확인 결과를 찾을 수 없습니다." };

  // 연락처는 리드로 저장한다. (같은 진단·연락처의 중복 저장은 피한다)
  const exists = await prisma.lead.findFirst({ where: { type: "diagnosis_detail", refId: d.id, contact: contact.data } });
  if (!exists)
    await prisma.lead.create({
      data: { type: "diagnosis_detail", contact: contact.data, businessName: d.searchName, categoryKey: d.categoryKey, refId: d.id },
    });

  // IP 한도·호출 예산이 남아 있을 때만 업체 검색을 실행한다. 아니면 상세 진단서 발송 신청으로 접수한다.
  // 이 업종의 순위 자료가 아직 없으면(수집 실패 등) 조회하지 않고 신청만 접수한다.
  const hasData = Array.isArray(d.topCompetitors) && d.topCompetitors.length > 0;
  const outcome = hasData && (await consumeIpLimit("detail")) ? await runDetail(d.id) : "deferred";
  revalidatePath(`/diagnosis/${d.id}`);
  return outcome === "done" ? { ok: true } : { ok: true, deferred: true };
}

// ── A3: 시안 생성 (셀프서비스) ──
export async function createSelfDraft(input: unknown): Promise<FormState> {
  const parsed = SelfDraftSchema.safeParse(input);
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { diagnosisId, applicantName, contact, token, hp, consent, ...content } = parsed.data;
  void consent;
  if (!checkBot(token, hp)) return { error: "요청을 확인하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요." };
  if (content.categoryKey && !(await prisma.category.findUnique({ where: { key: content.categoryKey } }))) content.categoryKey = null;

  const b = await createBusiness(content, "self_service");
  if (diagnosisId) await prisma.diagnosis.updateMany({ where: { id: diagnosisId, businessId: null }, data: { businessId: b.id } });
  await prisma.lead.create({
    data: { type: "draft", name: applicantName, contact, businessName: b.name, categoryKey: b.categoryKey, refId: b.slug },
  });
  return { ok: true, slug: b.slug };
}

// ── A4: 제작 신청 ──
const ApplyInput = z.object({
  slug: z.string().max(60),
  applicantName: z.string().trim().min(1, "신청자 이름을 입력해 주세요.").max(40),
  contact: ContactSchema,
});
export async function applyForProduction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = ApplyInput.safeParse({ slug: fd.get("slug"), applicantName: fd.get("applicantName"), contact: fd.get("contact") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  if (fd.get("consent") !== "on") return { error: "개인정보 수집·이용에 동의해 주세요." };
  if (!checkBot(fd.get("token"), fd.get("website"))) return { error: "요청을 확인하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요." };
  const b = await prisma.business.findUnique({ where: { slug: parsed.data.slug } });
  if (!b || b.status !== "draft") return { error: "시안을 찾을 수 없습니다." };

  const app = await prisma.application.create({ data: { businessId: b.id, applicantName: parsed.data.applicantName, contact: parsed.data.contact } });
  await prisma.lead.create({
    data: { type: "application", name: parsed.data.applicantName, contact: parsed.data.contact, businessName: b.name, categoryKey: b.categoryKey, refId: app.id },
  });
  await prisma.prospect.updateMany({ where: { businessId: b.id, status: { in: ["candidate", "permitted", "delivered", "viewed"] } }, data: { status: "consulting" } });
  revalidatePath(`/draft/${b.slug}`);
  return { ok: true };
}
