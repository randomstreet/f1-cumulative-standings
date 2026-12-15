import {
  ConstructorRoundPoint,
  ConstructorSeries,
  DriverRoundPoint,
  DriverSeries,
  JolpicaConstructor,
  JolpicaDriver,
  JolpicaRace,
  JolpicaResult,
  RaceWeekendInfo,
  SeasonDataset,
} from '../types/f1';
import { getConstructorColor, getConstructorShortName, getGrandPrixMeta } from '../data/teamColors';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parsePoints(raw: string | number | undefined): number {
  const n = typeof raw === 'number' ? raw : parseFloat(raw ?? '0');
  return Number.isFinite(n) ? round2(n) : 0;
}

function parsePosition(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function deriveDriverCode(driver: JolpicaDriver): string {
  if (driver.code && driver.code.trim().length > 0) {
    return driver.code.trim().toUpperCase();
  }
  const clean = driver.familyName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z]/g, '');
  return clean.slice(0, 3).toUpperCase() || 'DRV';
}

/**
 * Official FIA countback comparison:
 * 1. Higher cumulative points wins
 * 2. More 1st place finishes, then 2nd place finishes, ..., down to 25th
 * 3. Alphabetical tie-breaker for determinism
 */
function compareStandings(
  aPoints: number,
  bPoints: number,
  aHist: number[],
  bHist: number[],
  aId: string,
  bId: string
): number {
  if (bPoints !== aPoints) return bPoints - aPoints;
  const len = Math.max(aHist.length, bHist.length);
  for (let pos = 1; pos < len; pos++) {
    const diff = (bHist[pos] ?? 0) - (aHist[pos] ?? 0);
    if (diff !== 0) return diff;
  }
  return aId.localeCompare(bId);
}

/**
 * Merges paginated Jolpica/Ergast race arrays where a single round's Results
 * or SprintResults may be split across page boundaries.
 */
export function mergePaginatedRaces(pages: JolpicaRace[][]): JolpicaRace[] {
  const byRound = new Map<number, JolpicaRace>();

  for (const races of pages) {
    for (const race of races) {
      const roundNum = parseInt(race.round, 10);
      if (!Number.isFinite(roundNum)) continue;

      const existing = byRound.get(roundNum);
      if (!existing) {
        byRound.set(roundNum, {
          ...race,
          Results: race.Results ? [...race.Results] : undefined,
          SprintResults: race.SprintResults ? [...race.SprintResults] : undefined,
        });
      } else {
        if (race.Results && race.Results.length > 0) {
          existing.Results = [...(existing.Results ?? []), ...race.Results];
        }
        if (race.SprintResults && race.SprintResults.length > 0) {
          existing.SprintResults = [...(existing.SprintResults ?? []), ...race.SprintResults];
        }
      }
    }
  }

  return Array.from(byRound.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, race]) => race);
}

export function buildSeasonDataset(params: {
  season: number;
  schedule: JolpicaRace[];
  raceResults: JolpicaRace[];
  sprintResults: JolpicaRace[];
  source: 'live' | 'cache' | 'bundled' | 'fallback';
  fetchedAt?: number;
}): SeasonDataset {
  const { season, schedule, raceResults, sprintResults, source, fetchedAt = Date.now() } = params;

  const gpByRound = new Map<number, JolpicaRace>();
  for (const race of raceResults) {
    const r = parseInt(race.round, 10);
    if (Number.isFinite(r) && race.Results && race.Results.length > 0) {
      gpByRound.set(r, race);
    }
  }

  const sprintByRound = new Map<number, JolpicaRace>();
  for (const sprint of sprintResults) {
    const r = parseInt(sprint.round, 10);
    if (Number.isFinite(r) && sprint.SprintResults && sprint.SprintResults.length > 0) {
      sprintByRound.set(r, sprint);
    }
  }

  // Determine all completed round numbers sorted ascending
  const completedRoundSet = new Set<number>([...gpByRound.keys(), ...sprintByRound.keys()]);
  const completedRoundsSorted = Array.from(completedRoundSet).sort((a, b) => a - b);

  // Build schedule lookup so we keep official names/dates/sprint flags
  const scheduleByRound = new Map<number, JolpicaRace>();
  for (const race of schedule) {
    const r = parseInt(race.round, 10);
    if (Number.isFinite(r)) scheduleByRound.set(r, race);
  }

  const races: RaceWeekendInfo[] = completedRoundsSorted.map((round) => {
    const sched = scheduleByRound.get(round);
    const gp = gpByRound.get(round);
    const sprint = sprintByRound.get(round);
    const metaSource = gp ?? sprint ?? sched!;

    const gpWinner = gp?.Results?.find((res) => res.position === '1') ?? gp?.Results?.[0];
    const sprintWinner =
      sprint?.SprintResults?.find((res) => res.position === '1') ?? sprint?.SprintResults?.[0];
    const fastestLapRes = gp?.Results?.find((res) => res.FastestLap?.rank === '1');
    const { code, shortName } = getGrandPrixMeta(
      metaSource.raceName,
      metaSource.Circuit?.Location?.country ?? ''
    );

    return {
      round,
      raceName: metaSource.raceName,
      shortName,
      code,
      circuitName: metaSource.Circuit?.circuitName ?? '',
      locality: metaSource.Circuit?.Location?.locality ?? '',
      country: metaSource.Circuit?.Location?.country ?? '',
      date: metaSource.date ?? '',
      hasSprint: Boolean(sprint || sched?.Sprint),
      completed: Boolean(gp || sprint),
      gpWinnerId: gpWinner?.Driver.driverId,
      gpWinnerName: gpWinner ? `${gpWinner.Driver.givenName} ${gpWinner.Driver.familyName}` : undefined,
      gpWinnerConstructorId: gpWinner?.Constructor.constructorId,
      sprintWinnerId: sprintWinner?.Driver.driverId,
      sprintWinnerName: sprintWinner
        ? `${sprintWinner.Driver.givenName} ${sprintWinner.Driver.familyName}`
        : undefined,
      fastestLapDriverId: fastestLapRes?.Driver.driverId,
      fastestLapDriverName: fastestLapRes
        ? `${fastestLapRes.Driver.givenName} ${fastestLapRes.Driver.familyName}`
        : undefined,
      fastestLapTime: fastestLapRes?.FastestLap?.Time?.time,
    };
  });

  // Discover all drivers & constructors who participated in at least one completed round
  const driverMetaMap = new Map<
    string,
    {
      driver: JolpicaDriver;
      lastConstructor: JolpicaConstructor;
      constructorAppearances: Map<string, { constructor: JolpicaConstructor; count: number }>;
    }
  >();
  const constructorMetaMap = new Map<string, JolpicaConstructor>();

  const registerResult = (res: JolpicaResult) => {
    const dId = res.Driver.driverId;
    const cId = res.Constructor.constructorId;
    constructorMetaMap.set(cId, res.Constructor);

    const existing = driverMetaMap.get(dId);
    if (!existing) {
      const appearances = new Map<string, { constructor: JolpicaConstructor; count: number }>();
      appearances.set(cId, { constructor: res.Constructor, count: 1 });
      driverMetaMap.set(dId, {
        driver: res.Driver,
        lastConstructor: res.Constructor,
        constructorAppearances: appearances,
      });
    } else {
      existing.driver = { ...existing.driver, ...res.Driver };
      existing.lastConstructor = res.Constructor;
      const prev = existing.constructorAppearances.get(cId);
      existing.constructorAppearances.set(cId, {
        constructor: res.Constructor,
        count: (prev?.count ?? 0) + 1,
      });
    }
  };

  for (const round of completedRoundsSorted) {
    for (const res of sprintByRound.get(round)?.SprintResults ?? []) {
      registerResult(res);
    }
    for (const res of gpByRound.get(round)?.Results ?? []) {
      registerResult(res);
    }
  }

  // Running accumulators
  const driverCumPoints = new Map<string, number>();
  const driverFinishHist = new Map<string, number[]>();
  const driverWins = new Map<string, number>();
  const driverPodiums = new Map<string, number>();
  const driverSprintWins = new Map<string, number>();
  const driverRoundsMap = new Map<string, DriverRoundPoint[]>();
  const driverPrevRank = new Map<string, number>();

  for (const dId of driverMetaMap.keys()) {
    driverCumPoints.set(dId, 0);
    driverFinishHist.set(dId, new Array(30).fill(0));
    driverWins.set(dId, 0);
    driverPodiums.set(dId, 0);
    driverSprintWins.set(dId, 0);
    driverRoundsMap.set(dId, []);
  }

  const constructorCumPoints = new Map<string, number>();
  const constructorFinishHist = new Map<string, number[]>();
  const constructorWins = new Map<string, number>();
  const constructorPodiums = new Map<string, number>();
  const constructorSprintWins = new Map<string, number>();
  const constructorRoundsMap = new Map<string, ConstructorRoundPoint[]>();
  const constructorPrevRank = new Map<string, number>();
  const constructorDriverCodes = new Map<string, Set<string>>();

  for (const cId of constructorMetaMap.keys()) {
    constructorCumPoints.set(cId, 0);
    constructorFinishHist.set(cId, new Array(30).fill(0));
    constructorWins.set(cId, 0);
    constructorPodiums.set(cId, 0);
    constructorSprintWins.set(cId, 0);
    constructorRoundsMap.set(cId, []);
    constructorDriverCodes.set(cId, new Set());
  }

  // Process round-by-round chronologically
  for (let roundIdx = 0; roundIdx < completedRoundsSorted.length; roundIdx++) {
    const round = completedRoundsSorted[roundIdx];
    const gpResults = gpByRound.get(round)?.Results ?? [];
    const sprResults = sprintByRound.get(round)?.SprintResults ?? [];

    const gpByDriver = new Map<string, JolpicaResult>();
    for (const r of gpResults) gpByDriver.set(r.Driver.driverId, r);

    const sprByDriver = new Map<string, JolpicaResult>();
    for (const r of sprResults) sprByDriver.set(r.Driver.driverId, r);

    // 1. Update driver round data
    for (const [dId, meta] of driverMetaMap.entries()) {
      const gpRes = gpByDriver.get(dId);
      const sprRes = sprByDriver.get(dId);

      const gpPts = gpRes ? parsePoints(gpRes.points) : 0;
      const sprPts = sprRes ? parsePoints(sprRes.points) : 0;
      const weekendPts = round2(gpPts + sprPts);
      const newCum = round2((driverCumPoints.get(dId) ?? 0) + weekendPts);
      driverCumPoints.set(dId, newCum);

      const gpPos = gpRes ? parsePosition(gpRes.position) : null;
      const sprPos = sprRes ? parsePosition(sprRes.position) : null;

      if (gpPos !== null) {
        const hist = driverFinishHist.get(dId)!;
        if (gpPos < hist.length) hist[gpPos] += 1;
        if (gpPos === 1) driverWins.set(dId, (driverWins.get(dId) ?? 0) + 1);
        if (gpPos <= 3) driverPodiums.set(dId, (driverPodiums.get(dId) ?? 0) + 1);
      }
      if (sprPos === 1) {
        driverSprintWins.set(dId, (driverSprintWins.get(dId) ?? 0) + 1);
      }

      const activeConstructor = gpRes?.Constructor ?? sprRes?.Constructor ?? meta.lastConstructor;
      if (gpRes || sprRes) {
        constructorDriverCodes.get(activeConstructor.constructorId)?.add(deriveDriverCode(meta.driver));
      }

      driverRoundsMap.get(dId)!.push({
        round,
        gpPoints: gpPts,
        sprintPoints: sprPts,
        weekendPoints: weekendPts,
        cumulativePoints: newCum,
        gpPosition: gpPos,
        gpPositionText: gpRes?.positionText ?? (sprRes ? 'SPR' : '—'),
        sprintPosition: sprPos,
        constructorId: activeConstructor.constructorId,
        constructorName: activeConstructor.name,
        fastestLap: gpRes?.FastestLap?.rank === '1',
        status: gpRes?.status ?? (sprRes ? 'Sprint Only' : 'Did not start'),
        participated: Boolean(gpRes || sprRes),
        rankAfterRound: 0,
        rankDelta: 0,
        gapToLeader: 0,
      });
    }

    // Rank drivers after this round
    const sortedDriverIds = Array.from(driverMetaMap.keys()).sort((a, b) =>
      compareStandings(
        driverCumPoints.get(a) ?? 0,
        driverCumPoints.get(b) ?? 0,
        driverFinishHist.get(a)!,
        driverFinishHist.get(b)!,
        a,
        b
      )
    );
    const leaderDriverPts = driverCumPoints.get(sortedDriverIds[0]) ?? 0;

    sortedDriverIds.forEach((dId, idx) => {
      const rank = idx + 1;
      const pointEntry = driverRoundsMap.get(dId)![roundIdx];
      const prevRank = driverPrevRank.get(dId);
      pointEntry.rankAfterRound = rank;
      pointEntry.rankDelta = prevRank !== undefined ? prevRank - rank : 0;
      pointEntry.gapToLeader = round2(leaderDriverPts - pointEntry.cumulativePoints);
      driverPrevRank.set(dId, rank);
    });

    // 2. Update constructor round data (accurately crediting points to the constructor driven in THAT round)
    const constructorRoundGp = new Map<string, number>();
    const constructorRoundSpr = new Map<string, number>();
    const constructorBestPos = new Map<string, number>();
    const constructorDriverMap = new Map<
      string,
      Map<
        string,
        {
          driverId: string;
          driverCode: string;
          driverName: string;
          gpPoints: number;
          sprintPoints: number;
          gpPosition: number | null;
        }
      >
    >();

    for (const cId of constructorMetaMap.keys()) {
      constructorRoundGp.set(cId, 0);
      constructorRoundSpr.set(cId, 0);
      constructorDriverMap.set(cId, new Map());
    }

    for (const r of gpResults) {
      const cId = r.Constructor.constructorId;
      const pts = parsePoints(r.points);
      const pos = parsePosition(r.position);
      constructorRoundGp.set(cId, round2((constructorRoundGp.get(cId) ?? 0) + pts));

      if (pos !== null) {
        const hist = constructorFinishHist.get(cId)!;
        if (pos < hist.length) hist[pos] += 1;
        if (pos === 1) constructorWins.set(cId, (constructorWins.get(cId) ?? 0) + 1);
        if (pos <= 3) constructorPodiums.set(cId, (constructorPodiums.get(cId) ?? 0) + 1);
        const curBest = constructorBestPos.get(cId);
        if (curBest === undefined || pos < curBest) constructorBestPos.set(cId, pos);
      }

      const dMap = constructorDriverMap.get(cId)!;
      dMap.set(r.Driver.driverId, {
        driverId: r.Driver.driverId,
        driverCode: deriveDriverCode(r.Driver),
        driverName: `${r.Driver.givenName} ${r.Driver.familyName}`,
        gpPoints: pts,
        sprintPoints: 0,
        gpPosition: pos,
      });
    }

    for (const r of sprResults) {
      const cId = r.Constructor.constructorId;
      const pts = parsePoints(r.points);
      const pos = parsePosition(r.position);
      constructorRoundSpr.set(cId, round2((constructorRoundSpr.get(cId) ?? 0) + pts));
      if (pos === 1) {
        constructorSprintWins.set(cId, (constructorSprintWins.get(cId) ?? 0) + 1);
      }

      const dMap = constructorDriverMap.get(cId)!;
      const existing = dMap.get(r.Driver.driverId);
      if (existing) {
        existing.sprintPoints = round2(existing.sprintPoints + pts);
      } else {
        dMap.set(r.Driver.driverId, {
          driverId: r.Driver.driverId,
          driverCode: deriveDriverCode(r.Driver),
          driverName: `${r.Driver.givenName} ${r.Driver.familyName}`,
          gpPoints: 0,
          sprintPoints: pts,
          gpPosition: null,
        });
      }
    }

    for (const cId of constructorMetaMap.keys()) {
      const gpPts = constructorRoundGp.get(cId) ?? 0;
      const sprPts = constructorRoundSpr.get(cId) ?? 0;
      const weekendPts = round2(gpPts + sprPts);
      const newCum = round2((constructorCumPoints.get(cId) ?? 0) + weekendPts);
      constructorCumPoints.set(cId, newCum);

      const contributions = Array.from(constructorDriverMap.get(cId)!.values())
        .map((c) => ({
          ...c,
          totalPoints: round2(c.gpPoints + c.sprintPoints),
        }))
        .sort((a, b) => b.totalPoints - a.totalPoints || (a.gpPosition ?? 99) - (b.gpPosition ?? 99));

      constructorRoundsMap.get(cId)!.push({
        round,
        gpPoints: gpPts,
        sprintPoints: sprPts,
        weekendPoints: weekendPts,
        cumulativePoints: newCum,
        bestGpPosition: constructorBestPos.get(cId) ?? null,
        driverContributions: contributions,
        rankAfterRound: 0,
        rankDelta: 0,
        gapToLeader: 0,
      });
    }

    // Rank constructors after this round
    const sortedConstructorIds = Array.from(constructorMetaMap.keys()).sort((a, b) =>
      compareStandings(
        constructorCumPoints.get(a) ?? 0,
        constructorCumPoints.get(b) ?? 0,
        constructorFinishHist.get(a)!,
        constructorFinishHist.get(b)!,
        a,
        b
      )
    );
    const leaderConstructorPts = constructorCumPoints.get(sortedConstructorIds[0]) ?? 0;

    sortedConstructorIds.forEach((cId, idx) => {
      const rank = idx + 1;
      const pointEntry = constructorRoundsMap.get(cId)![roundIdx];
      const prevRank = constructorPrevRank.get(cId);
      pointEntry.rankAfterRound = rank;
      pointEntry.rankDelta = prevRank !== undefined ? prevRank - rank : 0;
      pointEntry.gapToLeader = round2(leaderConstructorPts - pointEntry.cumulativePoints);
      constructorPrevRank.set(cId, rank);
    });
  }

  // Assemble final sorted DriverSeries with teammateIndex for visual line styling
  const sortedFinalDriverIds = Array.from(driverMetaMap.keys()).sort((a, b) =>
    compareStandings(
      driverCumPoints.get(a) ?? 0,
      driverCumPoints.get(b) ?? 0,
      driverFinishHist.get(a)!,
      driverFinishHist.get(b)!,
      a,
      b
    )
  );

  const teamDriverCounter = new Map<string, number>();

  const drivers: DriverSeries[] = sortedFinalDriverIds.map((dId, idx) => {
    const meta = driverMetaMap.get(dId)!;
    // Choose primary constructor by most appearances (tiebreak to latest)
    let primaryConstructor = meta.lastConstructor;
    let maxApps = -1;
    for (const entry of meta.constructorAppearances.values()) {
      if (entry.count >= maxApps) {
        maxApps = entry.count;
        primaryConstructor = entry.constructor;
      }
    }

    const teammateIndex = teamDriverCounter.get(primaryConstructor.constructorId) ?? 0;
    teamDriverCounter.set(primaryConstructor.constructorId, teammateIndex + 1);

    return {
      driverId: dId,
      code: deriveDriverCode(meta.driver),
      number: meta.driver.permanentNumber ?? '',
      givenName: meta.driver.givenName,
      familyName: meta.driver.familyName,
      fullName: `${meta.driver.givenName} ${meta.driver.familyName}`,
      nationality: meta.driver.nationality ?? '',
      primaryConstructorId: primaryConstructor.constructorId,
      primaryConstructorName: primaryConstructor.name,
      color: getConstructorColor(primaryConstructor.constructorId, primaryConstructor.name),
      teammateIndex,
      finalPoints: driverCumPoints.get(dId) ?? 0,
      finalRank: idx + 1,
      wins: driverWins.get(dId) ?? 0,
      podiums: driverPodiums.get(dId) ?? 0,
      sprintWins: driverSprintWins.get(dId) ?? 0,
      rounds: driverRoundsMap.get(dId)!,
    };
  });

  // Assemble final sorted ConstructorSeries
  const sortedFinalConstructorIds = Array.from(constructorMetaMap.keys()).sort((a, b) =>
    compareStandings(
      constructorCumPoints.get(a) ?? 0,
      constructorCumPoints.get(b) ?? 0,
      constructorFinishHist.get(a)!,
      constructorFinishHist.get(b)!,
      a,
      b
    )
  );

  const constructors: ConstructorSeries[] = sortedFinalConstructorIds.map((cId, idx) => {
    const meta = constructorMetaMap.get(cId)!;
    return {
      constructorId: cId,
      name: meta.name,
      shortName: getConstructorShortName(meta.name),
      nationality: meta.nationality ?? '',
      color: getConstructorColor(cId, meta.name),
      finalPoints: constructorCumPoints.get(cId) ?? 0,
      finalRank: idx + 1,
      wins: constructorWins.get(cId) ?? 0,
      podiums: constructorPodiums.get(cId) ?? 0,
      sprintWins: constructorSprintWins.get(cId) ?? 0,
      driverCodes: Array.from(constructorDriverCodes.get(cId) ?? []),
      rounds: constructorRoundsMap.get(cId)!,
    };
  });

  return {
    season,
    fetchedAt,
    source,
    totalScheduledRounds: Math.max(schedule.length, races.length),
    completedRounds: races.length,
    races,
    drivers,
    constructors,
  };
}
