-- 경기마다 어느 카테고리 리그였는지. 리그가 나뉘기 전의 경기는 모두 오픈 리그다.
ALTER TABLE "account_matches" ADD COLUMN "league" TEXT NOT NULL DEFAULT 'open';
CREATE INDEX "account_matches_league_account_id_idx" ON "account_matches"("league", "account_id");
