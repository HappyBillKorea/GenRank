import "server-only";
import { activeQuestions, categoryParts, readOpts } from "@/lib/bundle";
import { categoryPath } from "@/lib/catalog";
import { RankingsResponse } from "@/lib/genrank/schemas";
import { cleanCand, cleanItem, conditionsQuery, EMPTY, normName, type Conditions } from "@/lib/sim/conditions";
import { catalogForVisitor } from "@/lib/site-data";
import { mayFetchForVisitor } from "@/lib/visitor";
import { fetchPage } from "./fetch";
import { extractPage, guessBrand, guessCategory, guessQuestion, splitInput } from "./parse";

export type LinkResult = { ok: true; href: string } | { ok: false; error: string; needName?: boolean };
/** html: 북마크 버튼이 사용자 브라우저에서 모아 온 상품 정보. name·priceWon: 자동으로 읽지 못해 사용자가 적은 값 */
export type LinkExtra = { html?: string; name?: string; priceWon?: number };

/** 붙여 넣은 제품 링크(또는 공유 문구·제품 이름)에서 조건을 읽어 결과 화면 주소를 만든다. 링크와 페이지 내용은 저장하지 않는다. */
export async function analyzeProduct(input: string, extra: LinkExtra = {}): Promise<LinkResult> {
  const split = splitInput(input);
  const url = split.url;
  const text = extra.name ? cleanItem(extra.name) : split.text;
  if (!url && (text?.length ?? 0) < 2) return { ok: false, error: "제품 링크를 붙여 넣어 주세요." };

  const [html, catalog] = await Promise.all([extra.html ?? (url && !extra.name ? fetchPage(url) : null), catalogForVisitor()]);
  if (catalog.entries.length === 0) return { ok: false, error: "GenRank 제품군 목록을 아직 받지 못했어요. 잠시 뒤 다시 눌러 주세요." };

  const page = html ? extractPage(html) : null;
  // 페이지에서 이름을 못 읽으면 공유 문구에 적힌 이름을 쓴다.
  let title = page?.title ?? text;
  let entry = guessCategory(catalog.entries, title, page?.crumbs);
  if (!entry && text && text !== title) {
    // 상품 페이지가 아니라 쇼핑몰 첫 화면 같은 곳이 열린 경우
    entry = guessCategory(catalog.entries, text);
    if (entry) title = text;
  }
  if (!entry) {
    if (!title) return { ok: false, error: "이 쇼핑몰이 자동으로 읽는 것을 막아서 제품 정보를 가져오지 못했어요. 제품 이름만 적어 주시면 나머지는 채울게요.", needName: true };
    return { ok: false, error: `‘${cleanItem(title)}’의 제품 종류를 알아내지 못했어요. 종류가 들어간 제품 이름으로 적어 주세요. (예: 소니 WF-1000XM5 무선 이어폰)`, needName: true };
  }

  // 브랜드 이름과 질문을 맞춰 보려고 제품군 자료를 읽는다. 저장본이 없을 때만 방문자 한도 안에서 받아 온다.
  const o = await readOpts(false);
  let parts = await categoryParts(entry.key, o);
  if ((parts.rk.kind === "missing" || parts.qs?.kind === "missing") && (await mayFetchForVisitor())) parts = await categoryParts(entry.key, { ...o, allowFetch: true });
  const ranked = (parts.rk.kind === "ok" ? RankingsResponse.safeParse(parts.rk.body).data?.rankings : null)?.map((r) => r.name) ?? [];

  const priceWon = page?.priceWon ?? extra.priceWon ?? null;
  const brand = cleanCand(guessBrand(title, page?.brand ?? null, ranked) ?? "");
  const cands = brand.length >= 2 ? [brand] : [];
  const cond: Conditions = {
    ...EMPTY,
    question: guessQuestion(title, priceWon, activeQuestions(parts.qs) ?? [])?.slug ?? null,
    cands,
    prices: cands.length && priceWon ? { [normName(brand)]: Math.max(1, Math.round(priceWon / 10_000)) } : {},
    item: cleanItem(title ?? "") || undefined,
  };
  return { ok: true, href: `${categoryPath(entry)}${conditionsQuery(cond, {}, { [normName(brand)]: brand })}` };
}
