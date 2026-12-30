"use client";

import { useEffect } from "react";
import { ArrowLeft, Check, Crown, Target } from "lucide-react";
import { BOSS_COINS, PLAN_BONUS, TIERS } from "../config";
import { weaknessOf } from "../clutch";
import { myTeam, squadOf, type Rival, type Save } from "../save";
import { bossOf, decider, standings } from "../season";
import { eul } from "../ko";
import { countText, Face } from "./bits";
import { Lineup } from "./Lineup";
import { facesOf } from "./MatchView";
import { preload } from "./preload";

export const lastMatch = (v: Save) => decider(v.league.season, v.team.name, v.league.tier < TIERS.length - 1, v.league.tier > 0);
/** 경기 전: 상대의 약점을 보고 선발을 맞춘다. */
export function Brief({ save, rival, commit, onStart, onBack }: { save: Save; rival: Rival; commit: (v: Save) => void; onStart: () => void; onBack: () => void }) {
  const mine = myTeam(save), weak = weaknessOf(rival.team, squadOf(save)), met = weak.met(mine.field.map((p) => p.card), mine.formation);
  const faces = facesOf(mine, rival.team).join(" ");
  useEffect(() => { void preload(faces.split(" ")); }, [faces]);
  const last = lastMatch(save), boss = bossOf(save.league.season) === rival.id, cards = rival.team.field.map((p) => p.card);
  const rank = standings(save.league.season, save.team.name).find((r) => r.id === rival.id)?.rank;
  return (
    <div className="shell" data-brief>
      <header className="topbar"><button className="linkbtn back" onClick={onBack}><ArrowLeft size={18} aria-hidden /> 뒤로</button>{rival.derby && <em className="derby">{rival.derby} 더비</em>}</header>
      <main className="page">
        <section>
          {last && <p className="notice" data-decider><b>{last.name}</b><br />{last.text}</p>}
          <div className={`versus ${boss ? "boss" : ""}`}>
            <div className="grow"><h1 className="title-s">{rival.team.name}</h1><p className="muted">{rank}위 · {boss ? "시즌 보스" : countText(rival.depth, rival.youth)}</p></div>
            <Face cat={cards.find((c) => !c.youth && c !== cards[0])?.cat ?? cards[0].cat} />
          </div>
          {boss && <p className="muted bossline"><Crown size={17} aria-hidden /> {save.league.season.beaten.includes(rival.id) ? "이번 시즌에 이미 이긴 보스예요." : `처음 이기면 ${BOSS_COINS}코인을 더 받아요.`}</p>}
          <div className={`weak ${met ? "met" : ""}`} data-weak={met ? "met" : "open"}>
            <p><Target size={18} aria-hidden /><b>약점</b> {weak.text}</p>
            <p className="todo"><span className="tick">{met && <Check size={15} aria-hidden />}</span><b className="grow">{weak.plan}</b><span>득점 확률 +{Math.round(PLAN_BONUS * 100)}%p</span></p>
          </div>
        </section>
        <section aria-labelledby="xi-h"><h2 id="xi-h">우리 선발</h2><Lineup save={save} commit={commit} /></section>
        <button className="btn btn-xl sticky" onClick={onStart} data-go>{met ? "약점을 노리고 경기 시작" : `${eul(rival.team.name)} 상대로 경기 시작`}</button>
      </main>
    </div>
  );
}
