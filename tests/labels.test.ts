import { test } from "node:test";
import assert from "node:assert/strict";
import { CATEGORIES } from "../src/game/config";
import { depthOf, headcount, newSave, squadOf, startable } from "../src/game/save";
import { seeded } from "../src/game/season";
import { buildSnapshot } from "../src/game/server";
import { LABEL_H, place, type Spot, type Tag } from "../src/game/ui/labels";

const over = (a: Spot, b: Spot) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y, b.y) + LABEL_H - Math.max(a.y, b.y) > 0;

test("이름표: 어떤 배치에서도 겹치지 않고 경기장 안에 있고, 모두 보인다", () => {
  for (const [w, h] of [[360, 440], [390, 480], [320, 380]]) {
    const rnd = seeded(`l${w}`);
    let full = 0, all = 0, last = new Map<string, number>();
    for (let i = 0; i < 1500; i++) {
      // 골문 앞에 몰린 장면까지 만든다
      const tight = i % 3 === 0 ? 0.25 : 1, cx = rnd() * w, cy = rnd() * h;
      const tags: Tag[] = Array.from({ length: 10 }, (_, k) => { const x = Math.min(w, Math.max(0, cx + (rnd() - 0.5) * w * tight)), y = Math.min(h, Math.max(40, cy + (rnd() - 0.5) * h * tight)); return { id: `${k}`, x, y, head: y - 60 - rnd() * 50, full: 52 + rnd() * 70, short: 26 + rnd() * 6, first: k === 0 }; });
      const out = place(tags, w, h, i % 2 ? last : undefined), list = [...out.values()];
      assert.equal(out.size, 10, "등번호는 늘 보인다");
      for (const s of list) assert.ok(s.x >= 0 && s.x + s.w <= w && s.y >= 0 && s.y + LABEL_H <= h, JSON.stringify(s));
      for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) assert.ok(!over(list[a], list[b]), `${JSON.stringify(list[a])} ${JSON.stringify(list[b])}`);
      if (tight === 1) { all += 10; full += list.filter((s) => !s.short).length; }
      last = new Map([...out].map(([id, s]) => [id, s.slot]));
    }
    console.log(`# 이름표 ${w}px: 이름까지 보임 ${((full / all) * 100).toFixed(0)}%, 나머지는 등번호만`);
    assert.ok(full / all > (w < 360 ? 0.75 : 0.85), `이름까지 보이는 비율 ${full / all}`);
  }
});

test("이름표: 자리가 비어 있으면 직전 자리를 지키고, 공 가진 선수가 먼저 고른다", () => {
  const t = (id: string, x: number, y: number, first = false): Tag => ({ id, x, y, head: y - 70, full: 80, short: 24, first });
  assert.equal(place([t("a", 200, 200)], 390, 480, new Map([["a", 1]])).get("a")!.slot, 1);
  const p = place([t("a", 200, 205), t("b", 205, 200, true)], 390, 480);
  assert.deepEqual([p.get("b")!.slot, p.get("a")!.slot === 0], [0, false]);
  assert.equal(place([t("a", 389, 200)], 390, 480).get("a")!.x, 390 - 9 - 80, "오른쪽 끝에서도 잘리지 않는다");
});

test("선수층: 실제 카테고리 선수만 세고, 등급도 그 수로 정한다", () => {
  const snap = buildSnapshot(CATEGORIES.map(({ key }, c) => ({ key, name: key, aiTotal: 6, trials: 24, questions: 6, rows: Array.from({ length: 60 }, (_, i) => i).filter((i) => (c * 7 + i * 5) % CATEGORIES.length < (i % 14) + 2).map((i, r) => ({ id: `b${i}`, name: `시험${i}`, rank: r + 1, prev: r + 1, ai: 6, mentions: 12, sources: 3, old: null })) })), new Map(), "2026-12-20", "");
  for (const t of startable(snap)) {
    const v = newSave(snap, t, 1), squad = squadOf(v), n = headcount(t.cards, t.id, t.name);
    assert.deepEqual([n.real, n.youth], [squad.filter((c) => !c.youth).length, squad.filter((c) => c.youth).length]);
    assert.equal(n.real, new Set(t.cards.map((c) => c.cat)).size, "실제 선수 = 순위에 오른 카테고리 수");
    assert.equal(depthOf(n.real), depthOf(t.cards.length));
  }
  assert.deepEqual([3, 4, 5, 6, 7, 8].map(depthOf), ["thin", "mid", "mid", "thick", "thick", "elite"]);
});

test("배너와 다시보기 띠 자리에는 이름표를 놓지 않는다", () => {
  const w = 390, h = 470, block = [{ x: 290, y: 8, w: 92, h: 42 }, { x: 0, y: h - 26, w, h: 26 }];
  for (let i = 0; i < 300; i++) {
    const r = (n: number) => ((Math.sin(i * 97 + n * 31) + 1) / 2);
    const tags = Array.from({ length: 10 }, (_, k) => { const y = 60 + r(k) * 390; return { id: String(k), x: 20 + r(k + 50) * 350, y, head: y - 80, full: 84, short: 26, first: k === 0 }; });
    const out = place(tags, w, h, new Map(), block);
    assert.equal(out.size, 10);
    for (const s of out.values()) for (const b of block) assert.ok(s.x >= b.x + b.w || b.x >= s.x + s.w || s.y >= b.y + b.h || b.y >= s.y + LABEL_H);
  }
});
