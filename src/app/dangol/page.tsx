import { redirect } from "next/navigation";

// 단골집 지도는 이제 메인 화면(/)이다. 예전 주소로 들어오면 메인으로 보낸다.
export const dynamic = "force-dynamic";

export default async function DangolHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const dong = typeof sp.dong === "string" && /^\d{10}$/.test(sp.dong) ? sp.dong : null;
  redirect(dong ? `/?dong=${dong}` : "/");
}
