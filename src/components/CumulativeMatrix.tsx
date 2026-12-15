import { useState } from 'react';
import { ConstructorSeries, DriverSeries, RaceWeekendInfo } from '../types/f1';
import { formatPoints } from '../data/teamColors';

interface CumulativeMatrixProps {
  mode: 'drivers' | 'constructors';
  races: RaceWeekendInfo[];
  drivers: DriverSeries[];
  constructors: ConstructorSeries[];
  selectedRoundIndex: number;
  onSelectRoundIndex: (index: number) => void;
  pinnedIds: Set<string>;
  onTogglePin: (id: string) => void;
}

export function CumulativeMatrix({
  mode,
  races,
  drivers,
  constructors,
  selectedRoundIndex,
  onSelectRoundIndex,
  pinnedIds,
  onTogglePin,
}: CumulativeMatrixProps) {
  const [cellMode, setCellMode] = useState<'cumulative' | 'weekend'>('cumulative');

  const rows =
    mode === 'drivers'
      ? drivers.map((d) => ({
          id: d.driverId,
          label: d.code,
          fullName: d.fullName,
          color: d.color,
          finalPoints: d.finalPoints,
          cells: d.rounds.map((r) => ({
            cumulative: r.cumulativePoints,
            weekend: r.weekendPoints,
            isWinner: r.gpPosition === 1,
            rank: r.rankAfterRound,
          })),
        }))
      : constructors.map((c) => ({
          id: c.constructorId,
          label: c.shortName,
          fullName: c.name,
          color: c.color,
          finalPoints: c.finalPoints,
          cells: c.rounds.map((r) => ({
            cumulative: r.cumulativePoints,
            weekend: r.weekendPoints,
            isWinner: r.bestGpPosition === 1,
            rank: r.rankAfterRound,
          })),
        }));

  return (
    <section className="panel" aria-label="Race-by-race cumulative matrix">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">
            Race-by-Race {cellMode === 'cumulative' ? 'Cumulative' : 'Weekend'} Score Grid
          </h2>
          <p className="panel-subtitle">
            Every {mode === 'drivers' ? 'driver' : 'constructor'} across all {races.length} race weekends · Click any race column header to jump to that round
          </p>
        </div>

        <div className="segmented-group" role="group" aria-label="Grid value display">
          <button
            type="button"
            className={`segmented-btn ${cellMode === 'cumulative' ? 'active' : ''}`}
            onClick={() => setCellMode('cumulative')}
          >
            Cumulative Totals
          </button>
          <button
            type="button"
            className={`segmented-btn ${cellMode === 'weekend' ? 'active' : ''}`}
            onClick={() => setCellMode('weekend')}
          >
            Weekend Points
          </button>
        </div>
      </div>

      <div className="table-scroll">
        <table className="matrix-table">
          <thead>
            <tr>
              <th className="sticky-col">{mode === 'drivers' ? 'Driver' : 'Constructor'}</th>
              {races.map((race, idx) => (
                <th
                  key={race.round}
                  className={`round-col mono ${idx === selectedRoundIndex ? 'active-round' : ''}`}
                  onClick={() => onSelectRoundIndex(idx)}
                  title={`Jump to Round ${race.round}: ${race.raceName}`}
                >
                  <div>{race.code}</div>
                  <div style={{ fontSize: 9, opacity: 0.7 }}>
                    R{race.round}
                    {race.hasSprint ? '·S' : ''}
                  </div>
                </th>
              ))}
              <th className="mono" style={{ paddingLeft: 10 }}>
                TOT
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isPinned = pinnedIds.has(row.id);
              return (
                <tr
                  key={row.id}
                  onClick={() => onTogglePin(row.id)}
                  style={{
                    cursor: 'pointer',
                    background: isPinned ? 'rgba(225, 6, 0, 0.08)' : undefined,
                  }}
                >
                  <td className="sticky-col" title={row.fullName}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          width: 3,
                          height: 16,
                          borderRadius: 2,
                          background: row.color,
                          flexShrink: 0,
                        }}
                      />
                      <strong className={mode === 'drivers' ? 'mono' : ''}>{row.label}</strong>
                    </div>
                  </td>
                  {row.cells.map((cell, idx) => {
                    const val = cellMode === 'cumulative' ? cell.cumulative : cell.weekend;
                    const isActive = idx === selectedRoundIndex;
                    const isZero = val === 0;
                    return (
                      <td
                        key={idx}
                        className={`mono ${isActive ? 'active-round' : ''} ${
                          cell.isWinner ? 'p1-cell' : isZero ? 'zero-cell' : ''
                        }`}
                        title={
                          cellMode === 'cumulative'
                            ? `After R${races[idx].round}: ${formatPoints(cell.cumulative)} pts (Weekend +${formatPoints(cell.weekend)}, P${cell.rank})`
                            : `R${races[idx].round}: +${formatPoints(cell.weekend)} pts (Cumulative ${formatPoints(cell.cumulative)})`
                        }
                      >
                        {cellMode === 'weekend'
                          ? val > 0
                            ? `+${formatPoints(val)}`
                            : '·'
                          : formatPoints(val)}
                      </td>
                    );
                  })}
                  <td className="mono" style={{ fontWeight: 700, paddingLeft: 10 }}>
                    {formatPoints(row.finalPoints)}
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
