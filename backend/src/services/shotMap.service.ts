import { Prisma, type Ball } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/appError.js';

export const SHOT_REGIONS = [
  'Cover',
  'Extra Cover',
  'Point',
  'Third Man',
  'Fine Leg',
  'Square Leg',
  'Midwicket',
  'Long On',
  'Long Off',
  'Straight',
] as const;

export type ShotRegion = (typeof SHOT_REGIONS)[number];

/** Normalized polar coordinates (0..100 SVG space, center at 50,50) for each field region. */
export const REGION_COORDS: Record<ShotRegion, { angleDeg: number; label: string }> = {
  Straight: { angleDeg: 270, label: 'Straight' },
  'Long Off': { angleDeg: 242, label: 'Long Off' },
  'Extra Cover': { angleDeg: 215, label: 'Extra Cover' },
  Cover: { angleDeg: 190, label: 'Cover' },
  Point: { angleDeg: 162, label: 'Point' },
  'Third Man': { angleDeg: 130, label: 'Third Man' },
  'Fine Leg': { angleDeg: 50, label: 'Fine Leg' },
  'Square Leg': { angleDeg: 18, label: 'Square Leg' },
  Midwicket: { angleDeg: 345, label: 'Midwicket' },
  'Long On': { angleDeg: 300, label: 'Long On' },
};

/**
 * Deterministically infers a simulated shot region from delivery commentary or hash.
 * Always labeled `isSimulated: true` because demo simulator balls have no real tracking coordinates.
 */
export function inferShotRegion(
  commentary: string,
  seq: number,
  batsman: string
): ShotRegion {
  const text = commentary.toLowerCase();
  if (text.includes('extra cover')) return 'Extra Cover';
  if (text.includes('cover')) return 'Cover';
  if (text.includes('third man')) return 'Third Man';
  if (text.includes('point')) return 'Point';
  if (text.includes('fine leg')) return 'Fine Leg';
  if (text.includes('square leg')) return 'Square Leg';
  if (text.includes('mid-wicket') || text.includes('midwicket') || text.includes('pull')) return 'Midwicket';
  if (text.includes('long on')) return 'Long On';
  if (text.includes('long off')) return 'Long Off';
  if (text.includes('straight') || text.includes('down the ground') || text.includes('down the pitch')) {
    return 'Straight';
  }

  let hash = seq * 17;
  for (let i = 0; i < batsman.length; i += 1) {
    hash = (hash * 31 + batsman.charCodeAt(i)) % 997;
  }
  return SHOT_REGIONS[Math.abs(hash) % SHOT_REGIONS.length];
}

function getMarkerCoordinates(region: ShotRegion, runs: number, seq: number): { x: number; y: number } {
  const base = REGION_COORDS[region].angleDeg;
  // Deterministic slight spread so markers in the same region don't stack directly on top of each other.
  const angleJitter = ((seq * 13) % 19) - 9;
  const angleRad = ((base + angleJitter) * Math.PI) / 180;

  let radius = 16;
  if (runs === 1) radius = 20 + ((seq * 5) % 8);
  else if (runs === 2) radius = 27 + ((seq * 7) % 8);
  else if (runs === 3) radius = 33 + ((seq * 3) % 6);
  else if (runs === 4) radius = 40.5;
  else if (runs >= 6) radius = 46;

  return {
    x: Number((50 + Math.cos(angleRad) * radius).toFixed(2)),
    y: Number((50 + Math.sin(angleRad) * radius).toFixed(2)),
  };
}

export async function recordShotLocationForBall(ball: Pick<Ball, 'id' | 'matchId' | 'seq' | 'batsman' | 'runs' | 'commentary' | 'extraType'>) {
  if (ball.runs <= 0 || ball.extraType === 'WIDE') {
    return null;
  }

  const region = inferShotRegion(ball.commentary, ball.seq, ball.batsman);
  try {
    return await prisma.shotLocation.create({
      data: {
        matchId: ball.matchId,
        ballId: ball.id,
        batsman: ball.batsman,
        region,
        runs: ball.runs,
        isSimulated: true,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return null;
    }
    throw err;
  }
}

export async function backfillShotLocationsForMatch(matchId: string): Promise<number> {
  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      runs: { gt: 0 },
      extraType: { not: 'WIDE' },
      shotLocation: null,
    },
    select: {
      id: true,
      matchId: true,
      seq: true,
      batsman: true,
      runs: true,
      commentary: true,
      extraType: true,
    },
  });

  if (balls.length === 0) return 0;

  await prisma.shotLocation.createMany({
    data: balls.map((ball) => ({
      matchId: ball.matchId,
      ballId: ball.id,
      batsman: ball.batsman,
      region: inferShotRegion(ball.commentary, ball.seq, ball.batsman),
      runs: ball.runs,
      isSimulated: true,
    })),
    skipDuplicates: true,
  });

  return balls.length;
}

export interface ShotMapFilters {
  innings?: number;
  batsman?: string;
  over?: number;
}

export async function getMatchShotMap(matchId: string, filters: ShotMapFilters = {}) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true, name: true, currentInnings: true },
  });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`, 'MATCH_NOT_FOUND');
  }

  // Ensure any pre-existing demo deliveries also have simulated shot records.
  await backfillShotLocationsForMatch(matchId);

  const allLocations = await prisma.shotLocation.findMany({
    where: { matchId },
    include: {
      ball: {
        select: {
          seq: true,
          innings: true,
          over: true,
          ball: true,
          bowler: true,
          runs: true,
          commentary: true,
          isWicket: true,
        },
      },
    },
    orderBy: { ball: { seq: 'asc' } },
  });

  const availableBatters = Array.from(new Set(allLocations.map((l) => l.batsman))).sort();
  const availableOvers = Array.from(
    new Set(
      allLocations
        .filter((l) => (filters.innings ? l.ball.innings === filters.innings : true))
        .map((l) => l.ball.over)
    )
  ).sort((a, b) => a - b);

  const filtered = allLocations.filter((loc) => {
    if (filters.innings !== undefined && loc.ball.innings !== filters.innings) return false;
    if (filters.batsman && loc.batsman !== filters.batsman) return false;
    if (filters.over !== undefined && loc.ball.over !== filters.over) return false;
    return true;
  });

  const regionAgg = new Map<
    ShotRegion,
    { region: ShotRegion; shots: number; runs: number; fours: number; sixes: number; singles: number }
  >();
  for (const r of SHOT_REGIONS) {
    regionAgg.set(r, { region: r, shots: 0, runs: 0, fours: 0, sixes: 0, singles: 0 });
  }

  const markers = filtered.map((loc) => {
    const region = (SHOT_REGIONS.includes(loc.region as ShotRegion)
      ? loc.region
      : 'Straight') as ShotRegion;
    const agg = regionAgg.get(region)!;
    agg.shots += 1;
    agg.runs += loc.runs;
    if (loc.runs === 4) agg.fours += 1;
    else if (loc.runs >= 6) agg.sixes += 1;
    else agg.singles += 1;

    const { x, y } = getMarkerCoordinates(region, loc.runs, loc.ball.seq);
    return {
      id: loc.id,
      ballId: loc.ballId,
      seq: loc.ball.seq,
      innings: loc.ball.innings,
      over: loc.ball.over,
      ball: loc.ball.ball,
      batsman: loc.batsman,
      bowler: loc.ball.bowler,
      region,
      runs: loc.runs,
      isBoundary: loc.runs === 4,
      isSix: loc.runs >= 6,
      x,
      y,
      commentary: loc.ball.commentary,
      isSimulated: loc.isSimulated,
    };
  });

  const regions = SHOT_REGIONS.map((r) => regionAgg.get(r)!);

  return {
    matchId,
    isSimulated: true,
    disclaimer:
      'Simulated shot-location coordinates generated from demo delivery commentary for visualization.',
    totalShots: markers.length,
    totalRuns: markers.reduce((sum, m) => sum + m.runs, 0),
    totalFours: markers.filter((m) => m.isBoundary).length,
    totalSixes: markers.filter((m) => m.isSix).length,
    filters: {
      innings: filters.innings ?? null,
      batsman: filters.batsman ?? null,
      over: filters.over ?? null,
    },
    availableBatters,
    availableOvers,
    regions,
    markers,
  };
}

