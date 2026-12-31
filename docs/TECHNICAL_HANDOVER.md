# F1 Cumulative Standings — Technical Handover Document

This document provides everything a developer or maintainer needs to understand, run, test, update, and deploy the **F1 Cumulative Standings** web application.

---

## 1. Overview & Tech Stack

**F1 Cumulative Standings** is a client-side Single-Page Application (SPA) that tracks Formula 1 Drivers' and Constructors' cumulative championship points after every race weekend (including both Grand Prix and Sprint points) from **1950 to 2026**.

| Layer | Technology | Notes |
| --- | --- | --- |
| UI Framework | **React 19** + **TypeScript 5.8** | Strict mode enabled (`tsconfig.json`) |
| Build Tool / Dev Server | **Vite 6** (`@vitejs/plugin-react`) | Fast HMR in dev; static bundle output in `dist/` |
| Styling | **Plain CSS with CSS Custom Properties** (`src/index.css`) | Dark telemetry theme; responsive grid; zero CSS framework overhead |
| Charts | **Custom Interactive SVG** (`src/components/CumulativeChart.tsx`) | `ResizeObserver`-driven; no third-party charting library |
| Icons | **lucide-react** | Tree-shaken SVG icon set |
| Data Source | **Jolpica F1 API** (`https://api.jolpi.ca/ergast/f1`) | Ergast-compatible open F1 API (updates whenever a Sprint or Grand Prix finishes, typically once on Saturday/Sunday shortly after the race ends) + static JSON snapshots for 2024–2026 |
| Testing & Scripts | **Node built-in test runner + `tsx`** | Unit tests in `src/utils/cumulative.test.ts` |

**Runtime Requirements:** Node.js 20+ (verified on Node v26.14.0 / npm 11.21.3).

---

## 2. Architecture & Data Flow

```text
User selects Season (e.g., 2026)
        │
        ▼
src/services/f1Api.ts :: loadSeasonDataset(season)
  1. In-memory Map cache (instant, session-only)
  2. localStorage cache (TTL: 15 min current year, 30 days historical)
  3. Pre-packed static JSON: public/data/season-{year}.json (2024–2026)
  4. Live Jolpica F1 API (paginated schedule + GP results + Sprint results)
        │
        ▼
src/utils/cumulative.ts :: buildSeasonDataset(...)
  - Merges rounds split across paginated API responses
  - Combines Grand Prix + Sprint points per weekend
  - Attributes constructor points to the exact team driven in each round
  - Computes cumulative totals, round-by-round ranks, rank deltas,
    gap to leader, and official FIA countback tie-breaking
        │
        ▼
src/App.tsx (holds selected season, active round index, view mode, pinned IDs)
  ├── Header.tsx           (view tabs, season selector, status pill, Refresh)
  ├── RoundScrubber.tsx    (timeline slider, round pills, Play/Pause replay)
  ├── SummaryCards.tsx     (4 KPI cards for active round)
  ├── CumulativeChart.tsx  (SVG progression / gap / per-weekend chart)
  ├── StandingsTable.tsx   (searchable standings table after active round)
  ├── WeekendBreakdown.tsx (GP / Sprint / Team haul breakdown for active round)
  └── CumulativeMatrix.tsx (full season Driver/Constructor × Round grid)
```

### Key Architectural Details
- **Zero Backend Required:** All data fetching, caching, and cumulative calculations run in the browser. The production output in `dist/` is 100% static files.
- **Pagination Safety (`mergePaginatedRaces`):** The Jolpica/Ergast API caps responses at 100 result rows (`limit=100`). A single race round is frequently split across two consecutive pages. `mergePaginatedRaces()` merges `Results` and `SprintResults` by `round` number before any points are summed.
- **Accurate Mid-Season Driver Swaps:** Every driver keeps all cumulative points across team switches, while each constructor is credited strictly with points earned by drivers racing under that constructor's ID during that specific round.
- **Official FIA Countback Tie-Breaking:** Ties on cumulative points are resolved by comparing highest finish histograms (`1st` place finishes, then `2nd`, ..., down to `25th`).
- **Fractional Points Support:** Historical half-point races (e.g., 2021 Belgian GP) are parsed with `parseFloat` and rounded cleanly to 2 decimal places (`round2`) to avoid IEEE-754 floating-point drift.

---

## 3. Project Directory Structure

```text
f1-cumulative-standings/
├── .github/
│   └── workflows/
│       └── deploy-pages.yml          # GitHub Actions auto-deploy to GitHub Pages
├── .gitignore                        # Excludes node_modules/, dist/, *.tsbuildinfo, .DS_Store
├── index.html                        # Entry HTML + Inter / JetBrains Mono fonts
├── package.json                      # Dependencies & npm scripts
├── tsconfig.json                     # Browser TypeScript config (excludes *.test.ts)
├── vite.config.ts                    # Vite config + /api/jolpica dev proxy fallback
├── wrangler.jsonc                    # Cloudflare Workers Static Assets deployment config
├── docs/
│   ├── TECHNICAL_HANDOVER.md         # This document
│   └── USER_MANUAL.md                # Non-technical end-user manual
├── public/
│   └── data/
│       ├── season-2024.json          # Pre-packed official 2024 SeasonDataset (~298 KB raw)
│       ├── season-2025.json          # Pre-packed official 2025 SeasonDataset (~275 KB raw)
│       └── season-2026.json          # Pre-packed official 2026 SeasonDataset (~304 KB raw)
├── scripts/
│   └── snapshot-seasons.ts           # CLI script to regenerate public/data/season-*.json
└── src/
    ├── main.tsx                      # React root mount
    ├── App.tsx                       # Top-level state, data loading, replay timer, keyboard nav
    ├── index.css                     # Design tokens, layout, responsive styles
    ├── vite-env.d.ts                 # Vite client env typings
    ├── types/
    │   └── f1.ts                     # TypeScript interfaces for API & processed dataset
    ├── data/
    │   └── teamColors.ts             # Constructor livery colors, GP 3-letter codes, formatters
    ├── services/
    │   └── f1Api.ts                  # Multi-tier caching, pre-packed loader, live Jolpica client
    ├── utils/
    │   ├── cumulative.ts             # Pure cumulative calculation & FIA ranking engine
    │   └── cumulative.test.ts        # Unit tests for pagination merging & cumulative math
    └── components/
        ├── Header.tsx                # Top navigation, season switcher, status pill, Refresh
        ├── RoundScrubber.tsx         # Interactive timeline, slider, round chips, replay controls
        ├── SummaryCards.tsx          # Leader, P2 challenger, top haul, weekend winner KPIs
        ├── CumulativeChart.tsx       # Responsive SVG line chart, crosshair tooltip, legend
        ├── StandingsTable.tsx        # Sortable/searchable standings table with team bars
        ├── WeekendBreakdown.tsx      # GP / Sprint / Teams tabs for the selected round
        └── CumulativeMatrix.tsx      # Full season race-by-race cumulative & weekend grid
```

---

## 4. Development, Build & Test Commands

Run all commands from the project root (`/Users/shawn/MyAI/Google Antigravity/f1-cumulative-standings`):

```bash
# 1. Install dependencies (first-time setup or after package.json changes)
npm install

# 2. Start local development server (http://localhost:5173/)
npm run dev

# 3. Run unit tests for cumulative math & pagination merging
npm test

# 4. Type-check and build production static bundle into dist/
npm run build

# 5. Preview the production dist/ bundle locally (http://localhost:4173/)
npm run preview

# 6. Regenerate pre-packed official snapshots in public/data/ (requires internet)
npm run snapshot
```

---

## 5. Maintenance Playbooks

### 5.1 Future F1 Seasons (2027 and Beyond)
Future seasons are detected **automatically** using `Math.max(2026, new Date().getFullYear())` in `src/App.tsx` and dynamic quick-season buttons in `src/components/Header.tsx`. During the off-season (before Round 1 finishes), the app silently falls back to the previous completed season on initial load, and automatically switches to the new live season as soon as Round 1 results are published by Jolpica.

Optional annual polish:
1. **`src/data/teamColors.ts`**:
   - Add any brand-new or rebranded constructor IDs to `CONSTRUCTOR_COLORS` (and name matchers inside `getConstructorColor`).
   - Add any brand-new Grand Prix names to `GP_CODE_MAP` for clean 3-letter circuit badges.
2. **Once the season finishes (optional instant pre-packing):**
   - Add the year to `SEASONS` in `scripts/snapshot-seasons.ts`.
   - Add the year to `PREPACKED_SEASONS` in `src/services/f1Api.ts`.
   - Run `npm run snapshot` and rebuild (`npm run build`).

### 5.2 Refreshing Pre-Packed Season Snapshots
If FIA post-race penalties or corrections update a pre-packed season:
```bash
npm run snapshot
npm run build
```
Verify the console summary printed by `scripts/snapshot-seasons.ts` (round count, WDC leader & points, WCC leader & points) before deploying.

### 5.3 Handling Schema Changes & Client Cache Busting
Client browsers store fetched live seasons in `localStorage` under keys prefixed by `CACHE_PREFIX` (`'f1_cum_v1_'`) in `src/services/f1Api.ts`.
- If you add or rename fields on `SeasonDataset` in `src/types/f1.ts`, **increment `CACHE_PREFIX`** (e.g., `'f1_cum_v2_'`) and re-run `npm run snapshot` so existing users never read stale incompatible objects from `localStorage`.

### 5.4 Dealing with Jolpica F1 API Changes or Rate Limits
- **Base URLs:** Defined in `src/services/f1Api.ts` (`DIRECT_BASE = 'https://api.jolpi.ca/ergast/f1'`, `PROXY_BASE = '/api/jolpica'`).
- **Rate Limits (HTTP 429):** `fetchJsonWithRetry()` automatically retries up to 3 times respecting `Retry-After` headers, and `fetchAllPages()` spaces paginated requests by `140 ms`. If Jolpica tightens rate limits, increase the sleep interval in `fetchAllPages()` or introduce a lightweight edge proxy/cache (see Section 6).
- **CORS / User-Agent:** Jolpica permits direct browser CORS requests. In local dev, if direct requests ever fail, `f1Api.ts` falls back to Vite's `/api/jolpica` proxy (configured in `vite.config.ts`) which attaches an explicit `User-Agent` header.

### 5.5 Adjusting Chart Styling & Layout
- **Teammate line differentiation:** Controlled by `teammateIndex` in `src/utils/cumulative.ts` and mapped to `strokeDasharray` in `driversToChartSeries()` inside `src/components/CumulativeChart.tsx` (`0` = solid, `1` = dashed `6 3.5`, `2+` = dotted `2.5 3`).
- **Right-edge label spacing:** Adjust `padRight` and `minSpacing` in `src/components/CumulativeChart.tsx` if long team names ever clip on narrow containers.

---

## 6. Deployment & Publishing Guide

Running `npm run build` outputs a self-contained static site into `dist/` (including `dist/data/season-*.json`).

| Host | Deployment Steps | Notes |
| --- | --- | --- |
| **Vercel** | Connect Git repo or run `npx vercel --prod` | Auto-detects Vite (`Build: npm run build`, `Output: dist`) |
| **Netlify** | Drag-and-drop `dist/` folder in Netlify UI, or link Git repo | Zero config needed |
| **Cloudflare Pages** | Link Git repo (`Build: npm run build`, `Output: dist`) | Unlimited bandwidth on free tier |
| **GitHub Pages** | Enable **Settings → Pages → Source: GitHub Actions** (repo must be Public on GitHub Free) | `.github/workflows/deploy-pages.yml` automatically sets `VITE_BASE_PATH=/<repo>/`; `vite.config.ts` defaults to `/` so Cloudflare & Vercel remain unaffected |

**Scaling Tip for Live Race Weekends:** If hundreds of concurrent users access an *ongoing* (non-prepacked) season simultaneously, consider placing a small serverless/edge caching proxy (e.g., Vercel Edge Function or Cloudflare Worker with 15-minute `Cache-Control: s-maxage=900`) in front of `https://api.jolpi.ca/ergast/f1` and pointing `DIRECT_BASE` to it.

---

## 7. Known Behaviors & Edge Cases

- **Dev-mode `net::ERR_ABORTED` on initial load:** React 19 `<StrictMode>` intentionally mounts, aborts, and remounts `useEffect` in development mode. This cancels the first duplicate fetch cleanly via `AbortController` and does **not** happen in production builds (`dist/`).
- **Pre-1958 Historical Seasons:** Formula 1 introduced the official World Constructors' Championship in 1958. For 1950–1957, the app still computes cumulative constructor totals directly from race results for continuity.
- **No Results Yet for a Future Season:** If a newly selected season has `0` completed races, `App.tsx` displays a friendly empty/error state with quick buttons to jump to `2025` or `2024`.

---

## Appendix A: Revision History & Post-v1.0 Supplement

This supplement tracks all notable code, infrastructure, and documentation updates made since the initial v1.0 release, together with current live production URLs.

### Live Production Endpoints (Auto-Deployed from `main`)
- **GitHub Repository:** `randomstreet/f1-cumulative-standings` (branch: `main`)
- **GitHub Pages:** `https://randomstreet.github.io/f1-cumulative-standings/`
- **Cloudflare Workers:** `https://f1-cumulative-standings.pangshawn.workers.dev`
- **Vercel (Default):** `https://f1-cumulative-standings.vercel.app`
- **Custom Domains (via Cloudflare DNS):** `https://f1tracker.lifebox.cc` (primary user-facing URL) & `https://vercelf1.lifebox.cc`

### Chronological Change Log

| Date | Version / Commit | Summary of Changes |
| --- | --- | --- |
| **2026-12-13** | **v1.0** *(Initial Build)* | Built the core F1 Cumulative Standings web app (React 19, TypeScript 5.8, Vite 6), custom SVG cumulative/gap/per-weekend charts, round scrubber with season replay, standings table, weekend breakdown, race-by-race score grid, FIA countback engine, and unit tests. Switched `f1Api.ts` to query direct Jolpica CORS first and added right-edge & X-axis badge clearance on charts. |
| **2026-12-14** | **v1.1** *(Pre-Packed Snapshots & Docs)* | Added `scripts/snapshot-seasons.ts` and bundled official `2024`, `2025`, and `2026` snapshots under `public/data/season-*.json` for sub-second first-visit loads (`Instant Snapshot` status badge). Widened compact chart right margins so long team names never clip. Authored Technical Handover and User Manual (`.md` + `.pdf`) and relocated project to `/Users/shawn/MyAI/Google Antigravity/f1-cumulative-standings`. |
| **2026-12-15** | `373bbfb` | Added `.gitignore` and removed accidentally tracked `node_modules/`, `dist/`, `tsconfig.tsbuildinfo`, and `.DS_Store` files from Git index (reducing tracked files from 6,193 to 31 clean files). |
| **2026-12-15** | `066ed3c` | Added `wrangler.jsonc` (`assets.directory = "./dist"`, SPA `not_found_handling`) for Cloudflare Workers Static Assets deployment. Connected GitHub repo to both **Cloudflare Workers** and **Vercel** for automatic continuous deployment on push. |
| **2026-12-15** | `71404d7` | Fixed mobile iPhone Safari/Chrome horizontal page shift on load: replaced `scrollIntoView()` in `RoundScrubber.tsx` with pill-track-only `scrollTo()`, initialized `CumulativeChart.tsx` SVG width synchronously before first paint, and added `overflow-x: clip` + mobile flex wrapping in `src/index.css` (verified at `390×844`). |
| **2026-12-16** | `97a49d6` | Implemented automatic future-season support (`2027+`): dynamically computes `LATEST_SEASON` and quick-year pills from current calendar year, adds silent off-season fallback to previous completed season before Round 1, and skips Sprint queries when 0 races are completed. Registered `lifebox.cc` on Cloudflare Registrar and mapped `vercelf1.lifebox.cc` to Vercel via DNS-only `CNAME`. |
| **2026-12-17** | `4422596`, `ade05d0` | Added `.gitignore` and `wrangler.jsonc` to project tree, appended this Revision History supplement (Appendix A) to `TECHNICAL_HANDOVER.md`/`.pdf`, and polished `USER_MANUAL.md`/`.pdf` for automatic `2027+` seasons with `https://f1tracker.lifebox.cc` as the sole URL. |
| **2026-12-17** | `a9b5418` | Updated Card 4 (**Weekend Winner**) in `src/components/SummaryCards.tsx` so **Constructors** view displays the winning car's Constructor (with team accent stripe and circuit / Sprint winning constructor underneath, no driver names), while keeping **Drivers** and **Both** views unchanged. |
| **2026-12-17** | `218a01f`, `1e60ce8`, `04b1428` | Updated Appendix A with `a9b5418`, refined 15-minute browser cache explanation in `USER_MANUAL.md`/`.pdf`, and added Jolpica race-weekend update cadence note to Page 1 of `TECHNICAL_HANDOVER.md`/`.pdf`. |
| **2026-12-31** | *GitHub Pages* | Added dynamic `VITE_BASE_PATH` support in `vite.config.ts` and `.github/workflows/deploy-pages.yml` so GitHub Pages (`https://randomstreet.github.io/f1-cumulative-standings/`) deploys automatically on push alongside Cloudflare and Vercel without breaking root paths. |
