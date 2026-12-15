import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Eye, Layers, X } from 'lucide-react';
import {
  ChartMetric,
  ConstructorSeries,
  DriverSeries,
  RaceWeekendInfo,
} from '../types/f1';
import { formatPoints } from '../data/teamColors';

export interface ChartSeriesItem {
  id: string;
  label: string;
  shortLabel: string;
  subLabel: string;
  color: string;
  strokeDasharray?: string;
  values: Array<{
    round: number;
    cumulative: number;
    gap: number;
    weekend: number;
    gpPoints: number;
    sprintPoints: number;
    rank: number;
  }>;
}

export function driversToChartSeries(drivers: DriverSeries[]): ChartSeriesItem[] {
  return drivers.map((d) => ({
    id: d.driverId,
    label: d.fullName,
    shortLabel: d.code,
    subLabel: d.primaryConstructorName,
    color: d.color,
    strokeDasharray: d.teammateIndex === 1 ? '6 3.5' : d.teammateIndex >= 2 ? '2.5 3' : undefined,
    values: d.rounds.map((r) => ({
      round: r.round,
      cumulative: r.cumulativePoints,
      gap: -r.gapToLeader, // 0 at top, negative below
      weekend: r.weekendPoints,
      gpPoints: r.gpPoints,
      sprintPoints: r.sprintPoints,
      rank: r.rankAfterRound,
    })),
  }));
}

export function constructorsToChartSeries(constructors: ConstructorSeries[]): ChartSeriesItem[] {
  return constructors.map((c) => ({
    id: c.constructorId,
    label: c.name,
    shortLabel: c.shortName,
    subLabel: c.driverCodes.join(' / '),
    color: c.color,
    values: c.rounds.map((r) => ({
      round: r.round,
      cumulative: r.cumulativePoints,
      gap: -r.gapToLeader,
      weekend: r.weekendPoints,
      gpPoints: r.gpPoints,
      sprintPoints: r.sprintPoints,
      rank: r.rankAfterRound,
    })),
  }));
}

interface CumulativeChartProps {
  title: string;
  subtitle: string;
  races: RaceWeekendInfo[];
  series: ChartSeriesItem[];
  selectedRoundIndex: number;
  onSelectRoundIndex: (index: number) => void;
  pinnedIds: Set<string>;
  onTogglePin: (id: string) => void;
  onClearPins: () => void;
  compact?: boolean;
}

type TopLimit = 5 | 10 | 'all';

function getNiceTicks(minVal: number, maxVal: number, count = 5): number[] {
  if (minVal === maxVal) {
    return [minVal, minVal + 25];
  }
  const range = maxVal - minVal;
  const roughStep = range / count;
  const pow10 = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const candidates = [1, 2, 2.5, 5, 10];
  let step = pow10;
  for (const c of candidates) {
    if (c * pow10 >= roughStep) {
      step = c * pow10;
      break;
    }
  }
  const start = Math.floor(minVal / step) * step;
  const end = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step * 0.001; v += step) {
    ticks.push(Math.round(v * 100) / 100);
  }
  return ticks;
}

export function CumulativeChart({
  title,
  subtitle,
  races,
  series,
  selectedRoundIndex,
  onSelectRoundIndex,
  pinnedIds,
  onTogglePin,
  onClearPins,
  compact = false,
}: CumulativeChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(() =>
    typeof window !== 'undefined' ? Math.max(280, Math.min(860, window.innerWidth - 56)) : 860
  );
  const [metric, setMetric] = useState<ChartMetric>('cumulative');
  const [topLimit, setTopLimit] = useState<TopLimit>(compact ? 5 : 10);
  const [clipToRound, setClipToRound] = useState(false);
  const [hoveredRoundIdx, setHoveredRoundIdx] = useState<number | null>(null);
  const [hoveredSeriesId, setHoveredSeriesId] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const initial = Math.floor(el.getBoundingClientRect().width);
    if (initial > 200) {
      setWidth(initial);
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width;
      if (next && next > 200) {
        setWidth(Math.floor(next));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Determine which series are visible (sorted by rank at selectedRoundIndex)
  const orderedSeries = useMemo(() => {
    return [...series].sort((a, b) => {
      const ra = a.values[selectedRoundIndex]?.rank ?? 99;
      const rb = b.values[selectedRoundIndex]?.rank ?? 99;
      return ra - rb;
    });
  }, [series, selectedRoundIndex]);

  const visibleSeries = useMemo(() => {
    if (pinnedIds.size > 0) {
      return orderedSeries.filter((s) => pinnedIds.has(s.id));
    }
    if (topLimit === 'all') return orderedSeries;
    return orderedSeries.slice(0, topLimit);
  }, [orderedSeries, pinnedIds, topLimit]);

  const isNarrow = width < 520;
  const height = compact ? 330 : isNarrow ? 340 : 410;
  const padLeft = isNarrow ? 38 : 50;
  const padRight = isNarrow ? 88 : compact ? 124 : 136;
  const padTop = 20;
  const padBottom = 42;
  const plotW = Math.max(120, width - padLeft - padRight);
  const plotH = Math.max(140, height - padTop - padBottom);

  const maxDisplayIdx = clipToRound ? selectedRoundIndex : races.length - 1;

  const getValue = (item: ChartSeriesItem, roundIdx: number): number => {
    const pt = item.values[roundIdx];
    if (!pt) return 0;
    if (metric === 'gap') return pt.gap;
    if (metric === 'weekend') return pt.weekend;
    return pt.cumulative;
  };

  // Compute Y scale across visible series
  const { yTicks, yMin, yMax } = useMemo(() => {
    let minV = metric === 'gap' ? -25 : 0;
    let maxV = metric === 'gap' ? 0 : 25;

    for (const s of visibleSeries) {
      for (let i = 0; i <= maxDisplayIdx; i++) {
        const v = getValue(s, i);
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
    }

    if (metric === 'gap') {
      maxV = 0;
      minV = Math.min(minV, -10);
    } else {
      minV = 0;
      maxV = Math.max(maxV, 25);
    }

    const ticks = getNiceTicks(minV, maxV, 5);
    return {
      yTicks: ticks,
      yMin: ticks[0] ?? minV,
      yMax: ticks[ticks.length - 1] ?? maxV,
    };
  }, [visibleSeries, maxDisplayIdx, metric]);

  const xForRound = (roundIdx: number): number => {
    if (races.length <= 1) return padLeft + plotW / 2;
    return padLeft + (roundIdx / (races.length - 1)) * plotW;
  };

  const yForValue = (val: number): number => {
    if (yMax === yMin) return padTop + plotH / 2;
    const ratio = (val - yMin) / (yMax - yMin);
    return padTop + plotH - ratio * plotH;
  };

  // Collision-resolved right-side callout labels at anchor round
  const labelRoundIdx = clipToRound ? selectedRoundIndex : races.length - 1;
  const endLabels = useMemo(() => {
    const raw = visibleSeries
      .slice(0, 12)
      .map((s) => {
        const v = getValue(s, labelRoundIdx);
        return {
          id: s.id,
          shortLabel: s.shortLabel,
          color: s.color,
          value: v,
          targetY: yForValue(v),
          y: yForValue(v),
        };
      })
      .sort((a, b) => a.targetY - b.targetY);

    const minSpacing = 15;
    for (let i = 1; i < raw.length; i++) {
      if (raw[i].y - raw[i - 1].y < minSpacing) {
        raw[i].y = raw[i - 1].y + minSpacing;
      }
    }
    const maxY = padTop + plotH - 6;
    if (raw.length > 0 && raw[raw.length - 1].y > maxY) {
      raw[raw.length - 1].y = maxY;
      for (let i = raw.length - 2; i >= 0; i--) {
        if (raw[i + 1].y - raw[i].y < minSpacing) {
          raw[i].y = raw[i + 1].y - minSpacing;
        }
      }
    }
    return raw;
  }, [visibleSeries, labelRoundIdx, yMin, yMax, plotH]);

  const buildPath = (item: ChartSeriesItem, startIdx: number, endIdx: number): string => {
    if (endIdx < startIdx) return '';
    const cmds: string[] = [];
    for (let i = startIdx; i <= endIdx; i++) {
      const x = xForRound(i);
      const y = yForValue(getValue(item, i));
      cmds.push(`${i === startIdx ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return cmds.join(' ');
  };

  const handlePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    if (relX < padLeft - 12 || relX > padLeft + plotW + 12 || races.length === 0) {
      setHoveredRoundIdx(null);
      return;
    }
    if (races.length === 1) {
      setHoveredRoundIdx(0);
      return;
    }
    const frac = Math.max(0, Math.min(1, (relX - padLeft) / plotW));
    const nearest = Math.round(frac * (races.length - 1));
    setHoveredRoundIdx(Math.min(nearest, maxDisplayIdx));
  };

  const handleChartClick = () => {
    if (hoveredRoundIdx !== null) {
      onSelectRoundIndex(hoveredRoundIdx);
    }
  };

  const tooltipRoundIdx = hoveredRoundIdx;
  const tooltipRace = tooltipRoundIdx !== null ? races[tooltipRoundIdx] : null;
  const tooltipRows = useMemo(() => {
    if (tooltipRoundIdx === null) return [];
    return [...visibleSeries]
      .map((s) => ({
        series: s,
        point: s.values[tooltipRoundIdx],
      }))
      .filter((entry) => entry.point !== undefined)
      .sort((a, b) => {
        if (metric === 'weekend') {
          return b.point.weekend - a.point.weekend || a.point.rank - b.point.rank;
        }
        return a.point.rank - b.point.rank;
      })
      .slice(0, 8);
  }, [tooltipRoundIdx, visibleSeries, metric]);

  const tooltipOnRight =
    tooltipRoundIdx !== null && xForRound(tooltipRoundIdx) < padLeft + plotW * 0.55;

  // X-axis label stride to prevent crowding on narrow widths
  const xLabelStride =
    races.length <= 10 ? 1 : width < 620 ? Math.ceil(races.length / 7) : races.length > 18 ? 2 : 1;

  return (
    <section className="panel" aria-label={title}>
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">{title}</h2>
          <p className="panel-subtitle">{subtitle}</p>
        </div>

        <div className="chart-toolbar">
          <div className="segmented-group" role="group" aria-label="Chart metric">
            <button
              type="button"
              className={`segmented-btn ${metric === 'cumulative' ? 'active' : ''}`}
              onClick={() => setMetric('cumulative')}
            >
              Cumulative
            </button>
            <button
              type="button"
              className={`segmented-btn ${metric === 'gap' ? 'active' : ''}`}
              onClick={() => setMetric('gap')}
            >
              Gap to Lead
            </button>
            <button
              type="button"
              className={`segmented-btn ${metric === 'weekend' ? 'active' : ''}`}
              onClick={() => setMetric('weekend')}
            >
              Per Weekend
            </button>
          </div>

          {pinnedIds.size === 0 ? (
            <div className="segmented-group" role="group" aria-label="Visible contenders">
              {([5, 10, 'all'] as TopLimit[]).map((lim) => (
                <button
                  key={String(lim)}
                  type="button"
                  className={`segmented-btn ${topLimit === lim ? 'active' : ''}`}
                  onClick={() => setTopLimit(lim)}
                >
                  {lim === 'all' ? 'All' : `Top ${lim}`}
                </button>
              ))}
            </div>
          ) : (
            <button type="button" className="icon-btn" onClick={onClearPins}>
              <X size={13} />
              Comparing {pinnedIds.size} (Reset)
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            onClick={() => setClipToRound((v) => !v)}
            title="Toggle between clipping the chart at the selected round or showing full-season trails"
            aria-pressed={clipToRound}
          >
            {clipToRound ? <Eye size={13} /> : <Layers size={13} />}
            {clipToRound ? 'Clipped' : 'Full Trail'}
          </button>
        </div>
      </div>

      <div className="chart-stage" ref={containerRef}>
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${title} ${metric} line chart across ${races.length} race weekends`}
          style={{
            display: 'block',
            maxWidth: '100%',
            cursor: hoveredRoundIdx !== null ? 'pointer' : 'default',
          }}
          onMouseMove={handlePointerMove}
          onMouseLeave={() => setHoveredRoundIdx(null)}
          onClick={handleChartClick}
        >
          {/* Horizontal grid lines + Y ticks */}
          {yTicks.map((tick) => {
            const y = yForValue(tick);
            const isZero = tick === 0;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={padLeft + plotW}
                  y1={y}
                  y2={y}
                  stroke={isZero ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.06)'}
                  strokeDasharray={isZero ? undefined : '3 4'}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {formatPoints(tick)}
                </text>
              </g>
            );
          })}

          {/* Sprint weekend subtle vertical bands */}
          {races.map((race, idx) => {
            if (!race.hasSprint) return null;
            const x = xForRound(idx);
            return (
              <line
                key={`spr-${race.round}`}
                x1={x}
                x2={x}
                y1={padTop}
                y2={padTop + plotH}
                stroke="rgba(245, 158, 11, 0.14)"
                strokeWidth="1.5"
              />
            );
          })}

          {/* Selected Round Marker */}
          {races[selectedRoundIndex] && (
            <g>
              <line
                x1={xForRound(selectedRoundIndex)}
                x2={xForRound(selectedRoundIndex)}
                y1={padTop - 4}
                y2={padTop + plotH}
                stroke="rgba(225, 6, 0, 0.65)"
                strokeWidth="1.75"
              />
              <rect
                x={xForRound(selectedRoundIndex) - 18}
                y={padTop + plotH + 5}
                width="36"
                height="18"
                rx="4"
                fill="var(--accent-red)"
              />
              <text
                x={xForRound(selectedRoundIndex)}
                y={padTop + plotH + 17}
                textAnchor="middle"
                fill="#fff"
                fontSize="10"
                fontWeight="700"
                fontFamily="var(--font-mono)"
              >
                {races[selectedRoundIndex].code}
              </text>
            </g>
          )}

          {/* Hover Crosshair */}
          {hoveredRoundIdx !== null && hoveredRoundIdx !== selectedRoundIndex && (
            <line
              x1={xForRound(hoveredRoundIdx)}
              x2={xForRound(hoveredRoundIdx)}
              y1={padTop}
              y2={padTop + plotH}
              stroke="rgba(255,255,255,0.3)"
              strokeDasharray="4 4"
            />
          )}

          {/* Series Lines: dimmed future trail first, then bright path up to selectedRoundIndex */}
          {visibleSeries.map((s) => {
            const isFocused = hoveredSeriesId === null || hoveredSeriesId === s.id;
            const activeOpacity = isFocused ? 0.96 : 0.2;
            const trailOpacity = isFocused ? 0.22 : 0.06;
            const strokeW = hoveredSeriesId === s.id ? 3.2 : 2.3;

            const activePath = buildPath(s, 0, selectedRoundIndex);
            const futurePath =
              !clipToRound && selectedRoundIndex < races.length - 1
                ? buildPath(s, selectedRoundIndex, races.length - 1)
                : '';

            const selX = xForRound(selectedRoundIndex);
            const selY = yForValue(getValue(s, selectedRoundIndex));

            return (
              <g key={s.id}>
                {futurePath && (
                  <path
                    d={futurePath}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={strokeW - 0.5}
                    strokeDasharray={s.strokeDasharray}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={trailOpacity}
                  />
                )}
                {activePath && (
                  <path
                    d={activePath}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={strokeW}
                    strokeDasharray={s.strokeDasharray}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={activeOpacity}
                  />
                )}
                <circle
                  cx={selX}
                  cy={selY}
                  r={hoveredSeriesId === s.id ? 5 : 3.6}
                  fill={s.color}
                  stroke="#090b10"
                  strokeWidth="1.5"
                  opacity={activeOpacity}
                />
                {hoveredRoundIdx !== null && hoveredRoundIdx <= maxDisplayIdx && (
                  <circle
                    cx={xForRound(hoveredRoundIdx)}
                    cy={yForValue(getValue(s, hoveredRoundIdx))}
                    r={4.2}
                    fill={s.color}
                    stroke="#fff"
                    strokeWidth="1.3"
                    opacity={activeOpacity}
                  />
                )}
              </g>
            );
          })}

          {/* Direct right-edge labels */}
          {endLabels.map((lbl) => {
            const anchorX = xForRound(labelRoundIdx) + 12;
            const isDim = hoveredSeriesId !== null && hoveredSeriesId !== lbl.id;
            return (
              <g key={`lbl-${lbl.id}`} opacity={isDim ? 0.25 : 1}>
                <text
                  x={anchorX}
                  y={lbl.y + 4}
                  fill={lbl.color}
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {lbl.shortLabel}{' '}
                  <tspan fill="var(--text-secondary)" fontWeight="500">
                    {formatPoints(lbl.value)}
                  </tspan>
                </text>
              </g>
            );
          })}

          {/* X-axis round codes */}
          {races.map((race, idx) => {
            if (idx === selectedRoundIndex) return null;
            if (idx % xLabelStride !== 0 && idx !== races.length - 1) return null;
            const x = xForRound(idx);
            if (Math.abs(x - xForRound(selectedRoundIndex)) < 32) return null;
            return (
              <g key={`x-${race.round}`}>
                <text
                  x={x}
                  y={padTop + plotH + 17}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {race.code}
                </text>
                <text
                  x={x}
                  y={padTop + plotH + 31}
                  textAnchor="middle"
                  fill="rgba(154,164,184,0.45)"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                >
                  R{race.round}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Floating Tooltip */}
        {tooltipRace && tooltipRoundIdx !== null && tooltipRows.length > 0 && (
          <div
            className="chart-tooltip"
            style={
              tooltipOnRight
                ? { left: Math.min(width - 250, xForRound(tooltipRoundIdx) + 18) }
                : { right: Math.max(16, width - xForRound(tooltipRoundIdx) + 18) }
            }
          >
            <div className="chart-tooltip-header">
              <span>
                R{tooltipRace.round} · {tooltipRace.shortName}
              </span>
              {tooltipRace.hasSprint && (
                <span className="sprint-tag" style={{ padding: '1px 5px', fontSize: 9.5 }}>
                  Sprint
                </span>
              )}
            </div>
            <div className="chart-tooltip-rows">
              {tooltipRows.map(({ series: s, point }) => (
                <div className="chart-tooltip-row" key={s.id}>
                  <div className="chart-tooltip-left">
                    <span
                      className="legend-swatch"
                      style={{
                        background: s.strokeDasharray ? 'transparent' : s.color,
                        borderTop: s.strokeDasharray ? `2.5px dashed ${s.color}` : undefined,
                        height: s.strokeDasharray ? 0 : 3,
                      }}
                    />
                    <span className="chart-tooltip-name">
                      <strong className="mono" style={{ color: 'var(--text-muted)', marginRight: 5 }}>
                        P{point.rank}
                      </strong>
                      {s.shortLabel}
                    </span>
                  </div>
                  <div className="mono" style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                    {point.weekend > 0 && (
                      <span style={{ color: '#4ade80', fontSize: 11 }}>
                        +{formatPoints(point.weekend)}
                      </span>
                    )}
                    <span style={{ fontWeight: 700 }}>
                      {metric === 'gap'
                        ? point.gap === 0
                          ? 'LEAD'
                          : formatPoints(point.gap)
                        : formatPoints(point.cumulative)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 7, fontSize: 10.5, color: 'var(--text-muted)' }}>
              Click chart to lock scrubber to Round {tooltipRace.round}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Legend Pills */}
      <div className="chart-legend" role="group" aria-label="Click to pin or compare contenders">
        {orderedSeries.map((s) => {
          const isPinned = pinnedIds.has(s.id);
          const isDimmed = pinnedIds.size > 0 && !isPinned;
          const pts = s.values[selectedRoundIndex]?.cumulative ?? 0;
          return (
            <button
              key={s.id}
              type="button"
              className={`legend-pill ${isPinned ? 'selected' : ''} ${isDimmed ? 'dimmed' : ''}`}
              onClick={() => onTogglePin(s.id)}
              onMouseEnter={() => setHoveredSeriesId(s.id)}
              onMouseLeave={() => setHoveredSeriesId(null)}
              aria-pressed={isPinned}
              title={`Click to compare ${s.label}`}
            >
              <span
                className="legend-swatch"
                style={{
                  background: s.strokeDasharray ? 'transparent' : s.color,
                  borderTop: s.strokeDasharray ? `2.5px dashed ${s.color}` : undefined,
                  height: s.strokeDasharray ? 0 : 3,
                }}
              />
              <span>{s.shortLabel}</span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {formatPoints(pts)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
