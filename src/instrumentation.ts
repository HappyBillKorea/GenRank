// 서버 시작 시 1회 실행된다. 수집 스케줄러를 켠다.
// 기본값: 운영(NODE_ENV=production)에서만 켠다. PREFETCH_SCHEDULER=1 / 0 으로 강제할 수 있다.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const flag = process.env.PREFETCH_SCHEDULER;
  const enabled = flag ? flag !== "0" : process.env.NODE_ENV === "production";
  if (!enabled || !process.env.DATABASE_URL) return;
  const { startScheduler } = await import("@/lib/scheduler");
  startScheduler();
}
