import { ExtraType } from '@prisma/client';

export interface BallCommentaryInput {
  batsman: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
}

const DOT_LINES = [
  'Tight line from {bowler}, solidly defended by {batsman}.',
  'Good length delivery, {batsman} pushes it gently to cover for no run.',
  'Sharp bounce outside off, {batsman} lets it go safely.',
  'Dot ball! {bowler} keeps the pressure firmly on {batsman}.',
];

const SINGLE_LINES = [
  'Quick single taken by {batsman} to rotate the strike.',
  'Worked softly into the on-side, easy one off {bowler}.',
  'Guided down to third man for a smart single.',
  'Punched past mid-off for a brisk run.',
];

const DOUBLE_LINES = [
  'Placed nicely into the deep gap by {batsman}, they rush back for two!',
  'Great running between the wickets! Two runs added off {bowler}.',
  'Clipped away behind square leg for a comfortable brace.',
];

const TRIPLE_LINES = [
  'Superb placement into the vast outfield! They sprint hard for three runs.',
];

const FOUR_LINES = [
  'FOUR! Beautifully timed through the covers by {batsman} for four runs.',
  'FOUR! Short and punished! Racing past point to the boundary rope.',
  'FOUR! Crisp straight drive off {bowler}, pure class from {batsman}!',
  'FOUR! Pulled with authority past deep square leg.',
];

const SIX_LINES = [
  'SIX! Launched high into the crowd by {batsman}! What a strike!',
  'SIX! Massive hit straight back over {bowler}\'s head!',
  'SIX! Clean swing of the bat, disappears deep over mid-wicket!',
];

const WICKET_LINES = [
  'OUT! {batsman} has to depart ({wicketType})! {bowler} strikes!',
  'WICKET! Breakthrough for {bowler}! {batsman} dismissed — {wicketType}.',
  'GONE! Huge celebration as {bowler} gets {batsman} ({wicketType})!',
];

function pick(list: string[], seed?: number): string {
  const idx =
    seed !== undefined
      ? Math.abs(seed) % list.length
      : Math.floor(Math.random() * list.length);
  return list[idx];
}

export function generateFallbackCommentary(
  input: BallCommentaryInput,
  seed?: number
): string {
  let template: string;

  if (input.isWicket) {
    template = pick(WICKET_LINES, seed);
  } else if (input.extraType === ExtraType.WIDE) {
    template =
      input.extras > 1
        ? `Wide ball! Stray line down leg from {bowler}, ${input.extras} extras conceded.`
        : 'Wide ball! {bowler} drifts too far outside off stump.';
  } else if (input.extraType === ExtraType.NO_BALL) {
    template =
      input.runs >= 4
        ? `NO BALL & ${input.runs}! {bowler} oversteps and {batsman} punishes it!`
        : 'NO BALL! {bowler} oversteps the popping crease. Free hit coming up!';
  } else if (input.extraType === ExtraType.BYE) {
    template = `Bye! Beaten past the bat, ${input.extras} extra run${input.extras === 1 ? '' : 's'} taken.`;
  } else if (input.extraType === ExtraType.LEG_BYE) {
    template = `Leg bye! Deflected off the pads for ${input.extras} run${input.extras === 1 ? '' : 's'}.`;
  } else if (input.runs === 6) {
    template = pick(SIX_LINES, seed);
  } else if (input.runs === 4) {
    template = pick(FOUR_LINES, seed);
  } else if (input.runs === 3) {
    template = pick(TRIPLE_LINES, seed);
  } else if (input.runs === 2) {
    template = pick(DOUBLE_LINES, seed);
  } else if (input.runs === 1) {
    template = pick(SINGLE_LINES, seed);
  } else {
    template = pick(DOT_LINES, seed);
  }

  return template
    .replaceAll('{batsman}', input.batsman)
    .replaceAll('{bowler}', input.bowler)
    .replaceAll('{wicketType}', input.wicketType ?? 'caught');
}

