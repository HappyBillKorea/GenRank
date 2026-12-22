// 사용자가 넣은 조건과 주소(쿼리) 사이의 변환. 조건이 주소에 그대로 들어 있어 링크로 공유할 수 있다.
//   q=<질문 slug>    내 목적과 가장 가까운 GenRank 질문 (위험도의 "목적 일치"에 쓰는 유일한 목적 입력)
//   b=30-50          예산(만원)       pr=이름~가격|…  사용자가 직접 넣은 후보 가격(만원)
//   who=parents      누가 쓰나요     gift=1  선물이에요     note=…  어떤 상황에서 쓰나요
//   c=이름|이름      고민 중인 후보(3개까지)
//   item=제품 이름    링크에서 읽은 제품 이름(화면 표시용). 있으면 나머지 값도 링크에서 자동으로 채운 것이다.
// 예산·가격·누가·상황은 위험도 점수에 넣지 않는다(GenRank에 가격 데이터가 없고, 자유 입력을 질문과 견줘 점수 내지 않는다).
// 후회 장면과 체크리스트의 문장에만 쓴다.
import { ro } from "./ko";
import { WHO, whoLabel, type WhoKey } from "./purpose";

export type Budget = { min: number | null; max: number | null }; // 만원
export type Conditions = {
  question: string | null;
  budget: Budget;
  /** 후보 이름(띄어쓰기 없앤 소문자) → 사용자가 넣은 가격(만원) */
  prices: Record<string, number>;
  who: WhoKey | null;
  gift: boolean;
  note: string;
  cands: string[];
  /** 링크에서 읽은 제품 이름(표시용, 점수에 쓰지 않는다) */
  item?: string;
};

export const EMPTY: Conditions = { question: null, budget: { min: null, max: null }, prices: {}, who: null, gift: false, note: "", cands: [] };

export const BUDGET_PRESETS: { label: string; budget: Budget }[] = [
  { label: "10만원 이하", budget: { min: null, max: 10 } },
  { label: "10~30만원", budget: { min: 10, max: 30 } },
  { label: "30~50만원", budget: { min: 30, max: 50 } },
  { label: "50~100만원", budget: { min: 50, max: 100 } },
  { label: "100만원 이상", budget: { min: 100, max: null } },
];

export const normName = (s: string) => s.replace(/\s+/g, "").toLowerCase();

const num = (s: string | undefined | null) => {
  if (s == null || s.trim() === "") return null;
  const n = Number(s.replace(/[,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n) : null;
};

export function parseBudget(v: string | null | undefined): Budget {
  if (!v) return { min: null, max: null };
  const [a, b] = v.split("-");
  let min = num(a), max = num(b);
  if (min != null && max != null && min > max) [min, max] = [max, min];
  return { min, max };
}
export function budgetParam(b: Budget): string | null {
  if (b.min == null && b.max == null) return null;
  return `${b.min ?? ""}-${b.max ?? ""}`;
}
export function budgetLabel(b: Budget): string | null {
  if (b.min == null && b.max == null) return null;
  if (b.min == null) return `${b.max}만원 이하`;
  if (b.max == null) return `${b.min}만원 이상`;
  if (b.min === b.max) return `${b.min}만원 안팎`;
  return `${b.min}~${b.max}만원`;
}

/** 입력한 가격이 예산을 얼마나 넘거나 밑도는지(만원). 예산이나 가격이 없으면 null */
export function priceVsBudget(price: number | null | undefined, b: Budget): { over: number; under: number } | null {
  if (price == null || (b.min == null && b.max == null)) return null;
  return { over: b.max != null && price > b.max ? price - b.max : 0, under: b.min != null && price < b.min ? b.min - price : 0 };
}
/** 후보 이름(또는 사용자가 넣은 이름)으로 입력한 가격을 찾는다 */
export function priceOf(cond: Pick<Conditions, "prices">, ...names: (string | null | undefined)[]): number | null {
  for (const n of names) if (n && cond.prices[normName(n)] != null) return cond.prices[normName(n)];
  return null;
}

export function cleanNote(s: string): string {
  return Array.from(s.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim()).slice(0, 40).join("");
}
export function cleanItem(s: string): string {
  return Array.from(s.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim()).slice(0, 80).join("");
}
export function cleanCand(s: string): string {
  return Array.from(s.replace(/[\u0000-\u001f<>|~]/g, " ").replace(/\s+/g, " ").trim()).slice(0, 30).join("");
}

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? undefined;

export function parseConditions(sp: Raw | URLSearchParams): Conditions {
  const get = (k: string) => (sp instanceof URLSearchParams ? (sp.get(k) ?? undefined) : one(sp[k]));
  const whoRaw = get("who");
  const cands: string[] = [];
  for (const part of (get("c") ?? "").split("|")) {
    const name = cleanCand(part);
    if (name.length < 2 || cands.some((c) => normName(c) === normName(name))) continue;
    cands.push(name);
    if (cands.length >= 3) break;
  }
  const prices: Record<string, number> = {};
  for (const part of (get("pr") ?? "").split("|").slice(0, 10)) {
    const [n, p] = part.split("~");
    const name = cleanCand(n ?? "");
    const v = num(p);
    if (name.length >= 2 && v != null && v > 0) prices[normName(name)] = v;
  }
  const q = (get("q") ?? "").trim();
  const item = cleanItem(get("item") ?? "");
  return {
    question: /^[\p{L}\p{N}_.-]{1,160}$/u.test(q) ? q : null,
    budget: parseBudget(get("b")),
    prices,
    who: WHO.some((w) => w.key === whoRaw) ? (whoRaw as WhoKey) : null,
    gift: get("gift") === "1",
    note: cleanNote(get("note") ?? ""),
    cands,
    ...(item ? { item } : {}),
  };
}

/** 가격 입력 → 주소 값. names 는 normName → 보여 줄 이름 */
export function pricesParam(prices: Record<string, number>, names: Record<string, string> = {}): string | null {
  const parts = Object.entries(prices)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${names[k] ?? k}~${v}`);
  return parts.length ? parts.join("|") : null;
}

export function conditionsQuery(c: Conditions, extra: Record<string, string | null | undefined> = {}, names: Record<string, string> = {}): string {
  const p = new URLSearchParams();
  if (c.question) p.set("q", c.question);
  const b = budgetParam(c.budget);
  if (b) p.set("b", b);
  const pr = pricesParam(c.prices, names);
  if (pr) p.set("pr", pr);
  if (c.who) p.set("who", c.who);
  if (c.gift) p.set("gift", "1");
  if (c.note) p.set("note", c.note);
  if (c.cands.length) p.set("c", c.cands.join("|"));
  if (c.item) p.set("item", c.item);
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** 누가·선물·상황을 한 줄로: "부모님 · 선물 · 지하철 출퇴근" */
export function purposeLabel(c: Pick<Conditions, "who" | "gift" | "note">): string | null {
  const parts = [whoLabel(c.who), c.gift ? "선물" : null, c.note || null].filter(Boolean) as string[];
  return parts.length ? parts.join(" · ") : null;
}

export type Change = { sentence: string; affectsScore: boolean };

/** 두 조건에서 바뀐 것을 사람이 읽는 말로. questionText 는 질문 slug → 문장 */
export function describeChange(a: Conditions, b: Conditions, questionText: (slug: string | null) => string | null): Change | null {
  const out: string[] = [];
  const to = (label: string, x: string | null, y: string | null, none: string) => `${label} ‘${x ?? none}’에서 ${ro(`‘${y ?? none}’`)}`;
  const q = a.question !== b.question;
  if (q) out.push(to("목적 질문을", questionText(a.question), questionText(b.question), "고르지 않음"));
  const ba = budgetLabel(a.budget), bb = budgetLabel(b.budget);
  if (ba !== bb) out.push(to("예산을", ba, bb, "정하지 않음"));
  const pa = purposeLabel(a), pb = purposeLabel(b);
  if (pa !== pb) out.push(to("쓰는 사람·상황을", pa, pb, "정하지 않음"));
  if (JSON.stringify(a.prices) !== JSON.stringify(b.prices)) out.push("후보 가격을");
  return out.length ? { sentence: `${out.join(", ")} 바꿨어요.`, affectsScore: q } : null;
}
