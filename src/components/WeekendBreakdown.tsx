import { useMemo, useState } from 'react';
import { Flag, Users, Zap } from 'lucide-react';
import { ConstructorSeries, DriverSeries, RaceWeekendInfo } from '../types/f1';
import { formatPoints } from '../data/teamColors';

interface WeekendBreakdownProps {
  race: RaceWeekendInfo;
  selectedRoundIndex: number;
  drivers: DriverSeries[];
  constructors: ConstructorSeries[];
}

type BreakdownTab = 'gp' | 'sprint' | 'teams';

export function WeekendBreakdown({
  race,
  selectedRoundIndex,
  drivers,
  constructors,
}: WeekendBreakdownProps) {
  const [tab, setTab] = useState<BreakdownTab>('gp');

  const activeTab: BreakdownTab = tab === 'sprint' && !race.hasSprint ? 'gp' : tab;

  const gpScorers = useMemo(() => {
    return drivers
      .map((d) => ({ driver: d, round: d.rounds[selectedRoundIndex] }))
      .filter((x) => x.round && x.round.participated)
      .sort((a, b) => (a.round.gpPosition ?? 99) - (b.round.gpPosition ?? 99))
      .slice(0, 10);
  }, [drivers, selectedRoundIndex]);

  const sprintScorers = useMemo(() => {
    if (!race.hasSprint) return [];
    return drivers
      .map((d) => ({ driver: d, round: d.rounds[selectedRoundIndex] }))
      .filter((x) => x.round && x.round.sprintPosition !== null)
      .sort((a, b) => (a.round.sprintPosition ?? 99) - (b.round.sprintPosition ?? 99))
      .slice(0, 8);
  }, [drivers, selectedRoundIndex, race.hasSprint]);

  const teamHauls = useMemo(() => {
    return constructors
      .map((c) => ({ constructor: c, round: c.rounds[selectedRoundIndex] }))
      .filter((x) => x.round)
      .sort(
        (a, b) =>
          b.round.weekendPoints - a.round.weekendPoints ||
          (a.round.bestGpPosition ?? 99) - (b.round.bestGpPosition ?? 99)
      );
  }, [constructors, selectedRoundIndex]);

  return (
    <aside className="panel" aria-label="Race weekend score breakdown">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">
            R{race.round} · {race.shortName} Breakdown
          </h2>
          <p className="panel-subtitle">
            {race.locality ? `${race.locality}, ${race.country}` : race.circuitName}
          </p>
        </div>
      </div>

      <div className="segmented-group" style={{ width: '100%', marginBottom: 14 }} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'gp'}
          className={`segmented-btn ${activeTab === 'gp' ? 'active' : ''}`}
          style={{ flex: 1, justifyContent: 'center' }}
          onClick={() => setTab('gp')}
        >
          <Flag size={13} />
          Grand Prix
        </button>
        {race.hasSprint && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sprint'}
            className={`segmented-btn ${activeTab === 'sprint' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setTab('sprint')}
          >
            <Zap size={13} />
            Sprint
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'teams'}
          className={`segmented-btn ${activeTab === 'teams' ? 'active' : ''}`}
          style={{ flex: 1, justifyContent: 'center' }}
          onClick={() => setTab('teams')}
        >
          <Users size={13} />
          Teams
        </button>
      </div>

      {activeTab === 'gp' && (
        <div className="breakdown-list">
          {gpScorers.map(({ driver, round }) => (
            <div className="breakdown-item" key={driver.driverId}>
              <div className="breakdown-item-left">
                <span className="breakdown-pos mono">
                  {round.gpPosition !== null ? `P${round.gpPosition}` : round.gpPositionText}
                </span>
                <span className="team-bar" style={{ background: driver.color, height: 22 }} />
                <div style={{ minWidth: 0 }}>
                  <div className="entity-name" style={{ fontSize: 13 }}>
                    {driver.fullName}
                    {round.fastestLap && <span className="fl-badge">FL</span>}
                  </div>
                  <div className="entity-sub">{round.constructorName}</div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="breakdown-pts mono" style={{ color: round.gpPoints > 0 ? '#4ade80' : 'var(--text-muted)' }}>
                  {round.gpPoints > 0 ? `+${formatPoints(round.gpPoints)}` : '0'}
                </div>
                <div className="entity-sub mono">Tot {formatPoints(round.cumulativePoints)}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'sprint' && (
        <div className="breakdown-list">
          {sprintScorers.map(({ driver, round }) => (
            <div className="breakdown-item" key={driver.driverId}>
              <div className="breakdown-item-left">
                <span className="breakdown-pos mono">P{round.sprintPosition}</span>
                <span className="team-bar" style={{ background: driver.color, height: 22 }} />
                <div style={{ minWidth: 0 }}>
                  <div className="entity-name" style={{ fontSize: 13 }}>
                    {driver.fullName}
                  </div>
                  <div className="entity-sub">{round.constructorName}</div>
                </div>
              </div>
              <div className="breakdown-pts mono" style={{ color: '#fbbf24' }}>
                +{formatPoints(round.sprintPoints)}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'teams' && (
        <div className="breakdown-list">
          {teamHauls.map(({ constructor: c, round }, idx) => (
            <div className="breakdown-item" key={c.constructorId}>
              <div className="breakdown-item-left">
                <span className="breakdown-pos mono">{idx + 1}</span>
                <span className="team-bar" style={{ background: c.color, height: 24 }} />
                <div style={{ minWidth: 0 }}>
                  <div className="entity-name" style={{ fontSize: 13 }}>
                    {c.shortName}
                  </div>
                  <div className="entity-sub mono">
                    {round.driverContributions
                      .map((dc) => `${dc.driverCode} +${formatPoints(dc.totalPoints)}`)
                      .join(' · ') || 'No scorers'}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div
                  className="breakdown-pts mono"
                  style={{ color: round.weekendPoints > 0 ? '#4ade80' : 'var(--text-muted)' }}
                >
                  {round.weekendPoints > 0 ? `+${formatPoints(round.weekendPoints)}` : '0'}
                </div>
                <div className="entity-sub mono">Tot {formatPoints(round.cumulativePoints)}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
