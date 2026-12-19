-- AlterTable
ALTER TABLE "category_cache" ADD COLUMN     "leader" JSONB;

-- CreateTable
CREATE TABLE "shop_ranks" (
    "id" TEXT NOT NULL,
    "name_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category_key" TEXT NOT NULL,
    "week_start" TEXT NOT NULL,
    "rank" INTEGER,
    "coverage" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shop_ranks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shop_ranks_name_key_category_key_week_start_key" ON "shop_ranks"("name_key", "category_key", "week_start");
