export interface TeamRoster {
  name: string;
  shortName: string;
  batters: string[];
  bowlers: string[];
}

export const TEAM_ROSTERS: Record<string, TeamRoster> = {
  India: {
    name: 'India',
    shortName: 'IND',
    batters: [
      'Rohit Sharma',
      'Yashasvi Jaiswal',
      'Virat Kohli',
      'Suryakumar Yadav',
      'Rishabh Pant',
      'Hardik Pandya',
      'Ravindra Jadeja',
      'Axar Patel',
      'Kuldeep Yadav',
      'Jasprit Bumrah',
      'Arshdeep Singh',
    ],
    bowlers: [
      'Jasprit Bumrah',
      'Arshdeep Singh',
      'Hardik Pandya',
      'Kuldeep Yadav',
      'Axar Patel',
      'Ravindra Jadeja',
    ],
  },
  Australia: {
    name: 'Australia',
    shortName: 'AUS',
    batters: [
      'Travis Head',
      'David Warner',
      'Mitchell Marsh',
      'Glenn Maxwell',
      'Marcus Stoinis',
      'Tim David',
      'Matthew Wade',
      'Pat Cummins',
      'Mitchell Starc',
      'Adam Zampa',
      'Josh Hazlewood',
    ],
    bowlers: [
      'Mitchell Starc',
      'Josh Hazlewood',
      'Pat Cummins',
      'Adam Zampa',
      'Glenn Maxwell',
      'Marcus Stoinis',
    ],
  },
};

export function getTeamRoster(teamName: string): TeamRoster {
  if (TEAM_ROSTERS[teamName]) {
    return TEAM_ROSTERS[teamName];
  }
  return {
    name: teamName,
    shortName: teamName.slice(0, 3).toUpperCase(),
    batters: Array.from({ length: 11 }, (_, i) => `${teamName} Batter ${i + 1}`),
    bowlers: Array.from({ length: 6 }, (_, i) => `${teamName} Bowler ${i + 1}`),
  };
}

