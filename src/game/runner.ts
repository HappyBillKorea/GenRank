// 경기 진행기. 경기 시계(t) 하나로 이벤트 · 연출 · 쿨다운 · 예약 · 종료를 모두 돌린다.
// 화면은 step 을 프레임마다 부르고 상태를 그리기만 한다. 탭이 숨겨지면 step 이 불리지 않으므로 시계도 연출도 같은 곳에서 멈춘다.
import { choose, clutchOf, type Choice, type Clutch } from "./clutch";
import { CLUTCH_AT, CLUTCH_SECONDS, CLUTCH_SLOW, MATCH_SECONDS } from "./config";
import { attack, attackOn, changeFormation, FORMATIONS, substitute, type Formation, type Intervention, type Match, type MatchEvent, type Side } from "./engine";
import { advance, createScene, isShot, type Scene } from "./motion";

export type Order = { kind: "sub"; out: string; inn: string; label: string } | { kind: "formation"; f: Formation };
/** 감독이 한 일의 기록. 이것만 있으면 replay.ts 가 같은 경기를 다시 계산한다. */
export type Act = { t: number } & ({ k: "sub"; out: string; inn: string } | { k: "formation"; f: Formation } | { k: "offer" } | { k: "pick"; i: number });
export type Note = { title: string; text: string; at: number };
export type Line = { e: MatchEvent; at: number };

/** 화면이 한 번에 넘길 수 있는 가장 긴 실제 시간(초). 잠깐 멈췄다 돌아와도 건너뛰지 않는다. */
const MAX_FRAME = 0.1;
const STEP = 1 / 60;

/** 남은 경기를 같은 규칙으로 끝까지 계산한다. 난수 상태가 경기 안에 있어, 더 개입하지 않았을 때와 결과가 같다. */
export function playOut(m: Match): Match {
  let x = structuredClone(m);
  while (x.schedule.length) x = attackOn(x, x.schedule[0]);
  return x;
}

export class MatchRunner {
  m: Match;
  /** 경기 시계(초) */
  t = 0;
  speed: 1 | 2 = 1;
  over = false;
  scene: Scene;
  /** 화면에 서 있는 구성. 슛 연출 중에는 바뀌지 않는다. */
  lineup: Match;
  /** 화면에 드러난 이벤트(중계). 최근 것이 뒤 */
  feed: Line[] = [];
  score: Record<Side, number> = { home: 0, away: 0 };
  /** 연출이 끝나면 적용할 감독 지시 */
  orders: Order[] = [];
  note: Note | null = null;
  /** 지금 고르는 승부처와 남은 실제 시간(초) */
  clutch: (Clutch & { left: number }) | null = null;
  /** 감독이 한 일을 한 순서대로 */
  log: Act[] = [];
  private clutches: string[] = [];
  /** 교체 창 등을 보고 있으면 승부처를 띄우지 않는다 */
  private away = false;
  /** 바뀔 때마다 오르는 번호. React 는 이것으로 다시 그린다. */
  version = 0;
  private hidden: MatchEvent[] = [];
  private peeked: Match | null = null;
  private expect: Side | null = null;
  private tick = 0;

  constructor(m: Match, private rnd: () => number = Math.random) {
    this.m = m;
    this.lineup = m;
    this.scene = createScene(m);
  }
  setSpeed(v: 1 | 2) { this.speed = v; }
  setAway(v: boolean) { this.away = v; }
  /** 슛 · 선방 · 골 연출이 재생 중인지 */
  get busy() { return this.scene.play != null; }
  /** 경기 시간은 끝났고 마지막 연출만 남은 상태 */
  get closing() { return this.t >= MATCH_SECONDS; }

  /** 실제로 흐른 real 초만큼 진행한다. 배속은 시계와 연출에 똑같이 곱한다. */
  step(real: number) {
    const passed = Math.min(Math.max(real, 0), MAX_FRAME);
    if (this.clutch && (this.clutch.left -= passed) <= 0) this.pick(null);
    // 승부처에서는 시계와 연출이 함께 느려진다.
    let left = passed * (this.clutch ? CLUTCH_SLOW : this.speed);
    while (left > 1e-6 && !this.over) {
      const dt = Math.min(STEP, left);
      left -= dt;
      this.advance(dt);
    }
  }
  private advance(dt: number) {
    this.t = Math.min(MATCH_SECONDS, this.t + dt);
    while (this.m.schedule.length && this.m.schedule[0] <= this.t) {
      const from = this.m.events.length;
      this.m = attack(this.m, this.m.schedule[0]);
      for (const e of this.m.events.slice(from)) (isShot(e) ? this.scene.queue : this.hidden).push(e);
    }
    this.offer();
    const seen = advance(this.scene, this.lineup, dt, this.next(), this.rnd);
    if (seen) {
      if (seen.kind === "goal") this.score[seen.side] += 1;
      this.say(seen);
    }
    if (!this.scene.play) {
      this.obey();
      if (!this.scene.queue.length) {
        // 상대 교체처럼 연출 중에 정해진 일은 연출이 끝난 뒤 보여 준다.
        if (this.lineup !== this.m) this.lineup = this.m;
        for (const e of this.hidden.splice(0)) this.say(e);
        if (this.closing) {
          this.over = true;
          this.version += 1;
        }
      }
    }
    if (this.note && this.t - this.note.at > 4.5) [this.note, this.version] = [null, this.version + 1];
    // 시계 표시와 체력 막대는 0.1초마다 다시 그리면 충분하다.
    const tick = Math.floor(this.t * 10);
    if (tick !== this.tick) [this.tick, this.version] = [tick, this.version + 1];
  }
  private say(e: MatchEvent) {
    this.feed = [...this.feed, { e, at: this.t }];
    this.version += 1;
  }
  /** 곧 공격할 팀만 미리 본다(결과는 감독이 개입하면 다시 계산된다). */
  private next(): Side | null {
    if (this.peeked !== this.m) {
      this.peeked = this.m;
      const at = this.m.schedule[0];
      this.expect = at == null ? null : (attack(this.m, at).events.find((e) => e.t === at && isShot(e))?.side ?? null);
    }
    return this.m.schedule[0] != null && this.m.schedule[0] - this.t < 1.9 ? this.expect : null;
  }

  /** 우리 공격 직전이면 승부처를 띄운다. */
  private offer() {
    const at = CLUTCH_AT[this.clutches.length], next = this.m.schedule[0];
    if (at == null || this.t < at || next == null || this.clutch || this.away || this.busy || this.scene.queue.length || this.orders.length) return;
    if (next - this.t > 0.9 || next - this.t < 0.7 || this.next() !== "home") return;
    this.clutch = { ...clutchOf(this.m, this.clutches.length, this.clutches), left: CLUTCH_SECONDS };
    this.clutches = [...this.clutches, this.clutch.title];
    this.log.push({ t: this.t, k: "offer" });
    this.version += 1;
  }
  /** 승부처에서 고른다. null 이면 아무 효과 없이 이어 간다. */
  pick(c: Choice | null) {
    if (!this.clutch) return;
    if (c) {
      this.log.push({ t: this.t, k: "pick", i: this.clutch.choices.indexOf(c) });
      this.m = choose(this.m, c);
      if (!this.scene.queue.length) this.lineup = this.m;
      this.note = { title: c.name, text: `이번 공격 득점 확률 ${pct(this.clutch.now)} → ${pct(c.p)} · ${c.cost}`, at: this.t };
    }
    this.clutch = null;
    this.version += 1;
  }

  /** 감독 지시. 슛 연출 중이면 예약해 두고 끝난 직후 적용한다. */
  order(o: Order) {
    if (this.closing || this.over) return;
    // 같은 종류의 포메이션 예약은 마지막에 누른 것만 남긴다.
    this.orders = [...this.orders.filter((x) => !(o.kind === "formation" && x.kind === "formation")), o];
    this.version += 1;
    if (!this.busy) this.obey();
  }
  private obey() {
    for (const o of this.orders.splice(0)) {
      this.log.push(o.kind === "formation" ? { t: this.t, k: "formation", f: o.f } : { t: this.t, k: "sub", out: o.out, inn: o.inn });
      const r = o.kind === "formation" ? changeFormation(this.m, o.f, this.t) : substitute(this.m, o.out, o.inn, this.t);
      this.version += 1;
      if (!r) continue;
      this.m = r.match;
      if (!this.scene.queue.length) this.lineup = r.match;
      this.note = { title: `${o.kind === "formation" ? `${FORMATIONS[o.f].name} 전환` : `${o.label} 투입`} — ${headline(r)}`, text: `득점 ${pct(r.before.score)} → ${pct(r.after.score)} · 실점 ${pct(r.before.concede)} → ${pct(r.after.concede)} · 공격권 ${Math.round(r.before.share * 100)}→${Math.round(r.after.share * 100)}%`, at: this.t };
      this.say(r.match.events.at(-1)!);
    }
  }
  /** 결과 바로보기: 예약한 지시를 적용하고 남은 경기를 계산한다. */
  finish(): Match {
    this.clutch = null;
    this.obey();
    this.m = playOut(this.m);
    this.over = true;
    this.version += 1;
    return this.m;
  }
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const word = (a: number, b: number) => (Math.abs(b - a) < 0.0005 ? "유지" : b > a ? "상승" : "하락");
/** 개입으로 좋아진 쪽을 먼저 알린다. 좋아진 것이 없으면 득점 확률의 변화를 그대로 알린다. */
const headline = ({ before: b, after: a }: Intervention) => (a.score <= b.score && a.concede < b.concede - 0.0005 ? "실점 확률 하락" : `득점 확률 ${word(b.score, a.score)}`);
