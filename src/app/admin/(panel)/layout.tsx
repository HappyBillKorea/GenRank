import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/admin/actions";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "관리자", robots: { index: false, follow: false } };

const NAV = [
  ["/admin", "영업 대상"],
  ["/admin/drafts", "시안"],
  ["/admin/leads", "신청·리드"],
  ["/admin/dangol", "단골집"],
  ["/admin/operations", "전환·운영"],
] as const;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="admin flex min-h-full flex-1 flex-col bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3">
          <span className="font-bold text-ink">관리자</span>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-sub">
            {NAV.map(([href, label]) => (
              <Link key={href} href={href} className="hover:text-brand">
                {label}
              </Link>
            ))}
          </nav>
          <form action={logout} className="ml-auto">
            <button type="submit" className="text-sm text-sub underline">
              로그아웃
            </button>
          </form>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-5 py-6">{children}</div>
    </div>
  );
}
