"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MyRank, SyncReply } from "@/lib/account/sync";
import type { FieldErrors, SignupForm } from "../../config/account";
import type { Board } from "../board";
import type { Challenge, Spec } from "../challenge";
import type { LeagueKey } from "../leagues";
import type { Act } from "../runner";
import type { Merged } from "../merge";
import { parseSave, type Save } from "../save";
import { erase, read, write } from "./store";

/** 이 기기가 어느 계정과 이어져 있는지. 비밀번호 · 이메일 · 세션은 여기 두지 않는다(세션은 httpOnly 쿠키). */
export type Link = { id: string; nickname: string; rev: number; dirty: boolean; /** 여기까지의 경기는 서버에 있다 */ upto: number };
export const LINK_KEY = "rankmon.account";
export function readLink(): Link | null {
  try {
    const l = JSON.parse(read(LINK_KEY) ?? "null") as Link | null;
    return l && typeof l.id === "string" && typeof l.nickname === "string" && Number.isFinite(l.rev) && Number.isFinite(l.upto) ? { ...l, dirty: l.dirty !== false } : null;
  } catch {
    return null;
  }
}

type Reply<T> = { ok: true; data: T } | { ok: false; status: number; error: string; errors?: FieldErrors; text?: string };
/** 읽기만 하는 요청이 이보다 늦으면 기다리지 않고 안내를 보여 준다 */
const SLOW = 10_000;
async function call<T>(url: string, body?: unknown, method = "POST"): Promise<Reply<T>> {
  try {
    const r = await fetch(url, body === undefined ? { cache: "no-store", signal: AbortSignal.timeout?.(SLOW) } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, data } : { ok: false, status: r.status, error: data.error ?? "server", errors: data.errors, text: data.text };
  } catch {
    return { ok: false, status: 0, error: "offline" };
  }
}
export const failText = (r: { status: number; error: string }) =>
  r.status === 0 ? "서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요."
    : r.error === "many" ? "짧은 시간에 너무 많이 시도했어요. 10분 뒤에 다시 해 주세요."
      : "서버에서 문제가 생겼어요. 잠시 뒤 다시 해 주세요.";

export type Me = { id: string; nickname: string };
export const api = {
  signup: (f: SignupForm) => call<{ me: Me }>("/api/account/signup", f),
  login: (email: string, password: string) => call<{ me: Me }>("/api/account/login", { email, password }),
  logout: () => call("/api/account/logout", {}),
  withdraw: (password: string) => call("/api/account", { password }, "DELETE"),
  board: () => call<Board>("/api/daily"),
  enter: (p: { day: string; week: string; acts: Act[] }) => call<{ board: Board; again: boolean }>("/api/daily", p),
  nameEntry: (day: string, nickname: string) => call<{ board: Board }>("/api/daily", { day, nickname }, "PATCH"),
  link: (g: { kind: string; week: string; spec: Spec; acts: Act[]; us: number; them: number }) => call<{ id: string }>("/api/challenge", g),
  challenge: (id: string) => call<Challenge>(`/api/challenge/${encodeURIComponent(id)}`),
  place: (rating: number) => call<{ rank: number; total: number }>(`/api/standing?rating=${rating}`),
  reset: (all: boolean) => call<{ rev: number }>("/api/account/reset", { scope: all ? "all" : "records" }),
  ranking: (league: LeagueKey | null) => call<{ rows: import("@/lib/account/sync").RankRow[]; mine: MyRank | null; total: number }>(`/api/ranking${league ? `?league=${league}` : ""}`),
};

type Pushed = { reply: Reply<SyncReply>; save: Save | null; link: Link };
async function push(link: Link, guest: string, save: Save | null, pull: boolean): Promise<Pushed> {
  const { matches = [], ...state } = save ?? ({} as Save);
  const send = save && !pull;
  // 이미 올린 경기는 다시 보내지 않는다. 같은 시각의 경기는 겹쳐 보내고 서버가 ID 로 거른다.
  const reply = await call<SyncReply>("/api/account/sync", { account: link.id, rev: link.rev, guest, state: send ? state : null, matches: send ? matches.filter((m) => m.at >= link.upto) : [] });
  if (!reply.ok) return { reply, save: null, link };
  const got = reply.data.save ? parseSave(JSON.stringify(reply.data.save)) : null, next = got?.kind === "ok" ? got.save : null;
  const newest = Math.max(link.upto, ...(next ?? (send ? save : null))?.matches.slice(0, 1).map((m) => m.at) ?? []);
  return { reply, save: next, link: { ...link, rev: reply.data.rev, dirty: false, upto: newest } };
}

/** clear: 이 기기에 다른 계정의 기록이 남아 있었고 새 계정은 비어 있어, 새로 시작해야 한다 */
export type JoinResult = { save: Save | null; info: Merged | null; clear: boolean };
const RETRY = [5_000, 30_000, 120_000, 600_000];
/** 계정 동기화. 게스트(link 없음)면 아무것도 보내지 않는다. 실패해도 플레이를 막지 않고 나중에 다시 보낸다. */
export function useAccount({ save, guest, idle, apply }: { save: Save | null; guest: string; idle: boolean; apply: (v: Save) => void }) {
  const [link, setLink] = useState<Link | null>(readLink);
  const [rank, setRank] = useState<MyRank | null>(null);
  const [state, setState] = useState<"ok" | "waiting" | "expired">("ok");
  const [fails, setFails] = useState(0);
  const latest = useRef({ save, link, idle }), busy = useRef(false), opened = useRef(false);
  useEffect(() => { latest.current = { save, link, idle }; });

  const keep = useCallback((l: Link | null) => {
    if (l) write(LINK_KEY, JSON.stringify(l));
    else erase(LINK_KEY);
    latest.current = { ...latest.current, link: l };
    setLink(l);
  }, []);
  /** 저장본이 바뀌었으니 다음에 올린다 */
  const touch = useCallback(() => {
    const l = latest.current.link;
    if (l && !l.dirty) keep({ ...l, dirty: true });
  }, [keep]);

  const run = useCallback(async (): Promise<boolean> => {
    const { link: l, save: sent } = latest.current;
    if (!l || busy.current) return false;
    busy.current = true;
    const r = await push(l, guest, sent, !l.dirty);
    busy.current = false;
    const now = latest.current;
    if (now.link?.id !== l.id) return false;
    if (!r.reply.ok) {
      if (r.reply.status === 401) setState("expired");
      else {
        setState("waiting");
        setFails((n) => n + 1);
      }
      return false;
    }
    setRank(r.reply.data.rank);
    setState("ok");
    setFails(0);
    if (r.save) {
      // 기다리는 사이에 경기를 시작했거나 저장본이 바뀌었으면 덮어쓰지 않고, 다음에 다시 합친다.
      if (now.save !== sent || !now.idle) {
        keep({ ...l, dirty: true });
        return false;
      }
      apply(r.save);
      keep(r.link);
    } else keep({ ...r.link, dirty: now.save !== sent });
    return true;
  }, [apply, guest, keep]);

  const ready = !!link && state !== "expired" && idle, id = link?.id, dirty = !!link?.dirty;
  useEffect(() => {
    // 열 때 한 번은 다른 기기에서 바뀐 것이 있는지 받아 온다.
    if (!ready || (!dirty && opened.current)) return;
    const wait = fails ? RETRY[Math.min(fails, RETRY.length) - 1] : opened.current ? 1_000 : 0;
    const timer = setTimeout(() => { opened.current = true; void run(); }, wait);
    return () => clearTimeout(timer);
  }, [ready, id, dirty, fails, save, run]);
  useEffect(() => {
    const online = () => { if (latest.current.link?.dirty) void run(); };
    // 다른 기기에서 하고 돌아왔을 때 그 기록을 받아 온다.
    const back = () => { if (!document.hidden && latest.current.idle) void run(); };
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", back);
    };
  }, [run]);

  /** 가입 · 로그인 직후: 이 기기의 기록을 계정과 합친다. */
  const join = useCallback(async (me: Me): Promise<JoinResult | null> => {
    const { save: mine, link: old } = latest.current;
    // 다른 계정에서 내려받은 기록이 남아 있으면 이 계정에 섞지 않는다.
    const foreign = !!old && old.id !== me.id;
    const start: Link = old && !foreign ? { ...old, nickname: me.nickname } : { id: me.id, nickname: me.nickname, rev: -1, dirty: true, upto: 0 };
    const r = await push(start, guest, mine, foreign || !mine);
    setState("ok");
    setFails(0);
    opened.current = true;
    if (!r.reply.ok) {
      // 다른 계정의 기록이 남은 기기라면 이어 두지 않는다. 다시 로그인하면 된다.
      if (foreign) setState("expired");
      else {
        keep(start);
        setFails(1);
      }
      return null;
    }
    setRank(r.reply.data.rank);
    keep(r.link);
    if (r.save) apply(r.save);
    return { save: r.save ?? (foreign ? null : mine), info: r.reply.data.info, clear: foreign && !r.save };
  }, [apply, guest, keep]);

  return { link, rank, state, touch, run, join, keep };
}
export type Account = ReturnType<typeof useAccount>;
