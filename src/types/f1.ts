export interface JolpicaDriver {
  driverId: string;
  permanentNumber?: string;
  code?: string;
  givenName: string;
  familyName: string;
  nationality?: string;
}

export interface JolpicaConstructor {
  constructorId: string;
  name: string;
  nationality?: string;
}

export interface JolpicaResult {
  number?: string;
  position: string;
  positionText: string;
  points: string;
  Driver: JolpicaDriver;
  Constructor: JolpicaConstructor;
  grid?: string;
  laps?: string;
  status?: string;
  FastestLap?: {
    rank?: string;
    lap?: string;
    Time?: { time: string };
  };
}

export interface JolpicaRace {
  season: string;
  round: string;
  raceName: string;
  Circuit: {
    circuitId: string;
    circuitName: string;
    Location: {
      locality: string;
      country: string;
    };
  };
  date: string;
  time?: string;
  Sprint?: {
    date: string;
    time?: string;
  };
  Results?: JolpicaResult[];
  SprintResults?: JolpicaResult[];
}

export interface RaceWeekendInfo {
  round: number;
  raceName: string;
  shortName: string;
  code: string;
  circuitName: string;
  locality: string;
  country: string;
  date: string;
  hasSprint: boolean;
  completed: boolean;
  gpWinnerId?: string;
  gpWinnerName?: string;
  gpWinnerConstructorId?: string;
  sprintWinnerId?: string;
  sprintWinnerName?: string;
  fastestLapDriverId?: string;
  fastestLapDriverName?: string;
  fastestLapTime?: string;
}

export interface DriverRoundPoint {
  round: number;
  gpPoints: number;
  sprintPoints: number;
  weekendPoints: number;
  cumulativePoints: number;
  gpPosition: number | null;
  gpPositionText: string;
  sprintPosition: number | null;
  constructorId: string;
  constructorName: string;
  fastestLap: boolean;
  status: string;
  participated: boolean;
  rankAfterRound: number;
  rankDelta: number; // positive = moved up (e.g. P4 -> P2 is +2)
  gapToLeader: number;
}

export interface ConstructorRoundPoint {
  round: number;
  gpPoints: number;
  sprintPoints: number;
  weekendPoints: number;
  cumulativePoints: number;
  bestGpPosition: number | null;
  driverContributions: Array<{
    driverId: string;
    driverCode: string;
    driverName: string;
    gpPoints: number;
    sprintPoints: number;
    totalPoints: number;
    gpPosition: number | null;
  }>;
  rankAfterRound: number;
  rankDelta: number;
  gapToLeader: number;
}

export interface DriverSeries {
  driverId: string;
  code: string;
  number: string;
  givenName: string;
  familyName: string;
  fullName: string;
  nationality: string;
  primaryConstructorId: string;
  primaryConstructorName: string;
  color: string;
  teammateIndex: number; // 0 = solid line, 1+ = dashed/dotted to distinguish teammates
  finalPoints: number;
  finalRank: number;
  wins: number;
  podiums: number;
  sprintWins: number;
  rounds: DriverRoundPoint[];
}

export interface ConstructorSeries {
  constructorId: string;
  name: string;
  shortName: string;
  nationality: string;
  color: string;
  finalPoints: number;
  finalRank: number;
  wins: number;
  podiums: number;
  sprintWins: number;
  driverCodes: string[];
  rounds: ConstructorRoundPoint[];
}

export interface SeasonDataset {
  season: number;
  fetchedAt: number;
  source: 'live' | 'cache' | 'bundled' | 'fallback';
  totalScheduledRounds: number;
  completedRounds: number;
  races: RaceWeekendInfo[];
  drivers: DriverSeries[];
  constructors: ConstructorSeries[];
}

export type ChampionshipView = 'drivers' | 'constructors' | 'split';
export type ChartMetric = 'cumulative' | 'gap' | 'weekend';
