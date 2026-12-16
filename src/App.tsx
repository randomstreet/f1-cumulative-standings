import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { ChampionshipView, SeasonDataset } from './types/f1';
import { clearSeasonCache, loadSeasonDataset, LoadProgress } from './services/f1Api';
import { Header } from './components/Header';
import { RoundScrubber } from './components/RoundScrubber';
import { SummaryCards } from './components/SummaryCards';
import {
  constructorsToChartSeries,
  CumulativeChart,
  driversToChartSeries,
} from './components/CumulativeChart';
import { StandingsTable } from './components/StandingsTable';
import { WeekendBreakdown } from './components/WeekendBreakdown';
import { CumulativeMatrix } from './components/CumulativeMatrix';

const BASE_LATEST_SEASON = 2026;
const FIRST_SEASON = 1950;
const LATEST_SEASON = Math.max(BASE_LATEST_SEASON, new Date().getFullYear());

export default function App() {
  const availableSeasons = useMemo(() => {
    const yrs: number[] = [];
    for (let y = LATEST_SEASON; y >= FIRST_SEASON; y--) yrs.push(y);
    return yrs;
  }, []);

  const [season, setSeason] = useState<number>(LATEST_SEASON);
  const autoFallbackCheckedRef = useRef<boolean>(false);
  const [view, setView] = useState<ChampionshipView>('drivers');
  const [dataset, setDataset] = useState<SeasonDataset | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [progress, setProgress] = useState<LoadProgress>({
    label: 'Connecting to Jolpica F1 API...',
    percent: 5,
  });
  const [error, setError] = useState<string | null>(null);

  const [selectedRoundIndex, setSelectedRoundIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [pinnedDriverIds, setPinnedDriverIds] = useState<Set<string>>(new Set());
  const [pinnedConstructorIds, setPinnedConstructorIds] = useState<Set<string>>(new Set());
  const [matrixMode, setMatrixMode] = useState<'drivers' | 'constructors'>('drivers');

  const fetchSeason = useCallback(async (targetSeason: number, forceRefresh = false) => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setIsPlaying(false);
    setProgress({ label: `Loading ${targetSeason} Formula 1 season...`, percent: 6 });

    try {
      if (forceRefresh) {
        clearSeasonCache(targetSeason);
      }
      const data = await loadSeasonDataset(targetSeason, {
        forceRefresh,
        onProgress: setProgress,
        signal: controller.signal,
      });

      if (data.completedRounds === 0) {
        setDataset(null);
        setError(`No completed Grand Prix results are available yet for the ${targetSeason} season.`);
      } else {
        setDataset(data);
        setSelectedRoundIndex(data.completedRounds - 1);
        setPinnedDriverIds(new Set());
        setPinnedConstructorIds(new Set());
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load Formula 1 season data from Jolpica API.'
      );
    } finally {
      setLoading(false);
    }

    return () => controller.abort();
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function run() {
      setLoading(true);
      setError(null);
      setIsPlaying(false);
      setProgress({ label: `Loading ${season} Formula 1 season...`, percent: 6 });

      try {
        const data = await loadSeasonDataset(season, {
          onProgress: (p) => {
            if (active) setProgress(p);
          },
          signal: controller.signal,
        });
        if (!active) return;

        if (data.completedRounds === 0) {
          // During off-season (e.g., Jan–Feb before Round 1), seamlessly fall back
          // to the previous completed season on initial load.
          if (
            !autoFallbackCheckedRef.current &&
            season === LATEST_SEASON &&
            season > BASE_LATEST_SEASON
          ) {
            autoFallbackCheckedRef.current = true;
            setSeason(season - 1);
            return;
          }
          autoFallbackCheckedRef.current = true;
          setDataset(null);
          setError(`No completed Grand Prix results are available yet for the ${season} season.`);
        } else {
          autoFallbackCheckedRef.current = true;
          setDataset(data);
          setSelectedRoundIndex(data.completedRounds - 1);
          setPinnedDriverIds(new Set());
          setPinnedConstructorIds(new Set());
        }
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        if (
          !autoFallbackCheckedRef.current &&
          season === LATEST_SEASON &&
          season > BASE_LATEST_SEASON
        ) {
          autoFallbackCheckedRef.current = true;
          setSeason(season - 1);
          return;
        }
        autoFallbackCheckedRef.current = true;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load Formula 1 season data from Jolpica API.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [season]);

  // Season replay interval
  useEffect(() => {
    if (!isPlaying || !dataset) return;
    const maxIdx = dataset.races.length - 1;
    const timer = window.setInterval(() => {
      setSelectedRoundIndex((prev) => {
        if (prev >= maxIdx) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 750);
    return () => window.clearInterval(timer);
  }, [isPlaying, dataset]);

  // Keyboard arrow navigation across race weekends
  useEffect(() => {
    if (!dataset) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowLeft') {
        setIsPlaying(false);
        setSelectedRoundIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'ArrowRight') {
        setIsPlaying(false);
        setSelectedRoundIndex((prev) => Math.min(dataset.races.length - 1, prev + 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dataset]);

  // Keep matrix mode synced when switching between Drivers / Constructors tabs
  useEffect(() => {
    if (view === 'drivers') setMatrixMode('drivers');
    if (view === 'constructors') setMatrixMode('constructors');
  }, [view]);

  const handleTogglePlay = () => {
    if (!dataset) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (selectedRoundIndex >= dataset.races.length - 1) {
      setSelectedRoundIndex(0);
    }
    setIsPlaying(true);
  };

  const handleSelectRound = (idx: number) => {
    setIsPlaying(false);
    setSelectedRoundIndex(idx);
  };

  const toggleDriverPin = (id: string) => {
    setPinnedDriverIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleConstructorPin = (id: string) => {
    setPinnedConstructorIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const driverChartSeries = useMemo(
    () => (dataset ? driversToChartSeries(dataset.drivers) : []),
    [dataset]
  );
  const constructorChartSeries = useMemo(
    () => (dataset ? constructorsToChartSeries(dataset.constructors) : []),
    [dataset]
  );

  const selectedRace = dataset?.races[selectedRoundIndex];

  return (
    <div className="app-shell">
      <Header
        season={season}
        availableSeasons={availableSeasons}
        onSeasonChange={setSeason}
        view={view}
        onViewChange={setView}
        source={dataset?.source}
        loading={loading}
        onRefresh={() => fetchSeason(season, true)}
      />

      {loading && (
        <section className="state-card" aria-live="polite">
          <RefreshCw size={28} color="var(--accent-red)" className="spin" />
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 17 }}>
              Loading {season} F1 Championship Data
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              {progress.label}
            </p>
          </div>
          <div className="progress-track" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-fill" style={{ width: `${progress.percent}%` }} />
          </div>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {progress.percent}%
          </span>
        </section>
      )}

      {!loading && error && (
        <section className="state-card" role="alert">
          <AlertTriangle size={30} color="#f59e0b" />
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: 17 }}>Could not load {season} season</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 480 }}>
              {error}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="icon-btn primary" onClick={() => fetchSeason(season, true)}>
              <RefreshCw size={14} />
              Retry {season}
            </button>
            {season !== 2025 && (
              <button type="button" className="icon-btn" onClick={() => setSeason(2025)}>
                Load 2025 Season
              </button>
            )}
            {season !== 2024 && (
              <button type="button" className="icon-btn" onClick={() => setSeason(2024)}>
                Load 2024 Season
              </button>
            )}
          </div>
        </section>
      )}

      {!loading && !error && dataset && selectedRace && (
        <main style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <RoundScrubber
            races={dataset.races}
            selectedRoundIndex={selectedRoundIndex}
            onSelectRoundIndex={handleSelectRound}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
          />

          <SummaryCards
            dataset={dataset}
            selectedRoundIndex={selectedRoundIndex}
            view={view}
          />

          {view === 'drivers' && (
            <CumulativeChart
              title={`${dataset.season} Drivers Championship Progression`}
              subtitle={`Cumulative points (GP + Sprint) across ${dataset.completedRounds} race weekends · Dashed lines distinguish teammates`}
              races={dataset.races}
              series={driverChartSeries}
              selectedRoundIndex={selectedRoundIndex}
              onSelectRoundIndex={handleSelectRound}
              pinnedIds={pinnedDriverIds}
              onTogglePin={toggleDriverPin}
              onClearPins={() => setPinnedDriverIds(new Set())}
            />
          )}

          {view === 'constructors' && (
            <CumulativeChart
              title={`${dataset.season} Constructors Championship Progression`}
              subtitle={`Cumulative constructor points (both cars, GP + Sprint) across ${dataset.completedRounds} race weekends`}
              races={dataset.races}
              series={constructorChartSeries}
              selectedRoundIndex={selectedRoundIndex}
              onSelectRoundIndex={handleSelectRound}
              pinnedIds={pinnedConstructorIds}
              onTogglePin={toggleConstructorPin}
              onClearPins={() => setPinnedConstructorIds(new Set())}
            />
          )}

          {view === 'split' && (
            <div className="split-charts-grid">
              <CumulativeChart
                title={`${dataset.season} Drivers Cumulative`}
                subtitle="Top contenders after each race weekend"
                races={dataset.races}
                series={driverChartSeries}
                selectedRoundIndex={selectedRoundIndex}
                onSelectRoundIndex={handleSelectRound}
                pinnedIds={pinnedDriverIds}
                onTogglePin={toggleDriverPin}
                onClearPins={() => setPinnedDriverIds(new Set())}
                compact
              />
              <CumulativeChart
                title={`${dataset.season} Constructors Cumulative`}
                subtitle="Team championship trajectories"
                races={dataset.races}
                series={constructorChartSeries}
                selectedRoundIndex={selectedRoundIndex}
                onSelectRoundIndex={handleSelectRound}
                pinnedIds={pinnedConstructorIds}
                onTogglePin={toggleConstructorPin}
                onClearPins={() => setPinnedConstructorIds(new Set())}
                compact
              />
            </div>
          )}

          {view === 'split' ? (
            <div className="split-charts-grid">
              <StandingsTable
                mode="drivers"
                drivers={dataset.drivers}
                constructors={dataset.constructors}
                race={selectedRace}
                selectedRoundIndex={selectedRoundIndex}
                pinnedIds={pinnedDriverIds}
                onTogglePin={toggleDriverPin}
              />
              <StandingsTable
                mode="constructors"
                drivers={dataset.drivers}
                constructors={dataset.constructors}
                race={selectedRace}
                selectedRoundIndex={selectedRoundIndex}
                pinnedIds={pinnedConstructorIds}
                onTogglePin={toggleConstructorPin}
              />
            </div>
          ) : (
            <div className="main-lower-grid">
              <StandingsTable
                mode={view}
                drivers={dataset.drivers}
                constructors={dataset.constructors}
                race={selectedRace}
                selectedRoundIndex={selectedRoundIndex}
                pinnedIds={view === 'drivers' ? pinnedDriverIds : pinnedConstructorIds}
                onTogglePin={view === 'drivers' ? toggleDriverPin : toggleConstructorPin}
              />
              <WeekendBreakdown
                race={selectedRace}
                selectedRoundIndex={selectedRoundIndex}
                drivers={dataset.drivers}
                constructors={dataset.constructors}
              />
            </div>
          )}

          {view === 'split' && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <div className="segmented-group" role="group" aria-label="Matrix championship toggle">
                <button
                  type="button"
                  className={`segmented-btn ${matrixMode === 'drivers' ? 'active' : ''}`}
                  onClick={() => setMatrixMode('drivers')}
                >
                  Drivers Grid
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${matrixMode === 'constructors' ? 'active' : ''}`}
                  onClick={() => setMatrixMode('constructors')}
                >
                  Constructors Grid
                </button>
              </div>
            </div>
          )}

          <CumulativeMatrix
            mode={view === 'split' ? matrixMode : view}
            races={dataset.races}
            drivers={dataset.drivers}
            constructors={dataset.constructors}
            selectedRoundIndex={selectedRoundIndex}
            onSelectRoundIndex={handleSelectRound}
            pinnedIds={(view === 'split' ? matrixMode : view) === 'drivers' ? pinnedDriverIds : pinnedConstructorIds}
            onTogglePin={(view === 'split' ? matrixMode : view) === 'drivers' ? toggleDriverPin : toggleConstructorPin}
          />
        </main>
      )}

      <footer className="app-footer">
        <span>
          Data via Jolpica F1 API (Ergast-compatible) · Includes Grand Prix + Sprint points &amp; FIA countback tie-breaking
        </span>
        <span>Tip: Use ← / → arrow keys to step through race weekends</span>
      </footer>
    </div>
  );
}
