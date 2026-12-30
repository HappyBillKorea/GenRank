-- 오늘의 경기 전국 순위. 하루에 기기 하나, 계정 하나마다 한 줄만 남는다.
CREATE TABLE "daily_entries" (
    "id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "week" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "account_id" TEXT,
    "nickname" TEXT,
    "us" INTEGER NOT NULL,
    "them" INTEGER NOT NULL,
    "rating" DOUBLE PRECISION NOT NULL,
    "score" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_entries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "daily_entries_day_device_key" ON "daily_entries"("day", "device");
CREATE UNIQUE INDEX "daily_entries_day_account_id_key" ON "daily_entries"("day", "account_id");
CREATE INDEX "daily_entries_day_week_score_idx" ON "daily_entries"("day", "week", "score");
ALTER TABLE "daily_entries" ADD CONSTRAINT "daily_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
