import type { Metadata } from "next";
import { SavedList } from "@/components/SavedList";

export const metadata: Metadata = {
  title: "저장한 검증",
  description: "저장해 둔 구매 전 검증을 이번 주 GenRank.com 측정 자료로 다시 계산해, 저장할 때와 위험도가 어떻게 달라졌는지 보여 드려요.",
};

export default function SavedPage() {
  return (
    <main className="wrap grid gap-6 py-8 sm:py-12">
      <header className="grid gap-2">
        <h1 className="text-[30px] font-extrabold tracking-[-0.03em]">저장한 검증</h1>
        <p className="text-sub">이 브라우저에 저장한 검증이에요. GenRank 순위가 바뀐 주에 다시 열면 위험도가 어떻게 달라졌는지 보여 드려요.</p>
      </header>
      <SavedList />
    </main>
  );
}
