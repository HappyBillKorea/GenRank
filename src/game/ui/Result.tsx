"use client";

import { useEffect, useRef, useState } from "react";
import { Crown, Download, LockOpen, Share2 } from "lucide-react";
import { DISCLAIMER, GAME_NAME, SOURCE, TAGLINE, TIERS } from "../config";
import { newTitles, TITLE_WHY } from "../career";
import { minuteOf, type Match } from "../engine";
import { ro } from "../ko";
import { leagueName } from "../leagues";
import { ladder } from "../season";
import type { Rival, Settled } from "../save";
import type { Snapshot } from "../stats";
import { artOf, Scorers, Source, weekText } from "./bits";

const TITLE = { win: "승리", draw: "무승부", loss: "패배" };

type Props = { match: Match; rival: Rival; settled: Settled; rating: number; snap: Snapshot; onAgain: (id: string) => void; onRivals: () => void; onHome: (tab: "home" | "gacha") => void };
export function Result({ match, rival, settled, rating, snap, onAgain, onRivals, onHome }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const { outcome, coins, league, save, boss } = settled;
  const titles = save.matches[0].mine.id ? newTitles(save.matches, save.matches[0].mine.id) : [];
  const { me, target } = ladder(save.league.season, save.team.name), finish = league?.finish;
  // 비기거나 졌으면 같은 상대에 바로 재도전, 이겼으면 다음 상대
  const again = league && !finish && outcome !== "win";
  const tier = save.matches[0].tier;
  const us = match.goals.filter((g) => g.side === "home");

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const text = `${GAME_NAME}${TAGLINE}${match.home.name}${match.away.name}${us.map((g) => g.name).join("")}0123456789:.`;
    const paint = async () => draw(c, await loadImage(artOf(heroOf(match))), { match, rating, title: TITLE[outcome], tier: rival.derby ? `${leagueName(save.matches[0].league)} · ${rival.derby} 더비` : `${leagueName(save.matches[0].league)} · ${TIERS[tier]}`, week: weekText(snap.week) });
    // 캔버스는 글꼴이 다 온 뒤에 그려야 한다.
    Promise.all([document.fonts.load("80px 'Black Han Sans'", text), document.fonts.load("600 36px 'Pretendard Variable'", text + DISCLAIMER + SOURCE)]).then(paint, paint);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 결과 한 번에 한 장
  }, []);

  const file = () => new Promise<File | null>((ok) => ref.current?.toBlob((b) => ok(b && new File([b], "rankmon-result.png", { type: "image/png" })), "image/png"));
  const save_ = async () => {
    const f = await file();
    if (!f) return setMsg("이미지를 만들지 못했어요.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg("이미지를 저장했어요.");
  };
  const share = async () => {
    const f = await file();
    const data: ShareData = { title: GAME_NAME, text: `${match.home.name} ${match.score.home}:${match.score.away} ${match.away.name}. ${GAME_NAME}, ${TAGLINE}`, url: window.location.origin };
    const withFile = f ? { ...data, files: [f] } : data;
    try {
      if (f && navigator.canShare?.(withFile)) await navigator.share(withFile);
      else if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(`${data.text} ${data.url}`);
        setMsg("공유 문구와 주소를 복사했어요. 이미지는 저장해서 함께 올려 보세요.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMsg("공유하지 못했어요. 이미지 저장을 눌러 주세요.");
    }
  };

  return (
    <main className="splash result" data-outcome={outcome}>
      <canvas ref={ref} width={1080} height={1200} className="sharecard" role="img" aria-label={`${TITLE[outcome]}. ${match.score.home} 대 ${match.score.away}, 감독 평점 ${rating.toFixed(1)}`} data-sharecard />
      <div className="two">
        <button className="btn btn-sub" onClick={share} data-share><Share2 size={20} aria-hidden /> 공유</button>
        <button className="btn btn-sub" onClick={save_} data-download><Download size={20} aria-hidden /> 이미지 저장</button>
      </div>
      {msg && <p role="status">{msg}</p>}
      <dl className="gain">
        <div><dt>보상 코인</dt><dd data-coins>+{coins}</dd></div>
        {league && <div><dt>승점</dt><dd>+{league.pts}</dd></div>}
        {league && <div><dt>{finish ? "최종 순위" : "리그 순위"}</dt><dd data-rank>{league.rank}위</dd></div>}
      </dl>
      {boss && <p className="notice bossline" data-boss><Crown size={18} aria-hidden /> 시즌 보스를 꺾었어요! 보상 코인이 더해졌어요.</p>}
      {titles.map((c) => <p key={c.name} className="notice" data-new-title><b>{c.name}</b>, 새 별명 “{c.title}”<br /><span className="muted">{TITLE_WHY[c.title!]}</span></p>)}
      {league?.opened && <p className="notice unlocked" role="status" data-opened><LockOpen size={18} aria-hidden /> 다음 도전이 열렸어요: {league.opened.rank}위 {league.opened.name}</p>}
      {finish && <p className="move" data-finish-season>시즌 {finish.no} 마감, {finish.rank}위. {finish.move === "up" ? `${ro(TIERS[finish.to])} 승격했어요!` : finish.move === "down" ? `${ro(TIERS[finish.to])} 내려갔어요.` : `${TIERS[finish.to]}에 남았어요.`} 새 시즌이 시작됐어요.</p>}
      <button className="btn btn-xl" onClick={() => onAgain(again ? rival.id : target.id)} data-again>{again ? `${match.away.name}에 재도전` : me.rank === 1 ? `방어전: ${target.name}` : `${target.rank}위 ${target.name}에 도전`}</button>
      <button className="btn btn-sub" onClick={onRivals} data-rivals-open>상대 고르기</button>
      <div className="two">
        <button className="btn btn-sub" onClick={() => onHome("gacha")}>뽑으러 가기</button>
        <button className="btn btn-sub" onClick={() => onHome("home")} data-home>홈으로</button>
      </div>
      <Scorers match={match} snap={snap} />
      <Source snap={snap} />
    </main>
  );
}

/** 이 경기의 간판 선수: 우리 팀에서 골을 가장 많이 넣은 선수, 없으면 최전방 선수 */
function heroOf(m: Match): string {
  const n = new Map<string, number>();
  for (const g of m.goals) if (g.side === "home") n.set(g.id, (n.get(g.id) ?? 0) + 1);
  const top = [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  // 카드 id 는 "카테고리:브랜드 id" 다. 넣고 교체된 선수도 찾을 수 있게 id 에서 카테고리를 읽는다.
  return (top ?? m.home.field.find((p) => p.role === "FW")!.card.id).split(":")[0];
}
const loadImage = (src: string) => new Promise<HTMLImageElement | null>((ok) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = () => ok(null);
  i.src = src;
});

function draw(c: HTMLCanvasElement, hero: HTMLImageElement | null, r: { match: Match; rating: number; title: string; tier: string; week: string }) {
  const g = c.getContext("2d");
  if (!g) return;
  const W = 1080, H = 1200, big = "'Black Han Sans', sans-serif", body = "'Pretendard Variable', Pretendard, sans-serif";
  g.fillStyle = "#0a120e";
  g.fillRect(0, 0, W, H);
  if (hero) g.drawImage(hero, 90, 0, 900, (900 * hero.naturalHeight) / hero.naturalWidth);
  const shade = (x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => {
    const l = g.createLinearGradient(x0, y0, x1, y1);
    for (const [at, color] of stops) l.addColorStop(at, color);
    g.fillStyle = l;
    g.fillRect(0, 0, W, H);
  };
  shade(0, 0, W, 0, [[0.08, "#0a120e"], [0.24, "rgba(10,18,14,0)"], [0.76, "rgba(10,18,14,0)"], [0.92, "#0a120e"]]);
  shade(0, 0, 0, H, [[0, "rgba(10,18,14,.55)"], [0.14, "rgba(10,18,14,0)"], [0.34, "rgba(10,18,14,0)"], [0.6, "rgba(10,18,14,.94)"], [1, "#0a120e"]]);
  const put = (s: string, x: number, y: number, font: string, color = "#fff", max = 900, align: CanvasTextAlign = "center") => {
    g.font = font;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(s, x, y, max);
  };
  put(GAME_NAME, 56, 100, `56px ${big}`, "#fff", 420, "left");
  put(TAGLINE, 56, 146, `600 26px ${body}`, "#c3cfc8", 420, "left");
  put(r.title, W - 56, 100, `56px ${big}`, "#e2b13c", 300, "right");
  put(r.tier, W - 56, 146, `600 26px ${body}`, "#c3cfc8", 300, "right");
  put(`${r.match.score.home} : ${r.match.score.away}`, W / 2, 800, `230px ${big}`);
  for (const [side, x] of [["home", 250], ["away", 830]] as const) {
    put(r.match[side].name, x, 878, `42px ${big}`, "#fff", 420);
    const gs = r.match.goals.filter((e) => e.side === side);
    gs.slice(0, 4).forEach((e, i) => put(`${e.name} ${minuteOf(e.t)}분`, x, 930 + i * 42, `600 29px ${body}`, "#c3cfc8", 430));
    if (gs.length > 4) put(`외 ${gs.length - 4}골`, x, 930 + 4 * 42, `600 28px ${body}`, "#c3cfc8");
  }
  put("감독 평점", W / 2, 912, `600 28px ${body}`, "#c3cfc8");
  put(r.rating.toFixed(1), W / 2, 994, `84px ${big}`, "#e2b13c");
  put(`${SOURCE} · ${r.week} · ${DISCLAIMER}`, W / 2, 1158, `500 26px ${body}`, "#a3b3aa");
}
