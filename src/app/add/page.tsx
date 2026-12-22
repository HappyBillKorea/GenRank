import type { Metadata } from "next";
import { LinkForm } from "@/components/LinkForm";

export const metadata: Metadata = { title: "제품 정보 읽기", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// 쇼핑 앱의 '공유'(manifest 의 share_target)나 PC 북마크 버튼으로 들어오는 곳. 받은 값으로 바로 확인을 시작한다.
export default async function AddPage({ searchParams }: Props) {
  const sp = await searchParams;
  const parts = ["title", "text", "url"].map((k) => sp[k]).filter((v): v is string => typeof v === "string" && !!v.trim());
  // 같은 이름이 title 과 text 에 함께 오면 한 번만 쓴다.
  const text = parts.filter((p, i) => !parts.some((q, j) => j !== i && q.includes(p) && (q !== p || j < i))).join(" ").slice(0, 3000);
  return (
    <main className="wrap grid grid-cols-1 gap-6 py-8 sm:py-14">
      <h1 className="text-[28px] font-extrabold tracking-[-0.03em]">제품 정보를 읽고 있어요</h1>
      <div className="panel p-5 sm:p-7">
        <LinkForm initialText={text} auto />
      </div>
    </main>
  );
}
