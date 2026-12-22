"use server";

import { cookies } from "next/headers";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/db";
import { cleanComment, createCheck, getCheck, hash, voteSummary, type Choice } from "@/lib/checks";
import { parseConditions } from "@/lib/sim/conditions";
import { take, visitor } from "@/lib/visitor";

/** 검증 결과 저장(공유·투표 링크). 조건은 주소 쿼리 그대로 받아 다시 읽는다. */
export async function saveCheckAction(categoryKey: string, query: string, pickedId: string | null) {
  const v = await visitor();
  if (v.bot || !take(`save:${v.key}`, 20, 60 * 60 * 1000)) return { error: "잠시 후 다시 시도해 주세요." };
  const cond = parseConditions(new URLSearchParams(query));
  const r = await createCheck(String(categoryKey).slice(0, 120), cond, pickedId ? String(pickedId).slice(0, 80) : null);
  return "error" in r ? { error: r.error } : { id: r.id, owner: r.owner };
}

const VOTER = "gr_voter";

/** "이 제품, 사도 될까?" 투표. 브라우저마다 한 표(다시 누르면 바뀐다). */
export async function voteAction(checkId: string, choice: string, comment: string) {
  if (!["buy", "wait", "skip"].includes(choice)) return { error: "고를 수 없는 답이에요." };
  const check = await getCheck(String(checkId));
  if (!check) return { error: "검증을 찾지 못했어요." };
  const v = await visitor();
  if (v.bot || !take(`vote:${v.key}`, 30, 10 * 60 * 1000)) return { error: "잠시 후 다시 시도해 주세요." };
  const jar = await cookies();
  let token = jar.get(VOTER)?.value;
  if (!token || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) {
    token = randomBytes(18).toString("base64url");
    jar.set(VOTER, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365, path: "/" });
  }
  const text = comment ? cleanComment(String(comment)) : null;
  if (comment && String(comment).trim() && !text) return { error: "한 줄 의견에는 링크를 넣을 수 없어요." };
  const voter = hash(`${check.id}:${token}`);
  await prisma.checkVote.upsert({
    where: { checkId_voter: { checkId: check.id, voter } },
    create: { checkId: check.id, voter, choice: choice as Choice, comment: text },
    update: { choice: choice as Choice, comment: text, hidden: false },
  });
  return { ok: true, summary: await voteSummary(check.id), mine: choice as Choice };
}

/** 검증을 만든 사람이 한 줄 의견을 숨긴다(저장할 때 받은 열쇠로 확인). */
export async function hideCommentAction(checkId: string, owner: string, voteId: string) {
  const check = await getCheck(String(checkId));
  if (!check || !owner || hash(String(owner)) !== check.ownerHash) return { error: "이 검증을 만든 기기에서만 숨길 수 있어요." };
  await prisma.checkVote.updateMany({ where: { id: String(voteId), checkId: check.id }, data: { hidden: true } });
  return { ok: true, summary: await voteSummary(check.id) };
}
