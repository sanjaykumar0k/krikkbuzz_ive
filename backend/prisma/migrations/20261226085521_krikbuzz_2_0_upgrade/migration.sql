-- AlterTable
ALTER TABLE "User" ADD COLUMN     "fanLevel" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "xpPoints" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Achievement" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "requiredCondition" TEXT NOT NULL,
    "xpReward" INTEGER NOT NULL DEFAULT 50,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Achievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserAchievement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "achievementId" TEXT NOT NULL,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserAchievement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FanReaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "matchId" TEXT NOT NULL,
    "ballSeq" INTEGER,
    "reactionType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FanReaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FanPoll" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FanPoll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FanPollVote" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "selectedOption" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FanPollVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchPredictionAnalytics" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "innings" INTEGER NOT NULL,
    "over" INTEGER NOT NULL,
    "predictedScore" INTEGER NOT NULL,
    "teamAProbability" DOUBLE PRECISION NOT NULL,
    "teamBProbability" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchPredictionAnalytics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShotLocation" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "ballId" TEXT NOT NULL,
    "batsman" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "runs" INTEGER NOT NULL,
    "isSimulated" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShotLocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Achievement_name_key" ON "Achievement"("name");

-- CreateIndex
CREATE INDEX "UserAchievement_userId_idx" ON "UserAchievement"("userId");

-- CreateIndex
CREATE INDEX "UserAchievement_achievementId_idx" ON "UserAchievement"("achievementId");

-- CreateIndex
CREATE UNIQUE INDEX "UserAchievement_userId_achievementId_key" ON "UserAchievement"("userId", "achievementId");

-- CreateIndex
CREATE INDEX "FanReaction_matchId_createdAt_idx" ON "FanReaction"("matchId", "createdAt");

-- CreateIndex
CREATE INDEX "FanReaction_matchId_reactionType_idx" ON "FanReaction"("matchId", "reactionType");

-- CreateIndex
CREATE INDEX "FanReaction_userId_idx" ON "FanReaction"("userId");

-- CreateIndex
CREATE INDEX "FanPoll_matchId_status_idx" ON "FanPoll"("matchId", "status");

-- CreateIndex
CREATE INDEX "FanPollVote_pollId_idx" ON "FanPollVote"("pollId");

-- CreateIndex
CREATE INDEX "FanPollVote_userId_idx" ON "FanPollVote"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FanPollVote_pollId_userId_key" ON "FanPollVote"("pollId", "userId");

-- CreateIndex
CREATE INDEX "MatchPredictionAnalytics_matchId_innings_over_idx" ON "MatchPredictionAnalytics"("matchId", "innings", "over");

-- CreateIndex
CREATE UNIQUE INDEX "MatchPredictionAnalytics_matchId_innings_over_key" ON "MatchPredictionAnalytics"("matchId", "innings", "over");

-- CreateIndex
CREATE UNIQUE INDEX "ShotLocation_ballId_key" ON "ShotLocation"("ballId");

-- CreateIndex
CREATE INDEX "ShotLocation_matchId_batsman_idx" ON "ShotLocation"("matchId", "batsman");

-- CreateIndex
CREATE INDEX "ShotLocation_matchId_region_idx" ON "ShotLocation"("matchId", "region");

-- CreateIndex
CREATE INDEX "User_xpPoints_idx" ON "User"("xpPoints");

-- AddForeignKey
ALTER TABLE "UserAchievement" ADD CONSTRAINT "UserAchievement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserAchievement" ADD CONSTRAINT "UserAchievement_achievementId_fkey" FOREIGN KEY ("achievementId") REFERENCES "Achievement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanReaction" ADD CONSTRAINT "FanReaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanReaction" ADD CONSTRAINT "FanReaction_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanPoll" ADD CONSTRAINT "FanPoll_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanPollVote" ADD CONSTRAINT "FanPollVote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "FanPoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FanPollVote" ADD CONSTRAINT "FanPollVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchPredictionAnalytics" ADD CONSTRAINT "MatchPredictionAnalytics_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShotLocation" ADD CONSTRAINT "ShotLocation_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShotLocation" ADD CONSTRAINT "ShotLocation_ballId_fkey" FOREIGN KEY ("ballId") REFERENCES "Ball"("id") ON DELETE CASCADE ON UPDATE CASCADE;
