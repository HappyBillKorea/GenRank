import "server-only";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { DraftContent } from "@/lib/draft-schema";

export function newSlug(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(10), (b) => alphabet[b % alphabet.length]).join("");
}

function cleanContent(c: DraftContent) {
  const services = c.services.filter((s) => s.name);
  const faqs = c.faqs.filter((f) => f.question);
  let sourceUrl: string | null = null;
  if (c.sourceUrl) {
    try {
      const u = new URL(/^https?:\/\//i.test(c.sourceUrl) ? c.sourceUrl : "https://" + c.sourceUrl);
      if (u.protocol === "http:" || u.protocol === "https:") sourceUrl = u.toString();
    } catch {}
  }
  return { services, faqs, sourceUrl };
}

export async function createBusiness(c: DraftContent, source: "self_service" | "admin") {
  const { services, faqs, sourceUrl } = cleanContent(c);
  return prisma.business.create({
    data: {
      name: c.name, categoryKey: c.categoryKey || null, region: c.region || null,
      tagline: c.tagline || null, intro: c.intro || null, address: c.address || null, hours: c.hours || null, phone: c.phone || null,
      services, photos: c.photos, sourceUrl, slug: newSlug(), source,
      faqItems: { create: faqs.map((f, i) => ({ question: f.question, answer: f.answer, sourceQuestionId: f.sourceQuestionId || null, sortOrder: i })) },
    },
  });
}

export async function updateBusiness(id: string, c: DraftContent) {
  const { services, faqs, sourceUrl } = cleanContent(c);
  await prisma.$transaction([
    prisma.faqItem.deleteMany({ where: { businessId: id } }),
    prisma.business.update({
      where: { id },
      data: {
        name: c.name, categoryKey: c.categoryKey || null, region: c.region || null,
        tagline: c.tagline || null, intro: c.intro || null, address: c.address || null, hours: c.hours || null, phone: c.phone || null,
        services, photos: c.photos, sourceUrl,
        faqItems: { create: faqs.map((f, i) => ({ question: f.question, answer: f.answer, sourceQuestionId: f.sourceQuestionId || null, sortOrder: i })) },
      },
    }),
  ]);
}

export function toDraftContent(b: {
  name: string; categoryKey: string | null; region: string | null; tagline: string | null; intro: string | null; address: string | null;
  hours: string | null; phone: string | null; services: unknown; photos: unknown; sourceUrl: string | null;
  faqItems: { question: string; answer: string; sourceQuestionId: string | null }[];
}): DraftContent {
  return {
    name: b.name, categoryKey: b.categoryKey, region: b.region, tagline: b.tagline ?? "", intro: b.intro ?? "", address: b.address ?? "",
    hours: b.hours ?? "", phone: b.phone ?? "",
    services: (b.services as DraftContent["services"]) ?? [], photos: (b.photos as string[]) ?? [], sourceUrl: b.sourceUrl,
    faqs: b.faqItems.map((f) => ({ question: f.question, answer: f.answer, sourceQuestionId: f.sourceQuestionId })),
  };
}

/** 시안 열람 기록: first_viewed_at, view_count. 전달한 영업 대상은 '열람함'으로 바꾼다. */
export async function recordView(businessId: string) {
  await prisma.business.update({ where: { id: businessId }, data: { viewCount: { increment: 1 } } });
  await prisma.business.updateMany({ where: { id: businessId, firstViewedAt: null }, data: { firstViewedAt: new Date() } });
  await prisma.prospect.updateMany({ where: { businessId, status: "delivered" }, data: { status: "viewed" } });
}
