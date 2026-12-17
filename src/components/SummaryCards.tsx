import { Award, Flag, TrendingUp, Trophy } from 'lucide-react';
import { ChampionshipView, SeasonDataset } from '../types/f1';
import { formatPoints } from '../data/teamColors';

interface SummaryCardsProps {
  dataset: SeasonDataset;
  selectedRoundIndex: number;
  view: ChampionshipView;
}

export function SummaryCards({ dataset, selectedRoundIndex, view }: SummaryCardsProps) {
  const race = dataset.races[selectedRoundIndex];
  if (!race) return null;

  const isConstructorsPrimary = view === 'constructors';

  const driversAtRound = [...dataset.drivers].sort(
    (a, b) =>
      (a.rounds[selectedRoundIndex]?.rankAfterRound ?? 99) -
      (b.rounds[selectedRoundIndex]?.rankAfterRound ?? 99)
  );
  const constructorsAtRound = [...dataset.constructors].sort(
    (a, b) =>
      (a.rounds[selectedRoundIndex]?.rankAfterRound ?? 99) -
      (b.rounds[selectedRoundIndex]?.rankAfterRound ?? 99)
  );

  const p1Driver = driversAtRound[0];
  const p2Driver = driversAtRound[1];
  const p1Constructor = constructorsAtRound[0];
  const p2Constructor = constructorsAtRound[1];

  const topDriverWeekend = [...dataset.drivers].sort(
    (a, b) =>
      (b.rounds[selectedRoundIndex]?.weekendPoints ?? 0) -
      (a.rounds[selectedRoundIndex]?.weekendPoints ?? 0)
  )[0];
  const topConstructorWeekend = [...dataset.constructors].sort(
    (a, b) =>
      (b.rounds[selectedRoundIndex]?.weekendPoints ?? 0) -
      (a.rounds[selectedRoundIndex]?.weekendPoints ?? 0)
  )[0];

  const leadItem = isConstructorsPrimary
    ? {
        label: `Constructors Leader · After R${race.round}`,
        name: p1Constructor?.shortName ?? '—',
        points: p1Constructor?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0,
        color: p1Constructor?.color ?? '#e10600',
        sub: p2Constructor
          ? `+${formatPoints((p1Constructor?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0) - (p2Constructor?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0))} pts ahead of ${p2Constructor.shortName}`
          : 'Leading championship',
      }
    : {
        label: `Drivers Leader · After R${race.round}`,
        name: p1Driver?.fullName ?? '—',
        points: p1Driver?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0,
        color: p1Driver?.color ?? '#e10600',
        sub: p2Driver
          ? `${p1Driver?.primaryConstructorName} · +${formatPoints((p1Driver?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0) - (p2Driver?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0))} pts over ${p2Driver.code}`
          : p1Driver?.primaryConstructorName ?? '',
      };

  const secondCard =
    view === 'split'
      ? {
          label: `Constructors Leader · After R${race.round}`,
          name: p1Constructor?.shortName ?? '—',
          points: p1Constructor?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0,
          color: p1Constructor?.color ?? '#38bdf8',
          sub: p2Constructor
            ? `+${formatPoints((p1Constructor?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0) - (p2Constructor?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0))} pts ahead of ${p2Constructor.shortName}`
            : '',
        }
      : isConstructorsPrimary
        ? {
            label: `P2 Constructor · Gap`,
            name: p2Constructor?.shortName ?? '—',
            points: p2Constructor?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0,
            color: p2Constructor?.color ?? '#64748b',
            sub: p2Constructor
              ? `-${formatPoints(p2Constructor.rounds[selectedRoundIndex]?.gapToLeader ?? 0)} pts to lead · +${formatPoints(p2Constructor.rounds[selectedRoundIndex]?.weekendPoints ?? 0)} this weekend`
              : '',
          }
        : {
            label: `P2 Challenger · Gap`,
            name: p2Driver?.fullName ?? '—',
            points: p2Driver?.rounds[selectedRoundIndex]?.cumulativePoints ?? 0,
            color: p2Driver?.color ?? '#64748b',
            sub: p2Driver
              ? `${p2Driver.primaryConstructorName} · -${formatPoints(p2Driver.rounds[selectedRoundIndex]?.gapToLeader ?? 0)} pts to lead`
              : '',
          };

  const weekendHaul = isConstructorsPrimary
    ? {
        name: topConstructorWeekend?.shortName ?? '—',
        pts: topConstructorWeekend?.rounds[selectedRoundIndex]?.weekendPoints ?? 0,
        gpPts: topConstructorWeekend?.rounds[selectedRoundIndex]?.gpPoints ?? 0,
        sprPts: topConstructorWeekend?.rounds[selectedRoundIndex]?.sprintPoints ?? 0,
        color: topConstructorWeekend?.color ?? '#22c55e',
      }
    : {
        name: topDriverWeekend?.fullName ?? '—',
        pts: topDriverWeekend?.rounds[selectedRoundIndex]?.weekendPoints ?? 0,
        gpPts: topDriverWeekend?.rounds[selectedRoundIndex]?.gpPoints ?? 0,
        sprPts: topDriverWeekend?.rounds[selectedRoundIndex]?.sprintPoints ?? 0,
        color: topDriverWeekend?.color ?? '#22c55e',
      };

  const gpWinnerConstructor = race.gpWinnerConstructorId
    ? dataset.constructors.find((c) => c.constructorId === race.gpWinnerConstructorId)
    : undefined;
  const sprintWinnerDriver = race.sprintWinnerId
    ? dataset.drivers.find((d) => d.driverId === race.sprintWinnerId)
    : undefined;
  const sprintWinnerConstructorId =
    sprintWinnerDriver?.rounds[selectedRoundIndex]?.constructorId ??
    sprintWinnerDriver?.primaryConstructorId;
  const sprintWinnerConstructor = sprintWinnerConstructorId
    ? dataset.constructors.find((c) => c.constructorId === sprintWinnerConstructorId)
    : undefined;

  return (
    <section className="kpi-grid" aria-label="Championship summary metrics">
      <div className="kpi-card">
        <div className="kpi-accent" style={{ background: leadItem.color }} />
        <div className="kpi-label">
          <span>{leadItem.label}</span>
          <Trophy size={13} color={leadItem.color} />
        </div>
        <div className="kpi-value-row">
          <span className="kpi-main">{leadItem.name}</span>
          <span className="kpi-score mono">{formatPoints(leadItem.points)}</span>
        </div>
        <div className="kpi-sub">{leadItem.sub}</div>
      </div>

      <div className="kpi-card">
        <div className="kpi-accent" style={{ background: secondCard.color }} />
        <div className="kpi-label">
          <span>{secondCard.label}</span>
          <Award size={13} color={secondCard.color} />
        </div>
        <div className="kpi-value-row">
          <span className="kpi-main">{secondCard.name}</span>
          <span className="kpi-score mono">{formatPoints(secondCard.points)}</span>
        </div>
        <div className="kpi-sub">{secondCard.sub}</div>
      </div>

      <div className="kpi-card">
        <div className="kpi-accent" style={{ background: weekendHaul.color }} />
        <div className="kpi-label">
          <span>Top Weekend Haul · R{race.round}</span>
          <TrendingUp size={13} color="#4ade80" />
        </div>
        <div className="kpi-value-row">
          <span className="kpi-main">{weekendHaul.name}</span>
          <span className="kpi-score mono" style={{ color: '#4ade80' }}>
            +{formatPoints(weekendHaul.pts)}
          </span>
        </div>
        <div className="kpi-sub mono">
          {race.hasSprint
            ? `${formatPoints(weekendHaul.gpPts)} GP + ${formatPoints(weekendHaul.sprPts)} Sprint`
            : `${formatPoints(weekendHaul.gpPts)} Grand Prix pts`}
        </div>
      </div>

      <div className="kpi-card">
        <div
          className="kpi-accent"
          style={{
            background: isConstructorsPrimary
              ? gpWinnerConstructor?.color ?? 'var(--accent-red)'
              : 'var(--accent-red)',
          }}
        />
        <div className="kpi-label">
          <span>Weekend Winner · {race.shortName}</span>
          <Flag
            size={13}
            color={isConstructorsPrimary ? gpWinnerConstructor?.color ?? '#ff5c57' : '#ff5c57'}
          />
        </div>
        <div className="kpi-value-row">
          <span className="kpi-main">
            {isConstructorsPrimary
              ? gpWinnerConstructor?.shortName ?? '—'
              : race.gpWinnerName ?? '—'}
          </span>
        </div>
        <div className="kpi-sub">
          {isConstructorsPrimary ? (
            race.hasSprint && sprintWinnerConstructor ? (
              <span>Sprint: {sprintWinnerConstructor.shortName}</span>
            ) : (
              <span>{race.circuitName}</span>
            )
          ) : race.hasSprint && race.sprintWinnerName ? (
            <span>Sprint: {race.sprintWinnerName}</span>
          ) : race.fastestLapDriverName ? (
            <span>
              FL: {race.fastestLapDriverName}
              {race.fastestLapTime ? ` (${race.fastestLapTime})` : ''}
            </span>
          ) : (
            <span>{race.circuitName}</span>
          )}
        </div>
      </div>
    </section>
  );
}
