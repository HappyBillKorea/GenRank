-- 구매 후회 방지 시뮬레이터: 새 표만 만든다.
-- 예전 서비스의 표(businesses, diagnoses, dangol_shops 등)는 지우지 않는다. 지우는 것은 되돌릴 수 없어 따로 확인 후 정리한다.

-- CreateTable
CREATE TABLE "gr_cache" (
    "key" TEXT NOT NULL,
    "body" JSONB,
    "status" INTEGER NOT NULL DEFAULT 200,
    "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gr_cache_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "checks" (
    "id" TEXT NOT NULL,
    "category_key" TEXT NOT NULL,
    "category_name" TEXT NOT NULL,
    "conditions" JSONB NOT NULL,
    "picked_id" TEXT,
    "snapshot" JSONB NOT NULL,
    "owner_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "check_votes" (
    "id" TEXT NOT NULL,
    "check_id" TEXT NOT NULL,
    "voter" TEXT NOT NULL,
    "choice" TEXT NOT NULL,
    "comment" TEXT,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "check_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "check_votes_check_id_voter_key" ON "check_votes"("check_id", "voter");

-- CreateIndex
CREATE INDEX "check_votes_check_id_created_at_idx" ON "check_votes"("check_id", "created_at");

-- AddForeignKey
ALTER TABLE "check_votes" ADD CONSTRAINT "check_votes_check_id_fkey" FOREIGN KEY ("check_id") REFERENCES "checks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
