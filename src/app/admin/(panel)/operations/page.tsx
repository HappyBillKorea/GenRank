import Link from "next/link";
import { adminFetchCategory, setBusinessStatus, syncLists, togglePrefetch } from "@/app/admin/actions";
import { LIMITS } from "@/config/site";
import { requireAdmin } from "@/lib/auth";
import { searchCategoryOptions } from "@/lib/categories";
import { prisma } from "@/lib/db";
import { getBudget, startOfKstDay } from "@/lib/genrank/budget";
import { Notice, fmtDate } from "@/components/admin/Notice";
import { ConfirmButton } from "@/components/admin/ui";

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-canvas p-4">
      <p className="text-xs font-semibold text-sub">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
      {sub && <p className="text-xs text-sub">{sub}</p>}
    </div>
  );
}

// B4. 전환·운영 관리
export default async function OperationsPage({ searchParams }: { searchParams: Promise<{ notice?: string; q?: string }> }) {
  await requireAdmin();
  const { notice, q } = await searchParams;
  const [budget, claudeToday, targets, convertible, published, recentCalls, states, found] = await Promise.all([
    getBudget(),
    prisma.apiCallLog.count({ where: { provider: "claude", createdAt: { gte: startOfKstDay() } } }),
    prisma.category.findMany({ where: { prefetch: true }, orderBy: { nameKo: "asc" } }),
    prisma.business.findMany({
      where: { status: "draft", OR: [{ applications: { some: { status: "contracted" } } }, { prospects: { some: { status: "contracted" } } }] },
      orderBy: { createdAt: "desc" },
    }),
    prisma.business.findMany({ where: { status: "published" }, orderBy: { createdAt: "desc" } }),
    prisma.apiCallLog.findMany({ orderBy: { createdAt: "desc" }, take: 15 }),
    prisma.appState.findMany(),
    q ? searchCategoryOptions(q) : Promise.resolve([]),
  ]);
  const caches = await prisma.categoryCache.findMany({ where: { categoryKey: { in: targets.map((t) => t.key) } }, select: { categoryKey: true, weekStart: true, fetchedAt: true } });
  const cacheOf = new Map(caches.map((c) => [c.categoryKey, c]));
  const state = new Map(states.map((s) => [s.key, s.value]));
  const unresolved = (state.get("prefetch_unresolved") as string[] | undefined) ?? [];
  const targetKeys = new Set(targets.map((t) => t.key));

  return (
    <div className="space-y-8">
      <Notice text={notice} />

      <section>
        <h1 className="text-xl font-bold text-ink">오늘 GenRank 호출</h1>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="오늘 호출 / 예산" value={`${budget.usedToday} / ${LIMITS.genrankDailyTotal}`} sub={`남은 예산 ${budget.remainingToday}건`} />
          <Stat label="카테고리 배치" value={`${budget.usedBatch} / ${LIMITS.genrankDailyBatch}`} sub={`남음 ${budget.remainingBatch}건`} />
          <Stat label="업체 검색(사용자)" value={`${budget.usedUser} / ${LIMITS.genrankDailyUser}`} sub={`남음 ${budget.remainingUser}건`} />
          <Stat label="이번 달" value={`${budget.usedMonth} / ${LIMITS.genrankMonthlyTotal}`} sub={`남음 ${budget.remainingMonth}건`} />
          <Stat label="오늘 Claude 호출" value={`${claudeToday}`} sub="시안 문구 생성" />
        </div>
        <p className="mt-2 text-xs text-sub">
          하루·월 예산은 한국 시간(KST) 자정에 초기화됩니다. 예산이 소진되어도 캐시 기반 1단계 확인은 계속 동작하고, 상세 조회는 신청 접수로 안내됩니다.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-bold text-ink">홈페이지 전환</h2>
        <p className="mt-1 text-sm text-sub">계약된 시안을 실제 홈페이지로 전환합니다: 점검·가격 블록 제거, FAQ 정식 반영, 검색 노출 허용.</p>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[560px] text-left text-sm">
            <tbody className="divide-y divide-line">
              {convertible.length === 0 && published.length === 0 && (
                <tr>
                  <td className="px-3 py-8 text-center text-sub">계약 상태인 시안이 없습니다. 신청·리드 또는 영업 대상에서 상태를 ‘계약’으로 바꾸면 여기에 나타납니다.</td>
                </tr>
              )}
              {convertible.map((b) => (
                <tr key={b.id}>
                  <td className="px-3 py-2.5">
                    <Link href={`/admin/drafts/${b.id}`} className="font-semibold text-brand underline">{b.name}</Link>
                    <span className="ml-2 text-xs text-sub">계약됨 · 시안 상태</span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <form action={setBusinessStatus} className="inline">
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="status" value="published" />
                      <input type="hidden" name="back" value="/admin/operations" />
                      <ConfirmButton message={`‘${b.name}’ 시안을 실제 홈페이지로 전환합니다.`} className="btn btn-primary btn-sm">홈페이지로 전환</ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
              {published.map((b) => (
                <tr key={b.id}>
                  <td className="px-3 py-2.5">
                    <Link href={`/admin/drafts/${b.id}`} className="font-semibold text-brand underline">{b.name}</Link>
                    <a href={`/site/${b.slug}`} target="_blank" className="ml-2 text-xs text-brand underline">/site/{b.slug}</a>
                    <span className="ml-2 text-xs font-semibold text-brand">공개 중</span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <form action={setBusinessStatus} className="inline">
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="status" value="draft" />
                      <input type="hidden" name="back" value="/admin/operations" />
                      <button type="submit" className="btn btn-ghost btn-sm">시안으로 되돌리기</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-ink">카테고리 프리페치</h2>
          <form action={syncLists}>
            <button type="submit" className="btn btn-ghost btn-sm">카테고리·지역 목록 동기화 (2회 호출)</button>
          </form>
        </div>
        <p className="mt-1 text-sm text-sub">
          아래 업종은 배치(<code>npm run prefetch</code>, 매일 1회 실행)가 주 1회씩 순위·질문·참고 사이트 자료를 미리 수집합니다. 화면은 항상 이 캐시에서 읽습니다.
          {state.get("categories_synced_at") ? ` 목록 동기화: ${fmtDate(new Date(String(state.get("categories_synced_at"))))}` : " 아직 카테고리 목록을 동기화하지 않았습니다."}
        </p>
        {unresolved.length > 0 && <p className="mt-2 text-sm text-point-dark">카테고리를 찾지 못한 초기 키워드: {unresolved.join(", ")} — 아래 검색으로 직접 추가해 주세요.</p>}
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line bg-canvas text-xs text-sub">
              <tr>
                {["업종", "기준 주차", "마지막 수집", ""].map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {targets.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-3 py-8 text-center text-sub">프리페치 대상이 없습니다. 목록을 동기화한 뒤 업종을 추가해 주세요.</td>
                </tr>
              )}
              {targets.map((t) => {
                const c = cacheOf.get(t.key);
                return (
                  <tr key={t.key}>
                    <td className="px-3 py-2.5">
                      <span className="font-semibold text-ink">{t.nameKo}</span>
                      <span className="ml-2 text-xs text-sub">{t.key}</span>
                    </td>
                    <td className="px-3 py-2.5">{c?.weekStart ?? "-"}</td>
                    <td className="px-3 py-2.5">{c ? fmtDate(c.fetchedAt) : <span className="text-point-dark">미수집</span>}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-2">
                        <form action={adminFetchCategory}>
                          <input type="hidden" name="key" value={t.key} />
                          <input type="hidden" name="back" value="/admin/operations" />
                          <button type="submit" className="btn btn-ghost btn-sm">새로고침 (3회 호출)</button>
                        </form>
                        <form action={togglePrefetch}>
                          <input type="hidden" name="key" value={t.key} />
                          <input type="hidden" name="on" value="0" />
                          <button type="submit" className="btn btn-ghost btn-sm">제외</button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <form method="get" className="mt-3 flex gap-2">
          <input name="q" defaultValue={q ?? ""} className="input max-w-xs" placeholder="추가할 업종 검색" aria-label="추가할 업종 검색" />
          <button type="submit" className="btn btn-ghost">검색</button>
        </form>
        {q && (
          <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-white text-sm">
            {found.length === 0 && <li className="px-3 py-3 text-sub">일치하는 업종이 없습니다. (동기화된 카테고리 목록에서만 찾습니다)</li>}
            {found.map((o) => (
              <li key={o.key} className="flex items-center justify-between gap-3 px-3 py-2">
                <span>
                  {o.path} <span className="text-xs text-sub">{o.key}</span>
                </span>
                {targetKeys.has(o.key) ? (
                  <span className="text-xs text-sub">프리페치 중</span>
                ) : (
                  <form action={togglePrefetch}>
                    <input type="hidden" name="key" value={o.key} />
                    <input type="hidden" name="on" value="1" />
                    <button type="submit" className="btn btn-ghost btn-sm">프리페치에 추가</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-xl font-bold text-ink">최근 API 호출</h2>
        <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white text-sm">
          {recentCalls.length === 0 && <li className="px-3 py-4 text-sub">기록이 없습니다.</li>}
          {recentCalls.map((c) => (
            <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 px-3 py-2">
              <span className="text-xs text-sub">{fmtDate(c.createdAt)}</span>
              <span className="font-semibold text-ink">{c.provider}</span>
              <span className="break-all text-ink">{c.endpoint}</span>
              <span className="text-xs text-sub">{c.purpose}</span>
              {c.status != null && <span className={`text-xs ${c.status === 200 ? "text-brand" : "text-point-dark"}`}>{c.status || "실패"}</span>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
