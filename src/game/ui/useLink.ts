"use client";

import { useEffect, useState } from "react";
import { challengePath, specOf } from "../challenge";
import type { Match } from "../engine";
import type { Act } from "../runner";
import { api } from "./account";

export type Ended = { kind: "friendly" | "league"; week: string; homeId: string; awayId: string; start: Match; acts: Act[]; end: Match };
/** 끝난 경기의 고유 주소를 한 번 만든다. 만들지 못하면 null 이고, 공유는 대진 주소로 한다. */
export function useLink(g: Ended | null): string | null {
  const [path, setPath] = useState<string | null>(null), [game] = useState(g);
  useEffect(() => {
    if (!game) return;
    let alive = true;
    void api.link({ kind: game.kind, week: game.week, spec: specOf(game.start, game.homeId, game.awayId), acts: game.acts, us: game.end.score.home, them: game.end.score.away }).then((r) => { if (alive && r.ok) setPath(challengePath(r.data.id)); });
    return () => { alive = false; };
  }, [game]);
  return path;
}
