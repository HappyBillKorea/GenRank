"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { DISCLAIMER, GAME_NAME, SOURCE, TAGLINE, TIERS } from "../config";
import { minuteOf, type Match } from "../engine";
import type { Settled } from "../save";
import type { Snapshot } from "../stats";
import { nick, Source, weekText } from "./bits";

const TITLE = { win: "승리", draw: "무승부", loss: "패배" };

type Props = { match: Match; settled: Settled; rating: number; snap: Snapshot; onAgain: () => void; onHome: (tab: "home" | "gacha") => void };
export function Result({ match, settled, rating, snap, onAgain, onHome }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const { outcome, coins, move, save } = settled;
  const tier = save.history[0].tier;
  const us = match.goals.filter((g) => g.side === "home");

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const text = `${GAME_NAME}${TAGLINE}${match.home.name}${match.away.name}${us.map((g) => g.name).join("")}0123456789:.`;
    const paint = () => draw(c, { match, rating, title: TITLE[outcome], tier: TIERS[tier], week: weekText(snap.week) });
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
    const data: ShareData = { title: GAME_NAME, text: `${GAME_NAME} ${match.score.home}:${match.score.away} ${TITLE[outcome]}. ${TAGLINE}`, url: window.location.origin };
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
        <div><dt>{outcome === "loss" ? "강등 포인트" : "승격 포인트"}</dt><dd>{outcome === "win" ? "+3" : "+1"}</dd></div>
      </dl>
      {move && <p className="move">{move === "up" ? `${TIERS[save.league.tier]}로 승격했어요!` : `${TIERS[save.league.tier]}로 내려갔어요.`}</p>}
      <button className="btn btn-xl" onClick={onAgain}>다음 경기</button>
      <div className="two">
        <button className="btn btn-sub" onClick={() => onHome("gacha")}>뽑으러 가기</button>
        <button className="btn btn-sub" onClick={() => onHome("home")} data-home>홈으로</button>
      </div>
      <Source snap={snap} />
    </main>
  );
}

function draw(c: HTMLCanvasElement, r: { match: Match; rating: number; title: string; tier: string; week: string }) {
  const g = c.getContext("2d");
  if (!g) return;
  const W = 1080, H = 1200, big = "'Black Han Sans', sans-serif", body = "'Pretendard Variable', Pretendard, sans-serif";
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? "#12703f" : "#0f6538";
    g.fillRect(0, (i * H) / 8, W, H / 8);
  }
  g.strokeStyle = "rgba(255,255,255,.22)";
  g.lineWidth = 6;
  g.strokeRect(40, 40, W - 80, H - 80);
  g.beginPath();
  g.arc(W / 2, 505, 210, 0, Math.PI * 2);
  g.stroke();
  g.textAlign = "center";
  const put = (s: string, x: number, y: number, font: string, color = "#fff", max = 900) => {
    g.font = font;
    g.fillStyle = color;
    g.fillText(s, x, y, max);
  };
  put(GAME_NAME, W / 2, 130, `64px ${big}`, "#ffd84a");
  put(TAGLINE, W / 2, 184, `600 34px ${body}`);
  put(`${r.tier} · ${r.title}`, W / 2, 278, `52px ${big}`);
  put(`${r.match.score.home} : ${r.match.score.away}`, W / 2, 575, `240px ${big}`);
  put(r.match.home.name, 270, 690, `44px ${big}`, "#fff", 420);
  put(r.match.away.name, 810, 690, `44px ${big}`, "#fff", 420);
  const by = (side: "home" | "away") => r.match.goals.filter((x) => x.side === side);
  for (const [side, x] of [["home", 270], ["away", 810]] as const) {
    const gs = by(side);
    gs.slice(0, 4).forEach((e, i) => put(`${nick(e.name)} ${minuteOf(e.t)}분`, x, 746 + i * 46, `600 32px ${body}`, "#e6f5ea", 430));
    if (gs.length > 4) put(`외 ${gs.length - 4}골`, x, 746 + 4 * 46, `600 30px ${body}`, "#e6f5ea");
  }
  put("감독 평점", W / 2, 1000, `600 34px ${body}`);
  put(r.rating.toFixed(1), W / 2, 1082, `88px ${big}`, "#ffd84a");
  put(`${SOURCE} · ${r.week} · ${DISCLAIMER}`, W / 2, 1136, `500 26px ${body}`, "#d3ead9");
}
