import "server-only";
import { lookup } from "dns/promises";
import { isIP } from "net";
import * as cheerio from "cheerio";
import { LIMITS } from "@/config/site";

export class ExtractError extends Error {
  constructor(
    public code: "invalid_url" | "blocked" | "robots" | "login_required" | "not_html" | "too_large" | "timeout" | "fetch_failed" | "empty",
    message: string,
  ) {
    super(message);
  }
}

const UA = "HomepageDraftBot/1.0";

function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const l = ip.toLowerCase();
    if (l.startsWith("::ffff:")) return isPrivateIp(l.slice(7));
    return l === "::1" || l === "::" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80");
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  );
}

// 로컬 모의 서버로 추출을 시험할 때만 쓰는 개발용 스위치. 운영(NODE_ENV=production)에서는 항상 꺼진다.
const ALLOW_PRIVATE = process.env.NODE_ENV !== "production" && process.env.EXTRACT_ALLOW_PRIVATE === "1";

/** 내부망 주소로의 요청(SSRF)을 막는다. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new ExtractError("invalid_url", "올바른 링크 형식이 아닙니다.");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new ExtractError("invalid_url", "http/https 링크만 지원합니다.");
  if (u.username || u.password) throw new ExtractError("invalid_url", "올바른 링크 형식이 아닙니다.");
  if (ALLOW_PRIVATE) return u;
  if (u.port && !["80", "443"].includes(u.port)) throw new ExtractError("blocked", "지원하지 않는 주소입니다.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) throw new ExtractError("blocked", "지원하지 않는 주소입니다.");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addrs.length === 0) throw new ExtractError("fetch_failed", "페이지 주소를 찾을 수 없습니다.");
  if (addrs.some((a) => isPrivateIp(a.address))) throw new ExtractError("blocked", "지원하지 않는 주소입니다.");
  return u;
}

export function normalizeUrl(raw: string): string {
  let s = raw.trim();
  // http/https 가 아닌 스킴(ftp://, file:// 등)은 받지 않는다.
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && !/^https?:\/\//i.test(s)) throw new ExtractError("invalid_url", "http 또는 https 주소만 읽을 수 있습니다.");
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  const u = new URL(s);
  u.hash = "";
  // 네이버 블로그 PC 주소는 본문이 iframe 안에 있어, 본문이 직접 내려오는 모바일 주소로 바꾼다.
  if (u.hostname === "blog.naver.com") u.hostname = "m.blog.naver.com";
  return u.toString();
}

/** 리다이렉트를 직접 따라가며 매 단계 주소를 검증한다. */
async function safeFetch(url: URL, deadline: number, maxBytes: number): Promise<{ res: Response; body: string; finalUrl: URL }> {
  let current = url;
  for (let hop = 0; hop < 5; hop++) {
    await assertPublicUrl(current.toString());
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new ExtractError("timeout", "페이지 응답이 너무 느립니다.");
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: "manual",
        headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" },
        signal: AbortSignal.timeout(remaining),
        cache: "no-store",
      });
    } catch (e) {
      const name = (e as Error).name;
      if (name === "TimeoutError" || name === "AbortError") throw new ExtractError("timeout", "페이지 응답이 너무 느립니다.");
      throw new ExtractError("fetch_failed", "페이지를 불러오지 못했습니다.");
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new ExtractError("fetch_failed", "페이지를 불러오지 못했습니다.");
      current = new URL(loc, current);
      continue;
    }
    // 본문은 크기 제한까지만 읽는다.
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > maxBytes) {
            await reader.cancel();
            throw new ExtractError("too_large", "페이지가 너무 큽니다.");
          }
          chunks.push(value);
        }
      } catch (e) {
        if (e instanceof ExtractError) throw e;
        throw new ExtractError("timeout", "페이지 응답이 너무 느립니다.");
      }
    }
    const buf = Buffer.concat(chunks);
    const ctype = res.headers.get("content-type") || "";
    const charset = /charset=([\w-]+)/i.exec(ctype)?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 2048).toString("latin1"))?.[1] || "utf-8";
    let body: string;
    try {
      body = new TextDecoder(charset).decode(buf);
    } catch {
      body = buf.toString("utf-8");
    }
    return { res, body, finalUrl: current };
  }
  throw new ExtractError("fetch_failed", "리다이렉트가 너무 많습니다.");
}

/** robots.txt 를 확인한다. (User-agent: * 및 본 봇 그룹의 Allow/Disallow, 최장 일치 우선) */
export function robotsAllows(robotsTxt: string, path: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const line of robotsTxt.split(/\r?\n/)) {
    const clean = line.split("#")[0].trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(clean);
    if (!m) continue;
    const field = m[1].toLowerCase(), value = m[2].trim();
    if (field === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === "allow" || field === "disallow") && cur) {
      lastWasAgent = false;
      if (value) cur.rules.push({ allow: field === "allow", path: value });
    } else lastWasAgent = false;
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && UA.toLowerCase().includes(a)));
  const applicable = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  let best: { allow: boolean; len: number } | null = null;
  for (const g of applicable)
    for (const r of g.rules) {
      const re = new RegExp("^" + r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
      if (re.test(path) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow)))
        best = { allow: r.allow, len: r.path.length };
    }
  return best ? best.allow : true;
}

export type Extracted = { url: string; title: string; text: string };

/** 링크 페이지를 가져와 본문 텍스트를 추출한다. 실패는 ExtractError. */
export async function extractPage(rawUrl: string): Promise<Extracted> {
  let normalized: string;
  try {
    normalized = normalizeUrl(rawUrl);
  } catch {
    throw new ExtractError("invalid_url", "올바른 링크 형식이 아닙니다.");
  }
  const url = await assertPublicUrl(normalized);
  const deadline = Date.now() + LIMITS.extractTimeoutMs;

  // robots.txt 존중 (없거나 가져오지 못하면 허용으로 본다)
  try {
    const r = await safeFetch(new URL("/robots.txt", url), Math.min(deadline, Date.now() + 4000), 200_000);
    if (r.res.ok && !robotsAllows(r.body, url.pathname + url.search))
      throw new ExtractError("robots", "이 페이지는 자동 수집이 허용되지 않습니다.");
  } catch (e) {
    if (e instanceof ExtractError && (e.code === "robots" || e.code === "blocked")) throw e;
  }

  const { res, body, finalUrl } = await safeFetch(url, deadline, LIMITS.extractMaxBytes);
  if (res.status === 401 || res.status === 403) throw new ExtractError("login_required", "로그인이 필요하거나 접근이 제한된 페이지입니다.");
  if (!res.ok) throw new ExtractError("fetch_failed", "페이지를 불러오지 못했습니다.");
  const ctype = (res.headers.get("content-type") || "").toLowerCase();
  if (!ctype.includes("text/html") && !ctype.includes("application/xhtml")) throw new ExtractError("not_html", "웹페이지(HTML) 링크만 지원합니다.");
  if (/\/(login|signin|nidlogin)/i.test(finalUrl.pathname) && finalUrl.pathname !== url.pathname)
    throw new ExtractError("login_required", "로그인이 필요한 페이지입니다.");

  const $ = cheerio.load(body);
  if ($('input[type="password"]').length > 0) throw new ExtractError("login_required", "로그인이 필요한 페이지입니다.");
  const robotsMeta = ($('meta[name="robots"]').attr("content") || "").toLowerCase();
  if (robotsMeta.includes("noai")) throw new ExtractError("robots", "이 페이지는 자동 수집이 허용되지 않습니다.");

  const title = $("title").first().text().trim();
  const desc = $('meta[name="description"]').attr("content")?.trim() || $('meta[property="og:description"]').attr("content")?.trim() || "";
  $("script, style, noscript, svg, iframe, template, nav form, [aria-hidden=true]").remove();
  $("br").replaceWith("\n");
  $("p, div, li, tr, h1, h2, h3, h4, h5, h6, section, article, dt, dd").append("\n");
  const main = $("main, article, #content, .se-main-container, #postViewArea").first();
  const raw = (main.length && main.text().trim().length > 200 ? main : $("body")).text();
  const lines = raw.split("\n").map((l) => l.replace(/[ \t\u00a0\u200b]+/g, " ").trim()).filter(Boolean);
  const dedup: string[] = [];
  for (const l of lines) if (dedup[dedup.length - 1] !== l) dedup.push(l);
  const text = [title && `제목: ${title}`, desc && `설명: ${desc}`, dedup.join("\n")].filter(Boolean).join("\n");
  if (dedup.join("").length < 80) throw new ExtractError("empty", "페이지에서 읽을 수 있는 내용이 거의 없습니다.");
  return { url: normalized, title, text };
}
