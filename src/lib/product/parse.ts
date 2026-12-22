// 상품 페이지 HTML·공유 문구에서 제품 정보를 읽는다. 페이지에 적힌 값만 쓰고, 없는 값은 null 로 둔다.
//   이름·브랜드·가격·분류: JSON-LD(schema.org Product, BreadcrumbList) → og:/product: 메타 → <title>
import { resolveEntry, searchWords, type CatalogEntry } from "@/lib/catalog";
import { normName } from "@/lib/sim/conditions";
import { PRODUCT_WORDS } from "./words";

export type PageInfo = { title: string | null; brand: string | null; priceWon: number | null; crumbs: string[] };

const MAX_HTML = 1_500_000;
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (m, e: string) => {
    if (e[0] !== "#") return ENT[e.toLowerCase()] ?? m;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
}
const clean = (s: unknown): string | null => {
  if (typeof s !== "string") return null;
  const t = decodeEntities(s).replace(/<[^<>]{0,200}>/g, " ").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
  return t || null;
};

/** 원화 가격만 읽는다. 다른 통화로 적힌 값이나 1,000원보다 작은 값(통화를 모르는 숫자)은 쓰지 않는다. */
export function wonPrice(v: unknown, currency?: unknown): number | null {
  if (typeof currency === "string" && currency.trim() && currency.trim().toUpperCase() !== "KRW") return null;
  if (typeof v !== "string" && typeof v !== "number") return null;
  const n = Number(String(v).replace(/[,\s원₩]/g, ""));
  return Number.isFinite(n) && n >= 1000 && n <= 1_000_000_000 ? Math.round(n) : null;
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : x == null ? [] : [x]);
const hasType = (o: Obj, t: string) => list(o["@type"]).some((x) => typeof x === "string" && x.replace(/^.*[/#]/, "") === t);

function jsonLd(html: string): Obj[] {
  const out: Obj[] = [];
  const low = html.toLowerCase();
  let at = 0;
  for (let i = 0; i < 40; i++) {
    const s = low.indexOf("<script", at);
    if (s < 0) break;
    const open = low.indexOf(">", s);
    const end = open < 0 ? -1 : low.indexOf("</script", open);
    if (end < 0) break;
    at = end + 8;
    if (!low.slice(s, open).includes("application/ld+json")) {
      i--; // 일반 스크립트는 세지 않는다
      continue;
    }
    try {
      const walk = (x: unknown, depth: number) => {
        if (depth > 4) return;
        if (Array.isArray(x)) x.slice(0, 100).forEach((y) => walk(y, depth + 1));
        else if (isObj(x)) {
          out.push(x);
          for (const k of ["@graph", "mainEntity", "breadcrumb", "hasVariant"]) walk(x[k], depth + 1);
        }
      };
      walk(JSON.parse(html.slice(open + 1, end).trim()), 0);
    } catch {
      /* 깨진 JSON-LD 는 건너뛴다 */
    }
  }
  return out;
}

function metas(html: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of html.matchAll(/<meta\b[^>]{0,3000}>/gi)) {
    const attr = (n: string) => m[0].match(new RegExp(`[\\s"']${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
    const k = attr("property") ?? attr("name") ?? attr("itemprop");
    const v = attr("content");
    const key = (k?.[1] ?? k?.[2])?.toLowerCase();
    const val = clean(v?.[1] ?? v?.[2]);
    if (key && val && !out.has(key)) out.set(key, val);
  }
  return out;
}

const nameOf = (x: unknown): string | null => (isObj(x) ? clean(x.name) : clean(x));
const BLOCKED = /access denied|just a moment|attention required|captcha|forbidden|robot|not found|^error|에러|오류|접속.{0,6}(제한|차단)|로그인|보안 ?확인|찾을 수 없|페이지를? ?찾/i;
const JUNK_BRAND = /상세|참조|참고|기타|없음|해당|^(no ?brand|none|null|n\/a|쿠팡|네이버|11번가|지마켓|g마켓|옥션|ssg|ssg\.com|롯데온|자체브랜드|자체제작)$/i;

export function extractPage(raw: string): PageInfo {
  const html = raw.slice(0, MAX_HTML);
  const meta = metas(html);
  const ld = jsonLd(html);
  const product = ld.find((o) => hasType(o, "Product")) ?? ld.find((o) => hasType(o, "ProductGroup"));

  let price: number | null = null;
  for (const o of list(product?.offers).filter(isObj)) {
    for (const v of [o.price, o.lowPrice, ...list(o.priceSpecification).filter(isObj).map((p) => p.price)]) price ??= wonPrice(v, o.priceCurrency);
    for (const inner of list(o.offers).filter(isObj)) price ??= wonPrice(inner.price, inner.priceCurrency ?? o.priceCurrency);
  }
  for (const p of ["product:sale_price", "product:price", "og:price"]) price ??= wonPrice(meta.get(`${p}:amount`), meta.get(`${p}:currency`));
  price ??= wonPrice(meta.get("price"), meta.get("pricecurrency"));

  const crumbs: string[] = [];
  const add = (s: string | null) => s?.split(/\s*[>›/]\s*/).forEach((x) => x && crumbs.push(x));
  const trail = ld.find((o) => hasType(o, "BreadcrumbList"));
  for (const it of list(trail?.itemListElement).filter(isObj)) add(clean(it.name) ?? nameOf(it.item));
  for (const c of list(product?.category)) add(nameOf(c));
  add(meta.get("product:category") ?? null);

  const tag = html.match(/<title\b[^>]{0,300}>([^<]{1,500})/i)?.[1];
  const site = meta.get("og:site_name");
  const name = clean(product?.name) ?? tidyTitle(meta.get("og:title") ?? clean(tag), site);
  const brand = nameOf(list(product?.brand)[0]) ?? nameOf(list(product?.manufacturer)[0]) ?? meta.get("product:brand") ?? meta.get("og:brand") ?? meta.get("brand") ?? null;
  return {
    title: name && !BLOCKED.test(name) ? name : null,
    brand: brand && brand.length <= 40 && !JUNK_BRAND.test(brand) && normName(brand) !== normName(site ?? "") ? brand : null,
    priceWon: price,
    crumbs: crumbs.slice(0, 12),
  };
}

/** "제품 이름 | 쇼핑몰" 에서 쇼핑몰 이름을 뗀다(가장 긴 조각을 제품 이름으로 본다). */
export function tidyTitle(t: string | null | undefined, site?: string | null): string | null {
  if (!t) return null;
  const segs = t.split(/\s+[|:\-–—]\s+/).map((s) => s.trim()).filter((s) => s && normName(s) !== normName(site ?? ""));
  return segs.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** 붙여 넣은 글에서 링크와 나머지 글(앱의 '공유하기' 문구에 든 제품 이름)을 나눈다. 링크가 없으면 글 전체를 제품 이름으로 본다. */
export function splitInput(input: string): { url: string | null; text: string | null } {
  const s = input.slice(0, 3000).replace(/\s+/g, " ").trim();
  const m = s.match(/https?:\/\/[^\s<>"']+/i) ?? s.match(/(?<![\w@.-])(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s<>"']*/i);
  const rest = (m ? s.replace(m[0], " ") : s)
    .replace(/쿠팡을 추천합니다!?|\[(네이버|쿠팡|11번가|G마켓|지마켓|옥션|SSG)[^\]]{0,12}\]|(이 )?(상품|제품)을? ?(공유|추천)[^\s]*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { url: m ? (/^https?:/i.test(m[0]) ? m[0] : `https://${m[0]}`) : null, text: clean(rest) };
}

// 제품 종류 낱말 없이 제품 라인 이름만 적힌 경우. 제품군 이름 후보와 브랜드.
const LINES: { re: RegExp; cats: string[]; brand: string }[] = [
  { re: /에어팟|airpods/i, cats: ["무선이어폰", "이어폰"], brand: "애플" },
  { re: /갤럭시 ?버즈|galaxy ?buds/i, cats: ["무선이어폰", "이어폰"], brand: "삼성전자" },
  { re: /애플 ?워치|apple ?watch/i, cats: ["스마트워치"], brand: "애플" },
  { re: /갤럭시 ?워치|galaxy ?watch/i, cats: ["스마트워치"], brand: "삼성전자" },
  { re: /아이폰|iphone/i, cats: ["스마트폰"], brand: "애플" },
  { re: /아이패드|ipad/i, cats: ["태블릿", "스마트폰"], brand: "애플" },
  { re: /맥북|macbook/i, cats: ["노트북"], brand: "애플" },
  { re: /갤럭시 ?북|galaxy ?book/i, cats: ["노트북"], brand: "삼성전자" },
  { re: /갤럭시 ?탭|galaxy ?tab/i, cats: ["태블릿", "스마트폰"], brand: "삼성전자" },
  { re: /갤럭시 ?[szan] ?\d|galaxy ?[szan] ?\d/i, cats: ["스마트폰"], brand: "삼성전자" },
];
const COMPAT = /호환|전용|케이스|스트랩|필름|거치대|액세서리|악세사리/;
const lineOf = (title: string) => (COMPAT.test(title) ? undefined : LINES.find((l) => l.re.test(title)));

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 영문은 낱말 단위로, 한글은 띄어쓰기를 무시하고 찾는다. 없으면 -1 */
function lastAt(text: string, word: string): number {
  if (/^[\x00-\x7f]+$/.test(word)) {
    let at = -1;
    for (const m of text.toLowerCase().matchAll(new RegExp(`(?<![a-z0-9])${esc(word)}(?![a-z0-9])`, "g"))) at = m.index;
    return at;
  }
  return normName(text).lastIndexOf(word);
}

/** 제품군 찾기: 페이지의 가장 좁은 분류 → 제품 이름의 제품 종류 낱말(긴 것, 뒤에 있는 것 먼저) → 제품 라인 이름 → 더 넓은 분류 */
export function guessCategory(entries: CatalogEntry[], title: string | null, crumbs: string[] = []): CatalogEntry | null {
  const extra = Object.keys(PRODUCT_WORDS).filter((w) => entries.some((e) => normName(e.name) === PRODUCT_WORDS[w]));
  const words = [...new Set([...entries.flatMap(searchWords), ...extra])].filter((w) => w.length >= 2);
  const byWord = (w: string) => resolveEntry(entries, w)?.entry ?? resolveEntry(entries, PRODUCT_WORDS[w] ?? "")?.entry ?? null;
  const inText = (text: string | null | undefined): CatalogEntry | null => {
    if (!text) return null;
    const exact = byWord(normName(text));
    if (exact) return exact;
    const hit = words
      .map((w) => ({ w, at: lastAt(text, w) }))
      .filter((x) => x.at >= 0)
      .sort((a, b) => b.w.length - a.w.length || b.at - a.at)[0];
    return hit ? byWord(hit.w) : null;
  };
  const narrow = [...crumbs].reverse();
  const first = inText(narrow[0]) ?? inText(title);
  if (first) return first;
  for (const n of title ? (lineOf(title)?.cats ?? []) : []) {
    const e = byWord(n);
    if (e) return e;
  }
  for (const c of narrow.slice(1)) {
    const e = inText(c);
    if (e) return e;
  }
  return null;
}

const tokens = (s: string) => s.replace(/[[\](){}<>|~]/g, " ").split(/[\s,/·_+]+/).filter(Boolean);
/** 순위에 있는 브랜드 이름이 글의 낱말 첫머리에 있는지 */
function rankedIn(text: string, ranked: string[]): string | null {
  const ts = tokens(text).map(normName);
  const joined = [...ts, ...ts.slice(1).map((t, i) => ts[i] + t)];
  const ok = (n: string) => (/^[\x00-\x7f]+$/.test(n) ? joined.includes(n) : joined.some((t) => t.startsWith(n)));
  return ranked.filter((r) => normName(r).length >= 2 && ok(normName(r))).sort((a, b) => b.length - a.length)[0] ?? null;
}

/** 브랜드 찾기. ranked = 그 제품군 이번 주 순위의 브랜드 이름들 */
export function guessBrand(title: string | null, pageBrand: string | null, ranked: string[]): string | null {
  const fromBrand = pageBrand ? rankedIn(pageBrand, ranked) : null;
  if (fromBrand) return fromBrand;
  if (pageBrand && title && COMPAT.test(title)) return pageBrand;
  if (title) {
    const hit = rankedIn(title, ranked) ?? lineOf(title)?.brand;
    if (hit) return hit;
  }
  if (pageBrand) return pageBrand;
  // 상품 이름은 보통 브랜드로 시작한다. [무료배송] 같은 머리말은 건너뛴다.
  const first = tokens((title ?? "").replace(/\[[^\]]*\]|\([^)]*\)/g, " ")).find((t) => t.length >= 2 && !/^\d+$/.test(t) && !/정품|무료|배송|특가|할인|신제품|공식|국내|당일/.test(t));
  return first ?? null;
}

const STOP = new Set(["추천", "제품", "정품", "국내", "공식", "세트", "좋은", "신제품", "무료배송", "블랙", "화이트"]);
/**
 * 제품 이름·가격대와 낱말이 겹치는 질문을 고른다. 이 제품군 질문 절반 넘게 들어 있는 낱말(예: 이어폰)은 구분이 안 되니 세지 않는다.
 * 겹치는 것이 없으면 null: 아무 질문이나 고르지 않고, 목적 일치 없이 계산한다.
 */
export function guessQuestion(title: string | null, priceWon: number | null, questions: { slug: string; text: string }[]): { slug: string; words: string[] } | null {
  const words = new Set(tokens(title ?? "").map(normName).filter((t) => Array.from(t).length >= 2 && !/^[\d.-]+$/.test(t) && !STOP.has(t)));
  if (priceWon != null) {
    const man = Math.floor(priceWon / 10_000);
    if (man >= 1) words.add(`${man >= 100 ? Math.floor(man / 100) * 100 : man >= 10 ? Math.floor(man / 10) * 10 : man}만원대`);
  }
  const qs = questions.map((q) => ({ slug: q.slug, text: q.text }));
  const has = (text: string, w: string) => {
    const at = lastAt(text, w);
    // "110만원대" 안의 "10만원대" 는 다른 가격대다
    return at >= 0 && !(/^\d/.test(w) && /\d/.test(normName(text)[at - 1] ?? ""));
  };
  const useful = [...words].filter((w) => {
    const df = qs.filter((q) => has(q.text, w)).length;
    return df > 0 && df <= qs.length / 2;
  });
  let best: { slug: string; words: string[]; score: number } | null = null;
  for (const q of qs) {
    const hit = useful.filter((w) => has(q.text, w));
    const score = hit.reduce((t, w) => t + Array.from(w).length, 0);
    if (score > (best?.score ?? 0)) best = { slug: q.slug, words: hit, score };
  }
  return best && { slug: best.slug, words: best.words };
}
