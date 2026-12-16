import { Columns2, RefreshCw, Trophy, Users } from 'lucide-react';
import { ChampionshipView } from '../types/f1';

interface HeaderProps {
  season: number;
  availableSeasons: number[];
  onSeasonChange: (season: number) => void;
  view: ChampionshipView;
  onViewChange: (view: ChampionshipView) => void;
  source?: 'live' | 'cache' | 'bundled' | 'fallback';
  loading: boolean;
  onRefresh: () => void;
}

function getQuickSeasons(latest: number): number[] {
  const picks = [latest, latest - 1, latest - 2, latest - 3, 2021];
  return Array.from(new Set(picks)).filter((y) => y >= 1950);
}

export function Header({
  season,
  availableSeasons,
  onSeasonChange,
  view,
  onViewChange,
  source,
  loading,
  onRefresh,
}: HeaderProps) {
  const quickSeasons = getQuickSeasons(availableSeasons[0] ?? 2026);
  return (
    <header className="app-header">
      <div className="brand-group">
        <div className="brand-mark" aria-hidden="true">
          F1
        </div>
        <div>
          <h1 className="brand-title">F1 Cumulative Standings</h1>
          <p className="brand-subtitle">
            Drivers &amp; Constructors Championship progression after every race weekend
          </p>
        </div>
      </div>

      <div className="header-controls">
        <div className="segmented-group" role="tablist" aria-label="Championship view">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'drivers'}
            className={`segmented-btn ${view === 'drivers' ? 'active-red' : ''}`}
            onClick={() => onViewChange('drivers')}
          >
            <Trophy size={14} />
            Drivers
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'constructors'}
            className={`segmented-btn ${view === 'constructors' ? 'active-red' : ''}`}
            onClick={() => onViewChange('constructors')}
          >
            <Users size={14} />
            Constructors
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'split'}
            className={`segmented-btn ${view === 'split' ? 'active-red' : ''}`}
            onClick={() => onViewChange('split')}
          >
            <Columns2 size={14} />
            Both
          </button>
        </div>

        <div className="season-select-wrap">
          <div className="segmented-group" aria-label="Quick season select">
            {quickSeasons.map((yr) => (
              <button
                key={yr}
                type="button"
                className={`segmented-btn mono ${season === yr ? 'active' : ''}`}
                onClick={() => onSeasonChange(yr)}
                disabled={loading}
              >
                {yr}
              </button>
            ))}
          </div>

          <select
            aria-label="Select any Formula 1 season"
            className="season-select mono"
            value={season}
            onChange={(e) => onSeasonChange(Number(e.target.value))}
            disabled={loading}
          >
            {availableSeasons.map((yr) => (
              <option key={yr} value={yr}>
                {yr} Season
              </option>
            ))}
          </select>
        </div>

        <div
          className="status-badge"
          title={
            source === 'bundled'
              ? 'Instant pre-packed official Jolpica F1 snapshot (click Refresh for live API fetch)'
              : 'Data provided by Jolpica F1 (Ergast-compatible API)'
          }
        >
          <span
            className={`status-dot ${
              source === 'cache' ? 'cache' : source === 'bundled' ? 'bundled' : ''
            }`}
          />
          <span>
            {source === 'bundled' ? 'Instant Snapshot' : source === 'cache' ? 'Cached' : 'Live API'}
          </span>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onRefresh}
          disabled={loading}
          title="Force refresh season data from Jolpica F1 API"
          aria-label="Refresh season data"
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          Refresh
        </button>
      </div>
    </header>
  );
}
