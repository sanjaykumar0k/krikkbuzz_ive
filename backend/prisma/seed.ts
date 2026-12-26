import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { ExtraType, MatchStatus, PrismaClient, Role } from '@prisma/client';
import { ensureAchievementsSeeded } from '../src/services/gamification.service.js';
import { ensureDefaultPollsForMatch } from '../src/services/poll.service.js';
import { backfillShotLocationsForMatch } from '../src/services/shotMap.service.js';

const prisma = new PrismaClient();

const SALT_ROUNDS = 10;

async function main() {
  console.log('Seeding Krikbuzz Live database...');

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!';
  const adminPasswordHash = await bcrypt.hash(adminPassword, SALT_ROUNDS);
  const fanPasswordHash = await bcrypt.hash('password123', SALT_ROUNDS);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: 'Krikbuzz Admin',
      role: Role.ADMIN,
    },
    create: {
      name: 'Krikbuzz Admin',
      email: adminEmail,
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
    },
  });

  const fan1 = await prisma.user.upsert({
    where: { email: 'rohit.fan@krikbuzz.live' },
    update: {},
    create: {
      name: 'Aarav Sharma',
      email: 'rohit.fan@krikbuzz.live',
      passwordHash: fanPasswordHash,
      role: Role.FAN,
    },
  });

  const fan2 = await prisma.user.upsert({
    where: { email: 'priya.fan@krikbuzz.live' },
    update: {},
    create: {
      name: 'Priya Nair',
      email: 'priya.fan@krikbuzz.live',
      passwordHash: fanPasswordHash,
      role: Role.FAN,
    },
  });

  const fan3 = await prisma.user.upsert({
    where: { email: 'sam.fan@krikbuzz.live' },
    update: {},
    create: {
      name: 'Sam Collins',
      email: 'sam.fan@krikbuzz.live',
      passwordHash: fanPasswordHash,
      role: Role.FAN,
    },
  });

  // Always ensure the primary "demo" match exists.
  const demoMatch = await prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      name: 'India vs Australia - 1st T20I',
      teamA: 'India',
      teamB: 'Australia',
      status: MatchStatus.LIVE,
      totalOvers: 20,
      currentInnings: 1,
      currentScore: 19,
      wickets: 0,
      legalBalls: 12,
      battingTeam: 'India',
      bowlingTeam: 'Australia',
      striker: 'Rohit Sharma',
      nonStriker: 'Yashasvi Jaiswal',
      currentBowler: 'Pat Cummins',
      lastSeq: 12,
    },
  });

  // Seed initial 2 overs (12 legal deliveries) only if demo match has no balls yet.
  const existingBallCount = await prisma.ball.count({
    where: { matchId: demoMatch.id },
  });

  if (existingBallCount === 0) {
    const initialBalls: Array<{
      seq: number;
      innings: number;
      over: number;
      ball: number;
      batsman: string;
      bowler: string;
      runs: number;
      extras: number;
      extraType: ExtraType;
      isWicket: boolean;
      wicketType: string | null;
      isLegal: boolean;
      commentary: string;
    }> = [
      // Over 0 (1st over) -> Total: 8 runs (bucket: 6-10)
      { seq: 1, innings: 1, over: 0, ball: 1, batsman: 'Rohit Sharma', bowler: 'Mitchell Starc', runs: 0, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'Crisp swing back in, solidly defended back down the pitch.' },
      { seq: 2, innings: 1, over: 0, ball: 2, batsman: 'Rohit Sharma', bowler: 'Mitchell Starc', runs: 4, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'FOUR! Glorious drive through the covers racing to the fence.' },
      { seq: 3, innings: 1, over: 0, ball: 3, batsman: 'Rohit Sharma', bowler: 'Mitchell Starc', runs: 1, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'Tucked softly toward mid-wicket for a quick single.' },
      { seq: 4, innings: 1, over: 0, ball: 4, batsman: 'Yashasvi Jaiswal', bowler: 'Mitchell Starc', runs: 0, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'Back of a length, left alone outside off stump.' },
      { seq: 5, innings: 1, over: 0, ball: 5, batsman: 'Yashasvi Jaiswal', bowler: 'Mitchell Starc', runs: 2, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'Clipped neatly into the gap at square leg for a brace.' },
      { seq: 6, innings: 1, over: 0, ball: 6, batsman: 'Yashasvi Jaiswal', bowler: 'Mitchell Starc', runs: 1, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'Steered down to third man to keep the strike ticking.' },
      // Over 1 (2nd over) -> Total: 11 runs (bucket: 11+)
      { seq: 7, innings: 1, over: 1, ball: 1, batsman: 'Yashasvi Jaiswal', bowler: 'Josh Hazlewood', runs: 4, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'FOUR! Short and wide, punished through backward point.' },
      { seq: 8, innings: 1, over: 1, ball: 2, batsman: 'Yashasvi Jaiswal', bowler: 'Josh Hazlewood', runs: 0, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'Good bounce outside off, guided straight to point.' },
      { seq: 9, innings: 1, over: 1, ball: 3, batsman: 'Yashasvi Jaiswal', bowler: 'Josh Hazlewood', runs: 1, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'Angled into the pads, worked fine for one.' },
      { seq: 10, innings: 1, over: 1, ball: 4, batsman: 'Rohit Sharma', bowler: 'Josh Hazlewood', runs: 6, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'SIX! Trademark pull shot launched deep into the mid-wicket stands!' },
      { seq: 11, innings: 1, over: 1, ball: 5, batsman: 'Rohit Sharma', bowler: 'Josh Hazlewood', runs: 0, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'Tighter line at the stumps, defended watchfully.' },
      { seq: 12, innings: 1, over: 1, ball: 6, batsman: 'Rohit Sharma', bowler: 'Josh Hazlewood', runs: 0, extras: 0, extraType: ExtraType.NONE, isWicket: false, wicketType: null, isLegal: true, commentary: 'Good comeback delivery hitting the seam, dot ball to end the over.' },
    ];

    await prisma.ball.createMany({
      data: initialBalls.map((ball) => ({
        ...ball,
        matchId: demoMatch.id,
      })),
    });

    await prisma.match.update({
      where: { id: demoMatch.id },
      data: {
        currentScore: 19,
        wickets: 0,
        legalBalls: 12,
        lastSeq: 12,
        striker: 'Yashasvi Jaiswal',
        nonStriker: 'Rohit Sharma',
        currentBowler: 'Pat Cummins',
      },
    });
  }

  // Seed scored predictions for overs 0 and 1 so leaderboard has realistic data out of the box.
  const seedPredictions = [
    // Over 0 actual runs = 8 -> bucket "6-10"
    { userId: fan1.id, matchId: 'demo', innings: 1, over: 0, bucket: '6-10', points: 10, isCorrect: true },
    { userId: fan2.id, matchId: 'demo', innings: 1, over: 0, bucket: '0-5', points: 3, isCorrect: false },
    { userId: fan3.id, matchId: 'demo', innings: 1, over: 0, bucket: '11+', points: 3, isCorrect: false },
    // Over 1 actual runs = 11 -> bucket "11+"
    { userId: fan1.id, matchId: 'demo', innings: 1, over: 1, bucket: '11+', points: 10, isCorrect: true },
    { userId: fan2.id, matchId: 'demo', innings: 1, over: 1, bucket: '6-10', points: 3, isCorrect: false },
    { userId: fan3.id, matchId: 'demo', innings: 1, over: 1, bucket: '0-5', points: 0, isCorrect: false },
  ];

  for (const pred of seedPredictions) {
    await prisma.prediction.upsert({
      where: {
        userId_matchId_innings_over: {
          userId: pred.userId,
          matchId: pred.matchId,
          innings: pred.innings,
          over: pred.over,
        },
      },
      update: {},
      create: {
        ...pred,
        scoredAt: new Date(),
      },
    });
  }

  // Seed starter fan chat messages only if empty.
  const existingChatCount = await prisma.chatMessage.count({
    where: { matchId: demoMatch.id },
  });

  if (existingChatCount === 0) {
    await prisma.chatMessage.createMany({
      data: [
        {
          userId: adminUser.id,
          matchId: demoMatch.id,
          text: 'Welcome to Krikbuzz Live! Drop your predictions before each over begins.',
        },
        {
          userId: fan1.id,
          matchId: demoMatch.id,
          text: 'What a pull shot by Rohit! India off to a flyer.',
        },
        {
          userId: fan2.id,
          matchId: demoMatch.id,
          text: 'Australia need an early breakthrough in the powerplay.',
        },
      ],
    });
  }

  await ensureAchievementsSeeded();
  await ensureDefaultPollsForMatch(demoMatch.id);
  await backfillShotLocationsForMatch(demoMatch.id);

  console.log('Seed complete:');
  console.log(`  Admin: ${adminUser.email}`);
  console.log(`  Fans: ${fan1.email}, ${fan2.email}, ${fan3.email}`);
  console.log(`  Match: ${demoMatch.id} (${demoMatch.name})`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

