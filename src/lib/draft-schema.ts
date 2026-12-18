// 시안 입력 형식. 클라이언트(폼)와 서버(액션)가 함께 쓴다.
import { z } from "zod";

const text = (max: number) => z.string().trim().max(max);

export const ServiceSchema = z.object({ name: text(80), description: text(200), price: text(60) });
export const FaqSchema = z.object({ question: text(200), answer: text(1000), sourceQuestionId: z.string().max(100).nullish() });

export const DraftContentSchema = z.object({
  name: text(60).min(1, "가게 이름을 입력해 주세요."),
  categoryKey: z.string().max(200).nullish(),
  region: text(40).nullish(),
  tagline: text(120),
  intro: text(1500),
  address: text(200),
  hours: text(300),
  phone: text(40),
  services: z.array(ServiceSchema).max(40),
  photos: z.array(z.string().regex(/^\/api\/uploads\/[a-z0-9]+$/)).max(5),
  sourceUrl: text(500).nullish(),
  faqs: z.array(FaqSchema).max(12),
});
export type DraftContent = z.infer<typeof DraftContentSchema>;
export type ServiceItem = z.infer<typeof ServiceSchema>;
export type FaqItemInput = z.infer<typeof FaqSchema>;

/** 전화번호 또는 이메일 */
export const ContactSchema = z
  .string()
  .trim()
  .max(100)
  .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || v.replace(/[^\d]/g, "").length >= 9, "전화번호 또는 이메일을 정확히 입력해 주세요.");

export const SelfDraftSchema = DraftContentSchema.extend({
  diagnosisId: z.string().max(60).nullish(),
  applicantName: text(40).min(1, "신청자 이름을 입력해 주세요."),
  contact: ContactSchema,
  consent: z.literal(true, { message: "개인정보 수집·이용에 동의해 주세요." }),
  token: z.string(),
  hp: z.string().optional(),
});

export const emptyDraft = (name = ""): DraftContent => ({
  name, categoryKey: null, region: null, tagline: "", intro: "", address: "", hours: "", phone: "",
  services: [], photos: [], sourceUrl: null, faqs: [],
});
