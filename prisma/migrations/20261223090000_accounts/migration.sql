-- 감독 계정. 비밀번호는 argon2id 해시만, 세션은 토큰의 SHA-256 만 저장한다.
CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "nickname_key" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "agreed_at" TIMESTAMP(3) NOT NULL,
    "policy_date" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rev" INTEGER NOT NULL DEFAULT 0,
    "save" JSONB,
    "guests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "games" INTEGER NOT NULL DEFAULT 0,
    "win" INTEGER NOT NULL DEFAULT 0,
    "draw" INTEGER NOT NULL DEFAULT 0,
    "loss" INTEGER NOT NULL DEFAULT 0,
    "points" INTEGER NOT NULL DEFAULT 0,
    "league_tier" INTEGER NOT NULL DEFAULT 0,
    "league_rank" INTEGER,
    "unlocked" TEXT[] DEFAULT ARRAY[]::TEXT[],
    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "accounts_nickname_key_key" ON "accounts"("nickname_key");
CREATE UNIQUE INDEX "accounts_email_key" ON "accounts"("email");
CREATE INDEX "accounts_points_idx" ON "accounts"("points");
CREATE INDEX "accounts_last_seen_at_idx" ON "accounts"("last_seen_at");

CREATE TABLE "account_matches" (
    "account_id" TEXT NOT NULL,
    "match_id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "outcome" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    CONSTRAINT "account_matches_pkey" PRIMARY KEY ("account_id", "match_id")
);
CREATE INDEX "account_matches_account_id_at_idx" ON "account_matches"("account_id", "at");
ALTER TABLE "account_matches" ADD CONSTRAINT "account_matches_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "account_sessions" (
    "token_hash" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "account_sessions_pkey" PRIMARY KEY ("token_hash")
);
CREATE INDEX "account_sessions_account_id_idx" ON "account_sessions"("account_id");
ALTER TABLE "account_sessions" ADD CONSTRAINT "account_sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "login_attempts" (
    "email_hash" TEXT NOT NULL,
    "fails" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("email_hash")
);
