import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import { RaceWeekendInfo } from '../types/f1';

interface RoundScrubberProps {
  races: RaceWeekendInfo[];
  selectedRoundIndex: number;
  onSelectRoundIndex: (index: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const dt = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function RoundScrubber({
  races,
  selectedRoundIndex,
  onSelectRoundIndex,
  isPlaying,
  onTogglePlay,
}: RoundScrubberProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const activeChipRef = useRef<HTMLButtonElement | null>(null);
  const currentRace = races[selectedRoundIndex];

  useEffect(() => {
    const track = trackRef.current;
    const chip = activeChipRef.current;
    if (!track || !chip) return;
    // Scroll ONLY the horizontal pill track — never the outer page viewport (fixes iOS shift)
    const targetLeft = chip.offsetLeft - (track.clientWidth - chip.offsetWidth) / 2;
    track.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: 'smooth',
    });
  }, [selectedRoundIndex]);

  if (!currentRace) return null;

  return (
    <section className="panel scrubber-panel" aria-label="Race weekend timeline scrubber">
      <div className="scrubber-top">
        <div className="scrubber-headline">
          <span className="round-pill-tag mono">
            Round {currentRace.round} / {races.length}
          </span>
          <span className="scrubber-race-name">{currentRace.raceName}</span>
          {currentRace.hasSprint && (
            <span className="sprint-tag">
              <Zap size={11} />
              Sprint Weekend
            </span>
          )}
          <span className="scrubber-race-meta">
            {currentRace.circuitName}
            {currentRace.date ? ` · ${formatDate(currentRace.date)}` : ''}
          </span>
        </div>

        <div className="scrubber-controls">
          <button
            type="button"
            className="icon-btn"
            onClick={() => onSelectRoundIndex(0)}
            disabled={selectedRoundIndex === 0}
            aria-label="Jump to Round 1"
            title="Jump to Round 1"
          >
            <RotateCcw size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onSelectRoundIndex(Math.max(0, selectedRoundIndex - 1))}
            disabled={selectedRoundIndex === 0}
            aria-label="Previous race weekend"
            title="Previous race weekend"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            className="icon-btn primary"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause season replay' : 'Play season replay'}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            {isPlaying ? 'Pause' : 'Replay Season'}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onSelectRoundIndex(Math.min(races.length - 1, selectedRoundIndex + 1))}
            disabled={selectedRoundIndex >= races.length - 1}
            aria-label="Next race weekend"
            title="Next race weekend"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      <div className="scrubber-slider-row">
        <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          R{races[0].round}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(0, races.length - 1)}
          value={selectedRoundIndex}
          onChange={(e) => onSelectRoundIndex(Number(e.target.value))}
          className="scrubber-range"
          aria-label="Scrub through race weekends"
        />
        <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          R{races[races.length - 1].round}
        </span>
      </div>

      <div className="round-pills-track" ref={trackRef} role="listbox" aria-label="Race weekends">
        {races.map((race, idx) => {
          const isActive = idx === selectedRoundIndex;
          const isPast = idx < selectedRoundIndex;
          return (
            <button
              key={race.round}
              ref={isActive ? activeChipRef : null}
              type="button"
              role="option"
              aria-selected={isActive}
              className={`round-chip ${isActive ? 'active' : isPast ? 'past' : ''}`}
              onClick={() => onSelectRoundIndex(idx)}
              title={`Round ${race.round}: ${race.raceName}${race.hasSprint ? ' (Sprint)' : ''}`}
            >
              {race.hasSprint && <span className="round-chip-sprint" title="Sprint Weekend" />}
              <span className="round-chip-num mono">R{race.round}</span>
              <span className="round-chip-code">{race.code}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
