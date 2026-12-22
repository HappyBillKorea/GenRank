import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap grid grid-cols-1 gap-3 py-16">
      <h1 className="text-[28px] font-extrabold">찾는 화면이 없어요</h1>
      <p className="text-sub">제품군 이름이 GenRank 목록과 다르거나, 지워진 검증일 수 있어요.</p>
      <Link href="/" className="link w-fit">
        처음으로
      </Link>
    </main>
  );
}
