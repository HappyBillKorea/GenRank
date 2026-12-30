// 결과 카드 그림. 캔버스에 1080×1350(휴대폰에서 꽉 차는 4:5)으로 그린다. 로고 없이 이름 · 선수 그림 · 숫자만 쓴다.
import { DISCLAIMER, GAME_NAME, SITE_NAME } from "../config";
import { eun, ga } from "../ko";
import type { Match } from "../engine";
import { CLOSE, type Versus } from "../versus";

export const CARD = { w: 1080, h: 1350 };
export type CardData = {
  /** "경기 결과" 처럼 무엇의 결과인지 */
  label: string;
  left: { name: string; art: string }; right: { name: string; art: string };
  /** 한눈에 보일 결과: 점수면 두 수, 100판이면 승 · 무 · 패 */
  score: [number, number] | [number, number, number];
  /** MVP 또는 갈린 이유 한 줄 */
  line: string;
  /** 감독 평점과 비교 숫자. 실제 참여 자료로 낸 것만 넣는다 */
  brag?: string;
  week: string;
};

/** 골을 가장 많이 넣은 선수. 같으면 이긴 팀, 그다음 먼저 넣은 선수 */
export function mvpOf(m: Match): string {
  const by = new Map<string, { team: string; name: string; n: number; won: number; t: number }>();
  for (const g of m.goals) {
    const k = `${g.side}:${g.id}`, us = m.score[g.side], them = m.score[g.side === "home" ? "away" : "home"], old = by.get(k);
    by.set(k, old ? { ...old, n: old.n + 1 } : { team: m[g.side].name, name: g.name, n: 1, won: us - them, t: g.t });
  }
  const top = [...by.values()].sort((a, b) => b.n - a.n || b.won - a.won || a.t - b.t)[0];
  return top ? `MVP ${top.team} ${top.name}, ${top.n}골` : "골 없이 끝난 경기";
}
/** 100판에서 두 팀을 가른 이유. 이긴 쪽의 가장 큰 장점을 말하고, 팽팽하면 서로의 장점을 말한다. */
export function reasonOf(v: Versus, a: string, b: string): string {
  const best = (side: "a" | "b") => { const x = side, y = side === "a" ? "b" : "a"; return [...v.gauges].filter((g) => g[x] > g[y]).sort((p, q) => q[x] - q[y] - (p[x] - p[y]))[0]; }, l = best("a"), r = best("b");
  if (Math.abs(v.win - v.loss) < CLOSE) return l && r ? `팽팽해요. ${eun(a)} ${l.name}, ${eun(b)} ${r.name}에서 앞서요` : "끝까지 팽팽한 맞수예요";
  const g = v.win > v.loss ? l : r, name = v.win > v.loss ? a : b;
  return g ? `${ga(name)} ${g.name}에서 ${Math.max(g.a, g.b)} 대 ${Math.min(g.a, g.b)}로 앞서요` : `${ga(name)} 더 많이 이겨요`;
}

const load = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = () => ok(null);
  i.src = src;
});
const BIG = "'Black Han Sans', 'Pretendard Variable', sans-serif", BODY = "'Pretendard Variable', Pretendard, sans-serif";

export async function drawCard(c: HTMLCanvasElement, d: CardData): Promise<void> {
  const foot = `데이터 출처: GenRank.com · ${d.week} · ${DISCLAIMER}`, text = `${GAME_NAME}${d.label}${d.left.name}${d.right.name}${d.line}${d.brag ?? ""}${foot}${SITE_NAME}0123456789:승무패`;
  // 캔버스는 글꼴이 다 온 뒤에 그려야 한다. 글꼴을 못 받아도 기본 글꼴로 그린다.
  const [left, right] = await Promise.all([load(d.left.art), load(d.right.art), document.fonts.load("80px 'Black Han Sans'", text).catch(() => []), document.fonts.load("700 40px 'Pretendard Variable'", text).catch(() => [])]);
  const g = c.getContext("2d");
  if (!g) throw new Error("캔버스를 쓸 수 없음");
  const { w: W, h: H } = CARD, top = 690;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#0a120e";
  g.fillRect(0, 0, W, H);
  // 비스듬히 나눈 두 면
  const side = (img: HTMLImageElement | null, pts: [number, number][], x: number, flip: boolean) => {
    if (!img) return;
    g.save();
    g.beginPath();
    pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
    g.clip();
    const w = 620, h = (w * img.naturalHeight) / img.naturalWidth;
    g.translate(x + w / 2, 0);
    g.scale(flip ? -1 : 1, 1);
    g.drawImage(img, -w / 2, -10, w, h);
    g.restore();
  };
  side(left, [[0, 0], [600, 0], [480, top], [0, top]], -40, false);
  side(right, [[600, 0], [W, 0], [W, top], [480, top]], 500, true);
  const shade = g.createLinearGradient(0, 0, 0, top);
  for (const [at, color] of [[0, "rgba(10,18,14,.72)"], [0.2, "rgba(10,18,14,0)"], [0.62, "rgba(10,18,14,0)"], [1, "#0a120e"]] as const) shade.addColorStop(at, color);
  g.fillStyle = shade;
  g.fillRect(0, 0, W, top + 1);
  g.strokeStyle = "#e2b13c";
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(600, 0);
  g.lineTo(480 + 120 * 0.12, top * 0.88);
  g.stroke();
  const put = (s: string, x: number, y: number, size: number, font: string, color: string, align: CanvasTextAlign, max: number) => {
    let px = size;
    g.textAlign = align;
    do g.font = font.replace("#", String(px)); while (g.measureText(s).width > max && (px -= 2) > 20);
    g.fillStyle = color;
    g.fillText(s, x, y);
  };
  put(GAME_NAME, 48, 86, 50, `400 #px ${BIG}`, "#fff", "left", 440);
  put(d.label, W - 48, 86, 44, `400 #px ${BIG}`, "#e2b13c", "right", 420);
  put(d.left.name, W * 0.25, 716, 58, `400 #px ${BIG}`, "#fff", "center", 460);
  put(d.right.name, W * 0.75, 716, 58, `400 #px ${BIG}`, "#fff", "center", 460);
  if (d.score.length === 2) {
    put(String(d.score[0]), W * 0.27, 978, 280, `400 #px ${BIG}`, "#e2b13c", "center", 420);
    put(":", W / 2, 948, 200, `400 #px ${BIG}`, "#eef3ef", "center", 100);
    put(String(d.score[1]), W * 0.73, 978, 280, `400 #px ${BIG}`, "#e2b13c", "center", 420);
  } else {
    d.score.forEach((n, i) => {
      const x = W * (0.2 + i * 0.3);
      put(String(n), x, 936, 190, `400 #px ${BIG}`, i === 1 ? "#eef3ef" : "#e2b13c", "center", 290);
      put(["승", "무", "패"][i], x, 1002, 46, `400 #px ${BIG}`, "#c3cfc8", "center", 100);
    });
  }
  if (d.brag) put(d.brag, W / 2, 1112, 58, `400 #px ${BIG}`, "#e2b13c", "center", W - 110);
  put(d.line, W / 2, d.brag ? 1040 : 1092, d.brag ? 40 : 46, `700 #px ${BODY}`, "#eef3ef", "center", W - 110);
  g.fillStyle = "#e2b13c";
  g.beginPath();
  if (g.roundRect) g.roundRect(W / 2 - 230, 1142, 460, 98, 16);
  else g.rect(W / 2 - 230, 1142, 460, 98); // 예전 사파리
  g.fill();
  put(SITE_NAME, W / 2, 1212, 60, `400 #px ${BIG}`, "#0a120e", "center", 420);
  put(foot, W / 2, 1302, 28, `600 #px ${BODY}`, "#b4c2ba", "center", W - 80);
}
