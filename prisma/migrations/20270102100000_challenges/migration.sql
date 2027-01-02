-- 경기 결과마다 생기는 도전 주소. 선수 구성과 난수를 그대로 두어 누가 언제 열어도 같은 조건이다.
CREATE TABLE "challenges" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "week" TEXT NOT NULL,
    "day" TEXT,
    "home_id" TEXT NOT NULL,
    "away_id" TEXT NOT NULL,
    "start" JSONB NOT NULL,
    "us" INTEGER NOT NULL,
    "them" INTEGER NOT NULL,
    "rating" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenges_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "challenges_created_at_idx" ON "challenges"("created_at");
ALTER TABLE "daily_entries" ADD COLUMN "link" TEXT;
