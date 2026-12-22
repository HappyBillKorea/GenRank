import "server-only";
import { createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { getBundle } from "@/lib/bundle";
import { findEntry, getCatalog } from "@/lib/catalog";
import { EMPTY, conditionsQuery, parseConditions, type Conditions } from "@/lib/sim/conditions";
import { computeRisk } from "@/lib/sim/risk";
import type { Bundle, Grade } from "@/lib/sim/types";

// 저장·공유한 검증. 조건과 고른 후보, 그때의 위험도를 남겨 두고 다음 주에 다시 계산해 비교한다.

export type SnapRow = { key: string; id: string | null; name: string; score: number | null; grade: Grade };
export type Snapshot = { week: string | null; at: string; question: string | null; rows: SnapRow[] };
export type Choice = "buy" | "wait" | "skip";
export const CHOICES: { key: Choice; label: string }[] = [
  { key: "buy", label: "사도 돼요" },
  { key: "wait", label: "조금 더 알아봐요" },
  { key: "skip", label: "다른 걸 사요" },
];

export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const ID_ABC = "abcdefghijkmnopqrstuvwxyz23456789";
const newId = () => Array.from(randomBytes(10), (b) => ID_ABC[b % ID_ABC.length]).join("");

export function snapshotOf(bundle: Bundle, cond: Conditions): Snapshot {
  return {
    week: bundle.weekStart,
    at: new Date().toISOString(),
    question: bundle.questions.find((q) => q.slug === cond.question)?.text ?? null,
    rows: bundle.candidates.map((c) => {
      const r = computeRisk(c, bundle, cond);
      return { key: c.key, id: c.id, name: c.name, score: r.score, grade: r.grade };
    }),
  };
}

/** 저장해 둔 조건(JSON)을 다시 읽는다. 주소 쿼리 형식을 거쳐 같은 검사를 받게 한다. */
export function asConditions(v: unknown): Conditions {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Conditions>;
  const full: Conditions = {
    ...EMPTY,
    question: typeof o.question === "string" ? o.question : null,
    budget: { min: o.budget?.min ?? null, max: o.budget?.max ?? null },
    prices: o.prices && typeof o.prices === "object" ? o.prices : {},
    who: o.who ?? null,
    gift: o.gift === true,
    note: typeof o.note === "string" ? o.note : "",
    cands: Array.isArray(o.cands) ? o.cands.filter((x): x is string => typeof x === "string") : [],
    ...(typeof o.item === "string" && o.item ? { item: o.item } : {}),
  };
  return parseConditions(new URLSearchParams(conditionsQuery(full).slice(1)));
}

/** 저장(공유) 만들기. 계산은 서버에 저장된 GenRank 자료로 다시 한다(브라우저가 보낸 점수는 믿지 않는다). */
export async function createCheck(categoryKey: string, cond: Conditions, pickedKey: string | null) {
  const catalog = await getCatalog();
  const entry = findEntry(catalog.entries, categoryKey);
  if (!entry) return { error: "제품군을 찾지 못했어요." } as const;
  const res = await getBundle(entry, { cands: cond.cands, question: cond.question, pick: pickedKey }, { bucket: "visit", mayFetch: () => false });
  if (res.kind !== "ok") return { error: "이 제품군의 측정 자료가 아직 없어 저장하지 못했어요." } as const;
  const picked = res.bundle.candidates.find((c) => c.key === pickedKey) ? pickedKey : null;
  const owner = randomBytes(18).toString("base64url");
  const id = newId();
  await prisma.check.create({
    data: {
      id,
      categoryKey: entry.key,
      categoryName: entry.name,
      conditions: cond as object,
      pickedId: picked,
      snapshot: snapshotOf(res.bundle, cond),
      ownerHash: hash(owner),
    },
  });
  return { id, owner } as const;
}

export async function getCheck(id: string) {
  if (!/^[a-z0-9]{6,16}$/.test(id)) return null;
  const row = await prisma.check.findUnique({ where: { id } });
  if (!row) return null;
  return { ...row, conditions: asConditions(row.conditions), snapshot: row.snapshot as unknown as Snapshot };
}

export async function voteSummary(id: string) {
  const votes = await prisma.checkVote.findMany({ where: { checkId: id }, orderBy: { updatedAt: "desc" }, take: 200 });
  const counts: Record<Choice, number> = { buy: 0, wait: 0, skip: 0 };
  for (const v of votes) if (v.choice in counts) counts[v.choice as Choice] += 1;
  const comments = votes
    .filter((v) => v.comment && !v.hidden)
    .slice(0, 30)
    .map((v) => ({ id: v.id, choice: v.choice as Choice, comment: v.comment!, at: v.updatedAt.toISOString() }));
  return { counts, total: votes.length, comments };
}

export function cleanComment(s: string): string | null {
  const t = Array.from(s.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim()).slice(0, 80).join("");
  if (!t) return null;
  if (/(https?:|www\.|\.com|\.kr|\.net)/i.test(t)) return null;
  return t;
}

/** 저장한 검증을 지금 자료로 다시 계산한다. allowFetch 면 빠진 자료를 방문자 한도 안에서 받는다. */
export async function recheck(check: NonNullable<Awaited<ReturnType<typeof getCheck>>>, mayFetch: () => Promise<boolean> | boolean) {
  const catalog = await getCatalog();
  const entry = findEntry(catalog.entries, check.categoryKey);
  if (!entry) return null;
  const cond = check.conditions;
  const res = await getBundle(entry, { cands: cond.cands, question: cond.question, pick: check.pickedId }, { bucket: "visit", mayFetch });
  if (res.kind !== "ok") return { entry, bundle: null, reason: res.reason, rows: [] as { key: string; name: string; then: SnapRow | null; now: ReturnType<typeof computeRisk> }[] };
  const rows = res.bundle.candidates.map((c) => ({
    key: c.key,
    name: c.name,
    then: check.snapshot.rows.find((x) => x.key === c.key) ?? null,
    now: computeRisk(c, res.bundle, cond),
  }));
  return { entry, bundle: res.bundle, reason: null, rows };
}
