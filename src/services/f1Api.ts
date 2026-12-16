import { JolpicaRace, SeasonDataset } from '../types/f1';
import { buildSeasonDataset, mergePaginatedRaces } from '../utils/cumulative';

interface JolpicaResponse {
  MRData: {
    limit: string;
    offset: string;
    total: string;
    RaceTable: {
      season?: string;
      Races: JolpicaRace[];
    };
  };
}

export interface LoadProgress {
  label: string;
  percent: number;
}

const DIRECT_BASE = 'https://api.jolpi.ca/ergast/f1';
const PROXY_BASE = '/api/jolpica';
const CACHE_PREFIX = 'f1_cum_v1_';
const PAGE_LIMIT = 100;
const PREPACKED_SEASONS = new Set([2024, 2025, 2026]);

const memoryCache = new Map<number, SeasonDataset>();

async function loadPrepackedSeason(
  season: number,
  signal?: AbortSignal
): Promise<SeasonDataset | null> {
  if (!PREPACKED_SEASONS.has(season)) return null;
  try {
    const baseUrl = import.meta.env.BASE_URL || '/';
    const res = await fetch(`${baseUrl}data/season-${season}.json`, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const parsed = (await res.json()) as SeasonDataset;
    if (!parsed || parsed.season !== season || !Array.isArray(parsed.races)) return null;
    return { ...parsed, source: 'bundled' };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return null;
  }
}

function getCacheTtlMs(season: number): number {
  const currentYear = new Date().getFullYear();
  if (season >= currentYear) {
    return 15 * 60 * 1000; // 15 minutes for current season
  }
  return 30 * 24 * 60 * 60 * 1000; // 30 days for completed historical seasons
}

function readLocalCache(season: number): SeasonDataset | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${season}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SeasonDataset;
    if (!parsed || parsed.season !== season || !Array.isArray(parsed.races)) return null;
    if (Date.now() - parsed.fetchedAt > getCacheTtlMs(season)) {
      return null;
    }
    return { ...parsed, source: 'cache' };
  } catch {
    return null;
  }
}

function writeLocalCache(dataset: SeasonDataset): void {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${dataset.season}`, JSON.stringify(dataset));
  } catch {
    // Evict older season caches if storage is full, then retry once
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
      }
      keys.slice(0, Math.max(1, Math.ceil(keys.length / 2))).forEach((k) => {
        localStorage.removeItem(k);
      });
      localStorage.setItem(`${CACHE_PREFIX}${dataset.season}`, JSON.stringify(dataset));
    } catch {
      // Ignore storage quota errors
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let preferredBase: string | null = null;

async function fetchJsonWithRetry(path: string, signal?: AbortSignal): Promise<JolpicaResponse> {
  // Prefer direct Jolpica CORS endpoint first for fast loads; fall back to dev proxy if needed.
  const defaultBases = import.meta.env.DEV ? [DIRECT_BASE, PROXY_BASE] : [DIRECT_BASE];
  const bases = preferredBase
    ? [preferredBase, ...defaultBases.filter((b) => b !== preferredBase)]
    : defaultBases;
  let lastError: Error | null = null;

  for (const base of bases) {
    const url = `${base}${path}`;
    const maxAttempts = base === DIRECT_BASE ? 3 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      try {
        const res = await fetch(url, {
          signal,
          headers: { Accept: 'application/json' },
        });

        if (res.status === 429 || res.status >= 500) {
          if (attempt + 1 < maxAttempts) {
            const retryAfter = parseInt(res.headers.get('Retry-After') ?? '', 10);
            const delay = Number.isFinite(retryAfter) ? retryAfter * 1000 : 750 * (attempt + 1);
            await sleep(delay);
            continue;
          }
          throw new Error(`HTTP ${res.status} fetching ${path}`);
        }

        if (!res.ok) {
          throw new Error(`HTTP ${res.status} fetching ${path}`);
        }

        const json = (await res.json()) as JolpicaResponse;
        preferredBase = base;
        return json;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt + 1 < maxAttempts) {
          await sleep(450 * (attempt + 1));
        }
      }
    }
  }

  throw lastError ?? new Error(`Failed to fetch ${path}`);
}

async function fetchAllPages(
  endpointPath: string,
  label: string,
  progressStart: number,
  progressEnd: number,
  onProgress?: (p: LoadProgress) => void,
  signal?: AbortSignal
): Promise<JolpicaRace[]> {
  onProgress?.({ label: `${label} (page 1)...`, percent: progressStart });
  const firstPage = await fetchJsonWithRetry(`${endpointPath}?limit=${PAGE_LIMIT}&offset=0`, signal);
  const total = parseInt(firstPage.MRData.total, 10) || 0;
  const pages: JolpicaRace[][] = [firstPage.MRData.RaceTable.Races ?? []];

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
  for (let pageIndex = 1; pageIndex < totalPages; pageIndex++) {
    const offset = pageIndex * PAGE_LIMIT;
    const pct = Math.round(
      progressStart + ((progressEnd - progressStart) * pageIndex) / totalPages
    );
    onProgress?.({
      label: `${label} (page ${pageIndex + 1}/${totalPages})...`,
      percent: pct,
    });
    await sleep(140); // Polite pacing for public Jolpica API
    const pageData = await fetchJsonWithRetry(
      `${endpointPath}?limit=${PAGE_LIMIT}&offset=${offset}`,
      signal
    );
    pages.push(pageData.MRData.RaceTable.Races ?? []);
  }

  onProgress?.({ label: `${label} loaded`, percent: progressEnd });
  return mergePaginatedRaces(pages);
}

export async function loadSeasonDataset(
  season: number,
  options?: {
    forceRefresh?: boolean;
    onProgress?: (progress: LoadProgress) => void;
    signal?: AbortSignal;
  }
): Promise<SeasonDataset> {
  const { forceRefresh = false, onProgress, signal } = options ?? {};

  if (!forceRefresh) {
    const mem = memoryCache.get(season);
    if (mem) {
      return mem;
    }
    const cached = readLocalCache(season);
    if (cached) {
      memoryCache.set(season, cached);
      return cached;
    }
    const prepacked = await loadPrepackedSeason(season, signal);
    if (prepacked) {
      memoryCache.set(season, prepacked);
      return prepacked;
    }
  }

  onProgress?.({ label: `Fetching ${season} race calendar...`, percent: 8 });
  const scheduleRes = await fetchJsonWithRetry(`/${season}.json?limit=100`, signal);
  const schedule = scheduleRes.MRData.RaceTable.Races ?? [];

  await sleep(120);
  const raceResults = await fetchAllPages(
    `/${season}/results.json`,
    `Fetching ${season} Grand Prix results`,
    15,
    season >= 2021 ? 75 : 92,
    onProgress,
    signal
  );

  let sprintResults: JolpicaRace[] = [];
  if (season >= 2021 && raceResults.length > 0) {
    await sleep(120);
    sprintResults = await fetchAllPages(
      `/${season}/sprint.json`,
      `Fetching ${season} Sprint results`,
      76,
      94,
      onProgress,
      signal
    );
  }

  onProgress?.({ label: 'Computing cumulative standings...', percent: 98 });
  const dataset = buildSeasonDataset({
    season,
    schedule,
    raceResults,
    sprintResults,
    source: 'live',
    fetchedAt: Date.now(),
  });

  if (dataset.completedRounds > 0) {
    memoryCache.set(season, dataset);
    writeLocalCache(dataset);
  }

  onProgress?.({ label: 'Ready', percent: 100 });
  return dataset;
}

export function clearSeasonCache(season: number): void {
  memoryCache.delete(season);
  try {
    localStorage.removeItem(`${CACHE_PREFIX}${season}`);
  } catch {
    // ignore
  }
}
