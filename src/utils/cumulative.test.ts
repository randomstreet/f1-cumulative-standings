import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSeasonDataset, mergePaginatedRaces } from './cumulative';
import type { JolpicaRace } from '../types/f1';

describe('mergePaginatedRaces', () => {
  it('merges a single round split across two paginated API responses', () => {
    const page1: JolpicaRace[] = [
      {
        season: '2026',
        round: '1',
        raceName: 'Australian Grand Prix',
        date: '2026-03-08',
        Circuit: {
          circuitId: 'albert_park',
          circuitName: 'Albert Park',
          Location: { locality: 'Melbourne', country: 'Australia' },
        },
        Results: [
          {
            position: '1',
            positionText: '1',
            points: '25',
            Driver: { driverId: 'antonelli', code: 'ANT', givenName: 'Kimi', familyName: 'Antonelli' },
            Constructor: { constructorId: 'mercedes', name: 'Mercedes' },
          },
        ],
      },
    ];

    const page2: JolpicaRace[] = [
      {
        season: '2026',
        round: '1',
        raceName: 'Australian Grand Prix',
        date: '2026-03-08',
        Circuit: {
          circuitId: 'albert_park',
          circuitName: 'Albert Park',
          Location: { locality: 'Melbourne', country: 'Australia' },
        },
        Results: [
          {
            position: '2',
            positionText: '2',
            points: '18',
            Driver: { driverId: 'russell', code: 'RUS', givenName: 'George', familyName: 'Russell' },
            Constructor: { constructorId: 'mercedes', name: 'Mercedes' },
          },
        ],
      },
    ];

    const merged = mergePaginatedRaces([page1, page2]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].Results?.length, 2);
  });
});

describe('buildSeasonDataset', () => {
  it('computes cumulative points across GP + Sprint weekends and mid-season team switches accurately', () => {
    const gpRaces: JolpicaRace[] = [
      {
        season: '2025',
        round: '1',
        raceName: 'Australian Grand Prix',
        date: '2025-03-16',
        Circuit: {
          circuitId: 'albert_park',
          circuitName: 'Albert Park',
          Location: { locality: 'Melbourne', country: 'Australia' },
        },
        Results: [
          {
            position: '1',
            positionText: '1',
            points: '25',
            Driver: { driverId: 'norris', code: 'NOR', givenName: 'Lando', familyName: 'Norris' },
            Constructor: { constructorId: 'mclaren', name: 'McLaren' },
          },
          {
            position: '2',
            positionText: '2',
            points: '18',
            Driver: { driverId: 'verstappen', code: 'VER', givenName: 'Max', familyName: 'Verstappen' },
            Constructor: { constructorId: 'red_bull', name: 'Red Bull' },
          },
          {
            position: '5',
            positionText: '5',
            points: '10',
            Driver: { driverId: 'tsunoda', code: 'TSU', givenName: 'Yuki', familyName: 'Tsunoda' },
            Constructor: { constructorId: 'rb', name: 'RB F1 Team' },
          },
        ],
      },
      {
        season: '2025',
        round: '2',
        raceName: 'Chinese Grand Prix',
        date: '2025-03-23',
        Circuit: {
          circuitId: 'shanghai',
          circuitName: 'Shanghai',
          Location: { locality: 'Shanghai', country: 'China' },
        },
        Results: [
          {
            position: '1',
            positionText: '1',
            points: '25',
            Driver: { driverId: 'verstappen', code: 'VER', givenName: 'Max', familyName: 'Verstappen' },
            Constructor: { constructorId: 'red_bull', name: 'Red Bull' },
          },
          {
            position: '2',
            positionText: '2',
            points: '18',
            Driver: { driverId: 'norris', code: 'NOR', givenName: 'Lando', familyName: 'Norris' },
            Constructor: { constructorId: 'mclaren', name: 'McLaren' },
          },
          {
            position: '4',
            positionText: '4',
            points: '12',
            Driver: { driverId: 'tsunoda', code: 'TSU', givenName: 'Yuki', familyName: 'Tsunoda' },
            // Mid-season switch from RB to Red Bull!
            Constructor: { constructorId: 'red_bull', name: 'Red Bull' },
          },
        ],
      },
    ];

    const sprintRaces: JolpicaRace[] = [
      {
        season: '2025',
        round: '2',
        raceName: 'Chinese Grand Prix',
        date: '2025-03-22',
        Circuit: {
          circuitId: 'shanghai',
          circuitName: 'Shanghai',
          Location: { locality: 'Shanghai', country: 'China' },
        },
        SprintResults: [
          {
            position: '1',
            positionText: '1',
            points: '8',
            Driver: { driverId: 'verstappen', code: 'VER', givenName: 'Max', familyName: 'Verstappen' },
            Constructor: { constructorId: 'red_bull', name: 'Red Bull' },
          },
          {
            position: '3',
            positionText: '3',
            points: '6',
            Driver: { driverId: 'norris', code: 'NOR', givenName: 'Lando', familyName: 'Norris' },
            Constructor: { constructorId: 'mclaren', name: 'McLaren' },
          },
        ],
      },
    ];

    const dataset = buildSeasonDataset({
      season: 2025,
      schedule: gpRaces,
      raceResults: gpRaces,
      sprintResults: sprintRaces,
      source: 'live',
    });

    const ver = dataset.drivers.find((d) => d.driverId === 'verstappen')!;
    const nor = dataset.drivers.find((d) => d.driverId === 'norris')!;
    const tsu = dataset.drivers.find((d) => d.driverId === 'tsunoda')!;

    // Verstappen: R1 = 18, R2 = 25 GP + 8 Sprint = 33 -> Cumulative = 51 (takes P1, rankDelta +1)
    assert.equal(ver.rounds[0].cumulativePoints, 18);
    assert.equal(ver.rounds[1].gpPoints, 25);
    assert.equal(ver.rounds[1].sprintPoints, 8);
    assert.equal(ver.rounds[1].weekendPoints, 33);
    assert.equal(ver.rounds[1].cumulativePoints, 51);
    assert.equal(ver.rounds[1].rankAfterRound, 1);
    assert.equal(ver.rounds[1].rankDelta, 1);

    // Norris: R1 = 25, R2 = 18 GP + 6 Sprint = 24 -> Cumulative = 49 (drops to P2, gap = 2)
    assert.equal(nor.rounds[1].cumulativePoints, 49);
    assert.equal(nor.rounds[1].rankAfterRound, 2);
    assert.equal(nor.rounds[1].gapToLeader, 2);

    // Tsunoda keeps all 22 driver points across team switch
    assert.equal(tsu.finalPoints, 22);

    // Constructors: RB keeps R1's 10 pts, Red Bull gets R1 (18) + R2 (25+8+12=45) = 63
    const redBull = dataset.constructors.find((c) => c.constructorId === 'red_bull')!;
    const rb = dataset.constructors.find((c) => c.constructorId === 'rb')!;
    assert.equal(rb.finalPoints, 10);
    assert.equal(redBull.rounds[0].cumulativePoints, 18);
    assert.equal(redBull.rounds[1].weekendPoints, 45);
    assert.equal(redBull.finalPoints, 63);
  });
});
