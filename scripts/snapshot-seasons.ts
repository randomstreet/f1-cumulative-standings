import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSeasonDataset, mergePaginatedRaces } from '../src/utils/cumulative';
import type { JolpicaRace } from '../src/types/f1';

interface JolpicaResponse {
  MRData: {
    limit: string;
    offset: string;
    total: string;
    RaceTable: {
      Races: JolpicaRace[];
    };
  };
}

const BASE = 'https://api.jolpi.ca/ergast/f1';
const SEASONS = [2024, 2025, 2026];
const PAGE_LIMIT = 100;
const OUT_DIR = join(process.cwd(), 'public', 'data');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(path: string): Promise<JolpicaResponse> {
  const url = `${BASE}${path}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'F1CumulativeTracker-Snapshot/1.0',
      },
    });
    if (res.status === 429 || res.status >= 500) {
      const waitMs = 1000 * (attempt + 1);
      console.log(`  Rate-limited (${res.status}) on ${path}, retrying in ${waitMs}ms...`);
      await sleep(waitMs);
      continue;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} on ${url}`);
    }
    return (await res.json()) as JolpicaResponse;
  }
  throw new Error(`Failed after retries: ${url}`);
}

async function fetchAllPages(endpoint: string): Promise<JolpicaRace[]> {
  const first = await fetchJson(`${endpoint}?limit=${PAGE_LIMIT}&offset=0`);
  const total = parseInt(first.MRData.total, 10) || 0;
  const pages: JolpicaRace[][] = [first.MRData.RaceTable.Races ?? []];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  for (let p = 1; p < totalPages; p++) {
    await sleep(300);
    const page = await fetchJson(`${endpoint}?limit=${PAGE_LIMIT}&offset=${p * PAGE_LIMIT}`);
    pages.push(page.MRData.RaceTable.Races ?? []);
  }
  return mergePaginatedRaces(pages);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  for (const season of SEASONS) {
    console.log(`Fetching ${season} season...`);
    const schedRes = await fetchJson(`/${season}.json?limit=100`);
    const schedule = schedRes.MRData.RaceTable.Races ?? [];
    await sleep(300);

    const raceResults = await fetchAllPages(`/${season}/results.json`);
    await sleep(300);

    const sprintResults = await fetchAllPages(`/${season}/sprint.json`);
    await sleep(300);

    const dataset = buildSeasonDataset({
      season,
      schedule,
      raceResults,
      sprintResults,
      source: 'bundled',
      fetchedAt: Date.now(),
    });

    const outPath = join(OUT_DIR, `season-${season}.json`);
    const json = JSON.stringify(dataset);
    writeFileSync(outPath, json, 'utf8');

    const kb = (Buffer.byteLength(json, 'utf8') / 1024).toFixed(1);
    const topDriver = dataset.drivers[0];
    const topTeam = dataset.constructors[0];
    console.log(
      `  Saved ${outPath} (${kb} KB) — ${dataset.completedRounds} rounds | WDC: ${topDriver?.fullName} (${topDriver?.finalPoints}) | WCC: ${topTeam?.name} (${topTeam?.finalPoints})`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
