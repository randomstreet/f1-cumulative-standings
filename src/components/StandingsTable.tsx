import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Minus, Search } from 'lucide-react';
import { ConstructorSeries, DriverSeries, RaceWeekendInfo } from '../types/f1';
import { formatPoints } from '../data/teamColors';

interface StandingsTableProps {
  mode: 'drivers' | 'constructors';
  drivers: DriverSeries[];
  constructors: ConstructorSeries[];
  race: RaceWeekendInfo;
  selectedRoundIndex: number;
  pinnedIds: Set<string>;
  onTogglePin: (id: string) => void;
}

export function StandingsTable({
  mode,
  drivers,
  constructors,
  race,
  selectedRoundIndex,
  pinnedIds,
  onTogglePin,
}: StandingsTableProps) {
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();

    if (mode === 'drivers') {
      const list = drivers
        .map((d) => {
          const roundPt = d.rounds[selectedRoundIndex];
          // Compute wins and podiums up to selectedRoundIndex
          let winsUpTo = 0;
          let podiumsUpTo = 0;
          for (let i = 0; i <= selectedRoundIndex; i++) {
            const pos = d.rounds[i]?.gpPosition;
            if (pos === 1) winsUpTo++;
            if (pos !== null && pos !== undefined && pos <= 3) podiumsUpTo++;
          }
          return {
            id: d.driverId,
            rank: roundPt?.rankAfterRound ?? 99,
            rankDelta: roundPt?.rankDelta ?? 0,
            name: d.fullName,
            code: d.code,
            sub: roundPt?.constructorName ?? d.primaryConstructorName,
            color: d.color,
            gpPoints: roundPt?.gpPoints ?? 0,
            sprintPoints: roundPt?.sprintPoints ?? 0,
            weekendPoints: roundPt?.weekendPoints ?? 0,
            cumulativePoints: roundPt?.cumulativePoints ?? 0,
            gapToLeader: roundPt?.gapToLeader ?? 0,
            fastestLap: roundPt?.fastestLap ?? false,
            gpPosText: roundPt?.gpPositionText ?? '—',
            winsUpTo,
            podiumsUpTo,
          };
        })
        .sort((a, b) => a.rank - b.rank);

      if (!q) return list;
      return list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.code.toLowerCase().includes(q) ||
          r.sub.toLowerCase().includes(q)
      );
    }

    const list = constructors
      .map((c) => {
        const roundPt = c.rounds[selectedRoundIndex];
        let winsUpTo = 0;
        let podiumsUpTo = 0;
        for (let i = 0; i <= selectedRoundIndex; i++) {
          const r = c.rounds[i];
          if (!r) continue;
          for (const contrib of r.driverContributions) {
            if (contrib.gpPosition === 1) winsUpTo++;
            if (contrib.gpPosition !== null && contrib.gpPosition <= 3) podiumsUpTo++;
          }
        }
        return {
          id: c.constructorId,
          rank: roundPt?.rankAfterRound ?? 99,
          rankDelta: roundPt?.rankDelta ?? 0,
          name: c.name,
          code: c.shortName,
          sub: c.driverCodes.join(' · '),
          color: c.color,
          gpPoints: roundPt?.gpPoints ?? 0,
          sprintPoints: roundPt?.sprintPoints ?? 0,
          weekendPoints: roundPt?.weekendPoints ?? 0,
          cumulativePoints: roundPt?.cumulativePoints ?? 0,
          gapToLeader: roundPt?.gapToLeader ?? 0,
          fastestLap: false,
          gpPosText: roundPt?.bestGpPosition ? `P${roundPt.bestGpPosition}` : '—',
          winsUpTo,
          podiumsUpTo,
        };
      })
      .sort((a, b) => a.rank - b.rank);

    if (!q) return list;
    return list.filter(
      (r) => r.name.toLowerCase().includes(q) || r.sub.toLowerCase().includes(q)
    );
  }, [mode, drivers, constructors, selectedRoundIndex, query]);

  const maxPoints = Math.max(1, rows[0]?.cumulativePoints ?? 1);

  return (
    <section className="panel" aria-label="Cumulative standings table">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">
            {mode === 'drivers' ? 'Drivers Championship Standings' : 'Constructors Championship Standings'}
          </h2>
          <p className="panel-subtitle">
            Cumulative scores after Round {race.round} ({race.raceName}) · Click any row to highlight on chart
          </p>
        </div>

        <div className="table-controls">
          <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <Search
              size={13}
              style={{ position: 'absolute', left: 10, color: 'var(--text-muted)', pointerEvents: 'none' }}
            />
            <input
              type="search"
              className="search-input"
              style={{ paddingLeft: 30 }}
              placeholder={mode === 'drivers' ? 'Filter driver or team...' : 'Filter constructor...'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Filter standings"
            />
          </div>
        </div>
      </div>

      <div className="table-scroll">
        <table className="standings-table">
          <thead>
            <tr>
              <th style={{ width: 48 }}>Pos</th>
              <th style={{ width: 54 }}>Chg</th>
              <th>{mode === 'drivers' ? 'Driver' : 'Constructor'}</th>
              <th className="num">R{race.round} Weekend</th>
              <th className="num">Cumulative</th>
              <th className="num">Gap</th>
              <th className="num">Wins / Pod</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isPinned = pinnedIds.has(row.id);
              const barPct = Math.max(0, Math.min(100, (row.cumulativePoints / maxPoints) * 100));
              const rankClass = row.rank === 1 ? 'p1' : row.rank === 2 ? 'p2' : row.rank === 3 ? 'p3' : '';

              return (
                <tr
                  key={row.id}
                  className={isPinned ? 'selected-row' : ''}
                  onClick={() => onTogglePin(row.id)}
                  title={`Click to toggle ${row.name} on chart`}
                >
                  <td>
                    <span className={`rank-badge mono ${rankClass}`}>{row.rank}</span>
                  </td>
                  <td>
                    {selectedRoundIndex === 0 || row.rankDelta === 0 ? (
                      <span className="delta-flat" aria-label="No position change">
                        <Minus size={12} />
                      </span>
                    ) : row.rankDelta > 0 ? (
                      <span className="delta-up mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                        <ArrowUp size={12} />
                        {row.rankDelta}
                      </span>
                    ) : (
                      <span className="delta-down mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                        <ArrowDown size={12} />
                        {Math.abs(row.rankDelta)}
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="entity-cell">
                      <span className="team-bar" style={{ background: row.color }} />
                      <div>
                        <div className="entity-name">
                          {row.name}
                          {mode === 'drivers' && (
                            <span
                              className="mono"
                              style={{
                                marginLeft: 7,
                                fontSize: 11,
                                color: 'var(--text-muted)',
                                fontWeight: 600,
                              }}
                            >
                              {row.code}
                            </span>
                          )}
                          {row.fastestLap && <span className="fl-badge">FL</span>}
                        </div>
                        <div className="entity-sub">{row.sub}</div>
                      </div>
                    </div>
                  </td>
                  <td className="num">
                    <span className={`weekend-pts-pill mono ${row.weekendPoints === 0 ? 'zero' : ''}`}>
                      {row.weekendPoints > 0 ? `+${formatPoints(row.weekendPoints)}` : '0'}
                    </span>
                    {race.hasSprint && row.weekendPoints > 0 && (
                      <div className="weekend-split-hint mono">
                        {formatPoints(row.gpPoints)} GP + {formatPoints(row.sprintPoints)} SPR
                      </div>
                    )}
                  </td>
                  <td className="num">
                    <div className="points-bar-cell">
                      <div className="points-bar-track" aria-hidden="true">
                        <div
                          className="points-bar-fill"
                          style={{ width: `${barPct}%`, background: row.color }}
                        />
                      </div>
                      <strong className="mono" style={{ fontSize: 14.5, minWidth: 44 }}>
                        {formatPoints(row.cumulativePoints)}
                      </strong>
                    </div>
                  </td>
                  <td className="num mono" style={{ color: row.rank === 1 ? '#facc15' : 'var(--text-secondary)', fontSize: 12.5 }}>
                    {row.rank === 1 ? 'LEADER' : `-${formatPoints(row.gapToLeader)}`}
                  </td>
                  <td className="num mono" style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>
                    {row.winsUpTo} / {row.podiumsUpTo}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
