"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Radio, Sprout } from "lucide-react";
import { feedLine } from "@/lib/dangol-core";
import type { FeedData } from "@/lib/dangol-feed";
import { AiBadge } from "@/components/dangol/AiBadge";

/**
 * 실시간 피드: 방금 찍힌 단골집을 익명으로 보여 준다(누가 찍었는지는 저장하지 않는다).
 * 서버가 그려 준 목록으로 시작하고, 화면이 보이는 동안 20초마다 새로 받아 온다.
 * 비어 있으면 빈 화면 대신 "첫 번째로 찍어보세요"를 보여 준다. 예시·가짜 항목은 넣지 않는다.
 * "방금/5분 전"은 목록을 만든 시각(data.now)을 기준으로 적는다(서버와 브라우저의 표기가 어긋나지 않게).
 */
export function LiveFeed({ initial, take = 12, ctaHref }: { initial: FeedData; take?: number; ctaHref: string }) {
  const [data, setData] = useState(initial);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/dangol/feed", { cache: "no-store" });
        if (!res.ok) return;
        const next = (await res.json()) as FeedData;
        if (alive) setData(next);
      } catch {
        /* 다음 차례에 다시 받는다 */
      }
    };
    const t = setInterval(load, 20_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const items = data.items.slice(0, take);
  if (items.length === 0)
    return (
      <div className="rounded-[20px] border-2 border-dashed border-mute bg-white/60 p-5 text-center" data-feed="empty">
        <Sprout size={26} className="mx-auto text-brand" aria-hidden />
        <p className="mt-2 text-lg font-extrabold leading-snug text-ink">
          아직 아무도 단골집을 안 찍었어요.
          <br />
          첫 번째로 찍어보세요
        </p>
        <Link href={ctaHref} className="link mt-2 inline-flex min-h-11 items-center gap-1 text-[15px]">
          내 단골집 찍으러 가기
          <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
    );

  return (
    <ul className="space-y-2" data-feed="list" aria-live="polite">
      {items.map((it) => (
        <li key={`${it.id}:${it.lastSeenAt}`} className="animate-rise">
          <Link href={`/dangol/shop/${it.id}`} className="flex items-start gap-3 rounded-2xl bg-white px-4 py-3 shadow-card">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
              <Radio size={18} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] leading-snug text-sub" data-feed-line>
                {feedLine(it, data.now)}
              </span>
              <span className="block truncate text-[17px] font-extrabold text-ink" data-feed-name>
                {it.name}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-sub">
                <AiBadge status={it.status} />
                <span className="truncate">{it.categoryName}</span>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
