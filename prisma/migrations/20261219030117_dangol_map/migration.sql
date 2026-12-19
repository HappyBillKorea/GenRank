-- CreateTable
CREATE TABLE "dangol_shops" (
    "id" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category_key" TEXT NOT NULL,
    "region_code" TEXT NOT NULL,
    "sido_code" TEXT NOT NULL,
    "sgg_code" TEXT NOT NULL,
    "region_name" TEXT NOT NULL,
    "dong_name" TEXT NOT NULL,
    "ai_status" TEXT NOT NULL DEFAULT 'unchecked',
    "entity_id" TEXT,
    "ai_categories" JSONB NOT NULL DEFAULT '[]',
    "rank" INTEGER,
    "coverage" INTEGER,
    "week_start" TEXT,
    "mentions_4w" INTEGER,
    "trials_4w" INTEGER,
    "questions" INTEGER,
    "lookups" INTEGER NOT NULL DEFAULT 1,
    "first_in_dong" BOOLEAN NOT NULL DEFAULT false,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checked_at" TIMESTAMP(3),

    CONSTRAINT "dangol_shops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dangol_guards" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dangol_guards_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "dangol_shops_hidden_lookups_idx" ON "dangol_shops"("hidden", "lookups");

-- CreateIndex
CREATE INDEX "dangol_shops_hidden_last_seen_at_idx" ON "dangol_shops"("hidden", "last_seen_at");

-- CreateIndex
CREATE INDEX "dangol_shops_hidden_sgg_code_idx" ON "dangol_shops"("hidden", "sgg_code");

-- CreateIndex
CREATE INDEX "dangol_shops_hidden_sido_code_idx" ON "dangol_shops"("hidden", "sido_code");

-- CreateIndex
CREATE UNIQUE INDEX "dangol_shops_name_key_category_key_region_code_key" ON "dangol_shops"("name_key", "category_key", "region_code");

-- CreateIndex
CREATE INDEX "dangol_guards_expires_at_idx" ON "dangol_guards"("expires_at");
