import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeUrl, robotsAllows } from "../src/lib/extract";

test("robots.txt: Disallow 경로는 읽지 않는다", () => {
  const txt = "User-agent: *\nDisallow: /private/\nAllow: /private/open\n";
  assert.equal(robotsAllows(txt, "/shop"), true);
  assert.equal(robotsAllows(txt, "/private/x"), false);
  assert.equal(robotsAllows(txt, "/private/open/page"), true); // 더 긴 규칙이 우선
});

test("robots.txt: 전체 차단, 빈 Disallow, 와일드카드", () => {
  assert.equal(robotsAllows("User-agent: *\nDisallow: /", "/anything"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow:", "/anything"), true);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /*.pdf$", "/menu.pdf"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /*.pdf$", "/menu.pdf.html"), true);
  assert.equal(robotsAllows("", "/"), true);
});

test("robots.txt: 다른 봇 전용 규칙은 적용하지 않는다", () => {
  const txt = "User-agent: SomeOtherBot\nDisallow: /\n\nUser-agent: *\nDisallow: /admin\n";
  assert.equal(robotsAllows(txt, "/shop"), true);
  assert.equal(robotsAllows(txt, "/admin/x"), false);
});

test("링크 정규화: 스킴 보완, 네이버 블로그는 모바일 주소로", () => {
  assert.equal(new URL(normalizeUrl("example.com/shop")).protocol, "https:");
  assert.equal(new URL(normalizeUrl("https://blog.naver.com/someone/123")).hostname, "m.blog.naver.com");
  assert.throws(() => normalizeUrl("ftp://example.com/file"));
  assert.throws(() => normalizeUrl("javascript:alert(1)"));
});
