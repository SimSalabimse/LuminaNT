# LuminaNT Gold Desk UI

| Field | Value |
|-------|-------|
| **Title** | LuminaNT Gold Desk UI — visual + IA rebuild to the six gold-premium references |
| **Author** | LuminaNT / design |
| **Date** | 2026-08-13 |
| **Status** | Draft |
| **Repo** | `LuminaNT` only (`D:\Work\Code\GitHub\LuminaNT`) |
| **Does not change** | `nt-betting-export` |
| **Supersedes (visual / chrome / Home composition)** | `docs/superpowers/specs/2026-08-13-luminant-command-home-design.md` (operator-rejected as terrible); `docs/superpowers/specs/2026-08-13-luminant-trading-floor-ui-design.md` (quiet floor / no orbs) |
| **Does not replace** | Skills-desk *workflow* law in `docs/superpowers/specs/2026-08-13-luminant-skills-desk-design.md` (place-ack, no `append_pending`, no auto-place on NT, snapshot-only numbers, `host_kind`, empty-slip taxonomy) |

---

## Overview

LuminaNT is a Tauri + React + Tailwind companion for a Norsk Tipping desk. The operator now wants the **look** of the six gold-premium mockups (BetDesk / Vantage phones + Prime Odds / Elite Bet Desk / Premium Desk / Elite Edge desktops) as closely as the real desk will allow. Command Home (two-pane ink heartbeat, “no orbs, no grain, no gold wash”) and the trading-floor spec are visually rejected. This spec locks a **Gold Desk** visual system and restyles the existing five destinations — Home, Book, Odds, Review, Settings — so they read as one gold command surface.

The numbers stay honest. Currency is NOK. The bankroll **orb** reads `deriveRiskStatus(...).equity` only (`bankroll.equity_nok ?? risk.equity_nok`) — it does **not** re-sum settled `p_l_nok` (`computeMetrics.equity` is a different formula and can diverge). Featured 1/X/2 only appears when those lines exist on this-run collection, and the tiles are **inert**. Mock **PLACE BET** is a **Place-ack** button on ledger-Pending `PLACE_THESE` rows; **Confirm Stake is not rendered**. The UI never submits a ticket to Norsk Tipping, never invents a USD bankroll, never adds Deposit / VIP / Leaderboard.

Home composition is **Alternative D**: Prime Odds chrome (orb, featured, console, particles) **plus** Command Home’s wide-era `HomeEquityChart` (~180px) under the orb. Yesterday tickets stay on Home (bottom band only). Review keeps `equityChartOption` **above the fold**.

---

## Background & Motivation

### Current state (verified 2026-08-13)

| Layer | Reality |
|-------|---------|
| Stack | Tauri 2 + React 19 + Tailwind 3 + Zustand + Framer Motion + ECharts (`package.json`) |
| Shell | `src/App.tsx` → 72px `AppRail` + 36px `TopBar` + `ViewRouter` |
| Destinations | Home `Dashboard.tsx`, Book `BetsExplorer.tsx`, Odds `Odds.tsx`, Review `Review.tsx` (Performance / Families / Calibration / Learnings / Evidence / Sim), Settings `Settings.tsx` |
| Keyboard | `src/lib/keyboard.ts`: `1` Home `2` Book `3` Odds `4` Review `0` Settings, `Ctrl+K`, `/` search |
| Tokens | `src/lib/palette.ts`: gold `#C9A227`, profit `#3DDC97`, loss `#FF6B7A`, pending `#F59E0B`, void `#070C16` |
| CSS | `src/index.css` already *disables* atmosphere (`atmosphere-noise` / vignette `display: none`; `body::before/after` none). Cards are glass + white hairlines, not gold chrome. `--radius: 1rem` (Gold Desk must **not** globally change this). Hero numbers capped at 15px via `.metric-value` — fights the mock display scale. |
| PLACE_THESE parse | `parsePlaceTheseMd` lives in `src/lib/capital.ts` (not `placeThese.ts`). |
| Home today | Command Home two-pane: left equity area (`HomeEquityChart` + `equityCurve(..., "settlement")`) + yesterday (`yesterdaySettledRows`); right open book (`isOpenRisk`) + place-ack band (`parsePlaceTheseMd` → `runNt(["place-ack", ...], { skipConfirm: true })`). Functionally correct. Visually a dark spreadsheet. |
| Book today | Virtualized tanstack table + Case File dock ≥1440px. Search `/`, result/sport/phase/grade/band/market chips, forensic trail. No KPI rail, no ticket cards, no export. |
| Odds today | This-run collection, match/line modes, virtualized, `groupOddsByMatch` already prefers Vinner / 1X2 / match winner as primary (`PRIMARY_MARKET_RE` in `src/lib/odds.ts`). Display-only; “Collect from NT” exists. |
| Review today | Performance KPIs + equity/daily/rolling/calendar/breakdowns via `analytics.ts` / `charts.ts`. Export JSON+MD already on Performance. No radar on this view (radar helper exists as `phaseRadarDims` in `src/lib/phaseRadar.ts`). |
| Settings today | Single 42rem column: repo, Python, watch, agent, simple mode, OS notify, AI provider/key/model, about-phases. Save footer. No theme cards. |

### Pain

1. Operator asked to “design the app with the reference images, try to get as close as possible,” and called Command Home terrible.
2. Gold already exists as a token but is used only for rail-active fill, Ack, Refresh. Surfaces are `#07090e` / `#0c1018` / `#1c2230` hairlines — Bloomberg night, not the mock’s electric-gold cards on void.
3. Display numbers are capped at 15px chrome. The mocks live or die on a 36–48px gold/profit numeral.
4. Home does not present the *composition* the operator circled: bankroll hero, featured next event, place-ack console, live collection, risk gauge.
5. Book is a blotter, not Premium Desk ticket cards + KPI rail.
6. Settings looks like a form, not Elite Bet Desk’s gold card grid.

### What this is not

A second product. Destinations stay five. Workflow law stays. `nt-betting-export` is not touched.

---

## Goals & Non-Goals

### Goals

1. Match the six references’ **visual language** on desktop: void black, 1px gold hairline cards, 12–16px radii, inner gold glow, gold-dust / constellation flourishes, gold charts, crown/mark brand, large display numbers, gold/green/red status pills.
2. Map every mock screen onto Home / Book / Odds / Review / Settings (or a justified drop). Phone mocks inform density and IA, not a mobile rewrite.
3. Keep the real desk: open book = every `Pending` + `Confirmed`/`ConfirmedPlaced` (`isOpenRisk`); heartbeat = **full-era** `equityCurve(..., "settlement")` on Home via `HomeEquityChart` (~180px) + `yesterdaySettledRows` in the bottom band; place-ack / abandon unchanged.
4. Snapshot-only numbers from `bet_log.csv` / `data/bets.csv`, `bankroll.json`, `risk.json`, `phase.json`, this-run collection, `PLACE_THESE.md`, coverage ledger, reasoning chains, learning lessons.
5. Desktop-first left rail. Keyboard unchanged. Demo 4px gold `DEMO` hairline stays.
6. Incremental, independently reviewable PRs (visual system → shell → Home helpers then Home layout → Book → Review → Settings → Odds/polish).

### Non-Goals

- Auto-place on Norsk Tipping. The Home gold CTA is **Place-ack of an already-logged Pending row**, never a ticket builder (no 1/X/2 pick, no Confirm Stake, no stake edit, no `append_pending`).
- `append_pending` from the UI. Skills / desk-run author picks. Odds has no bet button.
- Deposit, VIP credits, fictional USD bankroll, EliteUser / Alexander profile economy, XP bars, Leaderboard, Payments, Responsible Gaming shop.
- Prime Odds top-nav destinations as first-class places (Portfolio, Research, AI Insights, History as extra rail items).
- Biometric AES-256 / Sovereign Protocol / session auto-lock theater.
- Weather impact, sharp-money tape, invented EV% trends, CLV, VaR(95%) unless already on `simulator` / `match_sim` and labeled advisory.
- Light theme as a product surface.
- Rewriting `nt-betting-export`, new betting math, or a phone app.
- Restoring `DeskStrip` as a fat metric header. Restoring `AmbientOrbs` as huge indigo blobs. Instrument Serif heroes.
- Invented series to fill charts.

---

## Key Decisions

| # | Decision | Choice | Rationale |
|---|----------|--------|-----------|
| D1 | IA | **Restyle-in-place** of the five destinations (Alternative A). No Prime Odds top-nav IA. | Operator said get as close as possible *and* previous locks forbid casino destinations. Visual fidelity of the desktop mocks lives inside Home/Book/Odds/Review/Settings. |
| D2 | Visual law | Gold-premium **supersedes** Command Home “no orbs, no grain, no gold wash.” | Operator rejected Command Home as terrible and handed these six images as the target. |
| D3 | Workflow law | Skills-desk law **unchanged**. | Numbers and mutators are already correct. This is chrome + composition. |
| D4 | Home composition | **Alternative D**: Prime Odds chrome (orb, featured, console, particles) **plus** Command Home’s wide-era `HomeEquityChart` (~180px) under the orb. Left live book + collection feed. Right featured + place-ack console. Bottom = system / yesterday tickets / risk. **No 14-point spark.** Yesterday lives **only** in the bottom band. | Honors “as close as possible” and the first-open usefulness lock (era path + yesterday tickets on Home). Review still keeps `equityChartOption` above the fold. |
| D5 | Featured event | See picker table in Home. Unacked = `isPendingResult`. Join: `betId` → ledger → `event_id` if present, else normalized match string. Else soonest collection kickoff; else soonest open ticket by `date`; else `null`. | Never invent a match. Collection-only is display, not a bet ticket. |
| D6 | 1 / X / 2 | Render only legs that exist (`extract1x2(lines: OddsLine[])`). Missing leg = omit tile. Tiles are **inert**: no `onClick`, no hover-as-button, **no selected/gold-fill that implies picking a leg**. | Decorative board readout. Tapping X must not change the PLACE_THESE selection. |
| D7 | PLACE BET | One gold **Place-ack** button. Same `onPlaceAck(card)` as the console. **Do not render Confirm Stake, a lock control, or a second submit.** Enabled only when `canAck === isPendingResult(book.result)`. Disabled (not hidden) on collection-only / open-ticket featured. Confirm copy unchanged. `skipConfirm: true` after `window.confirm`. Update `HelpOverlay.tsx` copy in the same PR as the CTA. | Mock CTA would otherwise ship as a fake sportsbook ticket. |
| D8 | Stake chips | Display-only from `status.unit` (1×, 2×, 5×, 10× NOK). Highlight nearest chip to the PLACE_THESE stake. `pointer-events: none` + `aria-disabled`. | Mock $250–$5K is fictional USD. |
| D9 | Confidence slider | **Omit.** Do **not** render featured `ev` (join-only field). If `p_model` exists, show read-only `p_model` via `formatPct` (value is 0–1). | Slider / featured EV implies a ticket the UI can size. |
| D10 | Book | Premium Desk 3-pane: left KPI rail, center ticket cards + existing filters/search, right Case File + real risk gauge. **Pending KPI = `isPendingResult` only**, not `isOpenRisk`. Optional second chip: Confirmed = `isConfirmedPlacedResult`. | `isOpenRisk` includes ConfirmedPlaced and would inflate “Pending.” |
| D11 | Review | Elite Edge restyle of the **Performance** tab. Other Review tabs stay; gold chrome only. `equityChartOption` stays **above the fold** (do not move into “More”). Radar uses `phaseRadarDims` when `phase?.phase_state` is present. | Radar is five real phase axes, not mock CLV. Era chart remains the primary Review equity panel. |
| D12 | Settings | Elite Bet Desk card grid of **real** settings. Gold Imperial default. Gold intensity persisted. | No biometric/AES theater. No Adjust Bankroll. |
| D13 | Odds | Restyle this-run collection as Live Odds Feed + Upcoming. No recommend CTA. No PLACE BET. | Already the right data. |
| D14 | Rail + TopBar chrome | Keep left rail at **80px**. Crown + LuminaNT mark. Settings quiet at bottom. **Command Home’s “no numbers in the utility row” is waived.** TopBar may show `nextActionToday` title, Oslo clock, `status.betLabel` as-is (`BET YES` / `BET NO` / `REDUCED` / `FROZEN`), and compact `status.equity`. Same `deriveRiskStatus` fields as the orb. | Phone tab bar is not a dest. 80px is still a rail. Prime Odds status row needs those numbers. |
| D15 | Brand | Wordmark **LuminaNT**. Crown/trophy as ornament only. Never BetDesk / Vantage / Prime Odds / Elite Edge / Premium Desk. | Operator’s product. |
| D16 | Currency + locale | NOK, `formatNokPlain` / `nb-NO`. Oslo clock in the top bar uses `timeZone: "Europe/Oslo"`. Timezone picker omitted. Odds format decimal only. | Settlement law is Europe/Oslo. NT is decimal. Do not reuse `formatKickoffDisplay` for “Oslo countdown” (it is local + `+02:00` fallback). |
| D17 | Palette | **Extend** `src/lib/palette.ts`. One new highlight name: **`goldHot` = `#F5D76A`**. Also void-deep, card, hairline. Profit `#3DDC97`. Loss `#FF6B7A`. Do not also invent `goldBrightGlow`. | Gold is chrome and brand, never profit. One name. |
| D18 | Particles | One 2D canvas (`GoldParticleLayer`) only. Orb is SVG rings + numbers — **no second particle disc**. 80–140 dots, links &lt; 72px, no WebGL. `requestAnimationFrame` + ResizeObserver. **Freeze** (do not unmount) when `document.hidden`, `prefers-reduced-motion`, or intensity &lt; 20. Combined Home budget: particles + `HomeEquityChart` ≤ **8 ms p95**. | WebView2 cannot afford a 3D globe or two canvases. |
| D19 | Bankroll orb | SVG concentric rings + Outfit equity. Center = **`status.equity` only**. Subline = `status.todayPl` if `!= null` (signed, profit/loss). Sim EV only if `hasUsableSim(normalizePortfolioSim(snapshot.simulator))` and `model.portfolio_ev_on_stake` is finite — display `formatPct(fraction)` + “advisory”. Never raw `snapshot.simulator`. | Orb is the mock’s hero. `computeMetrics.equity` is a different formula — do not mix. |
| D20 | Themes | Gold Imperial default. **Obsidian visual cap** `min(stored, 40)` (stored 0–100 kept). Night Spectrum = gold + indigo `#8B95FF`. Light = **omit**. One intensity rule: `App.tsx` always sets `--gold-intensity` from **stored** `goldIntensity` (then Obsidian cap). Default stored **75** from PR 1. Particles / glow / Settings preview all read the same `appliedGoldIntensity()`. Freeze particles only when `applied < 20`, `document.hidden`, or `prefers-reduced-motion`. **No** “hard-apply 0 until PR 3b.” | Cap, not floor. Slider and canvas cannot disagree. |
| D21 | Demo | 4px gold hairline on rail + `DEMO` stays (`settings.demoMode`). | Previous lock. |
| D22 | Keyboard | Unchanged. | Muscle memory. |
| D23 | Export | Book: new CSV/JSON of **current display rows** via existing `downloadText` / `downloadJson` in `src/lib/utils.ts` (`BetsExplorer.tsx` does not call them today). Review: keep Performance export. | Mock “EXPORT LOG” is new on Book. |
| D24 | AI insight strip | `simpleModeSummary(resolveReasoningChain(...))` from `src/lib/resolveReasoningChain.ts`. Fallback: first `notes` sentence. If neither, **omit**. Do not read `reasoning_chains.summary` as a store field. | Mock “market momentum 68%” is invented. |
| D25 | AI Edge 87/100 | **Omit.** Footer **Process** = the Process axis from `phaseRadarDims` (`score` already 0–100). Render only when `snapshot.phase?.phase_state` is a non-empty object. **Do not** fall back to `processHealthKpis.processSolidPct` (different metric, 0–1 notes/grade proxy). Engine `process_health_score` is 0–1; the helper already does `* 100`. | One SSOT, one scale. |
| D26 | Era equity | Home: full-era `HomeEquityChart` (~180px) under the orb, `equityCurve(allBets, baseline, "settlement")` **all points**, click day → `betIdsForDim` Book. Review: keep `equityChartOption` **above the fold** at ~320px. **No 14-point spark. Do not collapse Review equity into “More.”** | Command Home first-open lock + mock orb. |
| D27 | Win streak on Home | **On** for PR 3b: one 12px line under the orb, `{count}{type}` from `computeMetrics(allBets).currentStreak` (e.g. `7W` / `3L`; type `—` → omit the line). No personal-best. | Phone Home idea that is real data. |
| D28 | Home mutator tests | PR 3b adds a vitest/RTL test: Home tree has no `append_pending`, no `recommend`, and no `runNt` other than `place-ack` / `abandon`. | There is no `Dashboard` test file today (`placeSlip.test.ts` / `emptySlip.test.ts` / `ntSafety.test.ts` are the related suite). |

---

## Reference image catalog

All six files were read as images. **None contain handwritten notes, arrows, or overlaid operator doodles.** They are finished mock renders. The “ideas to implement” are the compositions themselves.

### 1. BetDesk / Future of Play — 4 phones

`D:\Inbox\Downloads\e9abca22-a52d-45ca-8057-17d455d3ba8f.jpg`

| Screen | Chrome observed | Maps to |
|--------|-----------------|---------|
| **Home** | Crown wordmark, welcome + 3D crown + VIP/XP, featured match with **1 / X / 2** tiles, Quick Bets 2×2, Balance + **+ DEPOSIT**, Win streak, bottom tab Home / Explore / Live / Leaderboard / Profile | Home featured + KPIs. **Win streak locked on** (D27). Deposit / VIP / XP / Leaderboard / Profile tab = omit. Bottom tab = not used (desktop rail). |
| **Statistics** | ROI% hero + gold area, KPI row (WR / profit / yield / avg odds), performance trend, sport donut, insight banner + medal | Review / Performance. Sport donut = existing `pieOption(breakdownBy(settled, "sport"))` already on Performance — keep above the fold as a small donut next to the sport table. |
| **Settle Settings** | Left section list, EliteUser VIP 7, timezone, language, decimal odds, theme Gold/Dark/Light, bet-slip toggles, SAVE CHANGES | Settings. Profile economy / timezone / language / Light = omit or display-only. |
| **Bet Log** | ALL / WON / LOST / LIVE / SETTLED, ticket cards (odds, W/L, P/L, stake), SHOWING n OF N, EXPORT LOG | Book |

Visual: void `#05070B`, 1px gold frames ~16px radius, gold display titles, floating sparkles around the crown.

### 2. Vantage Bet Desk — 4 phones

`D:\Inbox\Downloads\be80812a-101b-43d6-bab8-66182b2315a1.jpg`

| Screen | Chrome observed | Maps to |
|--------|-----------------|---------|
| **Home** | **Left icon rail** (this is the desktop pattern), welcome + balance +, featured event + **trophy** + HH:MM:SS countdown + **PLACE BET**, Quick Bet chips with real-looking odds, Live Betting card + court diagram | Home featured + place-ack + collection chips. Live scoreboard / court SVG = omit (we have no live score feed). |
| **Statistics** | 4 KPIs, profit-over-time, WR donut, top markets, bet-type Single/Parlay/System | Review. Bet-type parlay/system = omit (NT desk is singles; no structure field we will invent). |
| **Settings** | General + bet slip + sound + about v2.4.1 | Settings. Sound toggles = omit unless we add a real click on place-ack later (non-goal). |
| **Bet Log** | Search, type/outcome/date, ticket cards, PUSH pill, period summary bar | Book. Period summary bar = **omit** (Book already has date filters + today KPIs; a second “this period” bar would invent a window). |

Visual: V-mark rail, gold trophy, countdown digits, chip row. **This rail is the IA we keep.**

### 3. Prime Odds — widescreen command dashboard

`D:\Inbox\Downloads\grok-f8552afb-e0b7-4f7a-873d-a552ffd0e2bf.jpg`

The primary **desktop Home** reference.

- Top nav: Dashboard / Portfolio / Live Odds / Research / AI Insights / History — **do not add as destinations**; map mentally to Home / Book / Odds / Review / Review / Book.
- Center **gold particle globe** on concentric rings: BANKROLL $128,750 · LIVE EV · EDGE STATUS ELITE ★★★★★.
- Left: Live Odds Feed (sport, match, 1 / X / 2, live clock) + Market Watch (odds, EV%, trend arrows).
- Right: Upcoming matches (two prices) + Quick Bet Console (stake chips, confidence 82%, PLACE BET + lock CONFIRM STAKE).
- Bottom: System Status 98.7% Optimal, AI Insights carousel (EV spike, sharp money, line move, hedge rec, **weather**), Risk Exposure 32% / VaR 95%.
- Gold dust / constellation / circuit-board floor.

Honesty: globe, feed, upcoming (Home left feed = next 5 collection matches; full Upcoming rail stays on Odds), console, system, risk stay — with real sources. Elite stars, weather, sharp money, invented EV%, **circuit-board floor** = omit (particles only).

### 4. Elite Bet Desk — Settings / Preferences & Controls

`D:\Inbox\Downloads\grok-e7c2cac6-6b8d-466b-9cb3-c25d35694d24.jpg`

- Left section rail: General, Bankroll & Risk, Notifications, Appearance, Security, AI & Automation, Filters & Rules, Integrations, System & Backup.
- Cards: Bankroll Management (LIVE), Notification prefs, Theme (Obsidian / **Gold Imperial** / Night Spectrum + gold intensity 87% + live preview of the globe), Security & Biometrics, AI Risk Limits (score 23), Advanced Filters sliders.
- Footer: System Status Optimal · Latency 12.4 ms · Uptime 99.99% · AI Engine Online · APPLY ALL SETTINGS · SAVE PRESET.
- Sovereign Protocol AES-256 card.

Map: card grid + theme + intensity + real notify/AI/repo. Security theater, latency 12.4 ms, uptime 99.99%, Adjust Bankroll, filter sliders = omit.

### 5. Premium Desk — Bet History / Bet Log

`D:\Inbox\Downloads\grok-59f1b13c-6a8d-47a6-80c1-8ebed100bc08.jpg`

- Left KPI: Pending 14, Settled 24h 27, Total stake, Net P/L, status overview (Pending/Won/Lost/Void), EXPORT LOG.
- Center: ALL / PENDING / WON / LOST count chips, date + market selects, ticket rows with sport glyph, status pill, odds, stake, outcome, P/L, **AI Insight** strip, View Analysis.
- Right: AI Analytics particle wave 87/100, recommended plays, Risk & Exposure bar vs limit.

Map: 3-pane Book. AI 87 and “recommended plays 6” = omit. View Analysis → existing Case File.

### 6. Elite Edge — Performance Overview

`D:\Inbox\Downloads\grok-becca602-4e8f-481e-89e3-7da8333d7cfd.jpg`

- Five KPI tiles with mini sparklines (Total Profit, Current Streak, Best Sport, ROI 30d, Avg EV/Bet).
- Dual chart: ROI line + WR bars; EV over time.
- Performance radar vs market (CLV, WR, EV realization, bankroll growth, risk-adjusted).
- Sport breakdown table (ROI / WR / EV/Bet).
- Footer: AI Edge 87/100, Insight of the Day, Confidence dots.
- Gold particle waves behind the radar.

Map: Review → Performance. Radar axes = `phaseRadarDims` labels (Equity / DD health / Process / Diversify / Calib) when `phase_state` present. Avg P/L default. Avg EV only via a new notes parse, n≥8. AI 87 → Process axis. Sport donut kept (existing pie).

---

## Proposed Design

### Shell

```
┌──80px──┐  ┌──────────── TopBar 40px ──────────────────────────────────────┐
│ DEMO   │  │ LuminaNT          next-action · Oslo clock · Can bet · icons │
│  ♔     │  ├──────────────────────────────────────────────────────────────┤
│ Home 1 │  │                                                              │
│ Book 2 │  │                     destination (full bleed)                 │
│ Odds 3 │  │                                                              │
│ Rev  4 │  │                                                              │
│        │  │                                                              │
│ Set  0 │  └──────────────────────────────────────────────────────────────┘
└────────┘
         GoldParticleLayer (fixed, pointer-events: none, z-0)
```

```mermaid
flowchart LR
  subgraph shell [Gold Desk shell]
    Rail[AppRail 80px]
    Top[TopBar 40px]
    Dust[GoldParticleLayer]
    Main[ViewRouter]
  end
  Rail --> Main
  Top --> Main
  Dust -.-> Main
  Main --> Home[Dashboard]
  Main --> Book[BetsExplorer]
  Main --> Odds[Odds]
  Main --> Review[Review]
  Main --> Settings[Settings]
```

**Rail (`src/components/layout/AppRail.tsx`)**

- Width `w-[80px]`. Background `#05070B`. Right border `1px solid rgba(201,162,39,0.22)`.
- Top: `BrandMark` compact — crown SVG (new, 28px) over gold disc, not the current “L” orb alone. Wordmark hidden in the 80px rail; tooltip “LuminaNT”.
- Destinations unchanged: Home / Book / Odds / Rev. Settings quiet at bottom.
- Active: gold fill `#C9A227` + ink label `#1A1408` (keep `layoutId="rail-active"`).
- Demo: existing 4px `#C9A227` left hairline + `DEMO` 11px tracking.
- No phone tab bar. No Vantage “LOG OUT”.

**TopBar (`src/components/layout/TopBar.tsx`)**

- Height 40px (up from 36). Background `#05070B`. Bottom border gold hairline 20% opacity.
- **Chrome lock flip (D14):** Command Home §3 “Do not repeat Equity / Open / Room / YES·NO” is **waived**. Numbers here must be the same `deriveRiskStatus` object as the orb.
- Left: `BrandMark` (wordmark **LuminaNT**, subtitle omitted). Visible from `sm`.
- Center (truncate): `nextActionToday(buildNextActionInput(snapshot, placeCards, status, allBets)).title` at 12px. `urgent === true` → pending color. Builder is **new** in PR 2 (`src/lib/nextAction.ts`); not a store selector. Field map is mandatory — see helper contract below. Do not invent coverage or pending counts.
- Right cluster, 11–12px mono:
  1. Europe/Oslo clock via `Intl.DateTimeFormat("nb-NO", { timeZone: "Europe/Oslo", hour: "2-digit", minute: "2-digit", second: "2-digit" })` (tick 1s; `prefers-reduced-motion` → static `HH:mm`, no seconds).
  2. Can-bet pill shows **`status.betLabel` as-is**: `BET YES` (gold) / `BET NO` (coral) / `REDUCED` (pending) / `FROZEN` (loss). Do not collapse to YES/NO. Not clickable to override.
  3. Equity compact `formatNokPlain(status.equity)` + thin `NOK` — same `status.equity` as the orb.
  4. Existing icon buttons: folder, CLI, `Ctrl+K`, help, gold Refresh.
- Keep forensic banner + `formatSnapshotReasons`.
- Do **not** restore `DeskStrip`.

**Particle layer (new `src/components/gold/GoldParticleLayer.tsx`)**

- Mount once in `App.tsx` behind the shell (`z-0`), not per card. Particles follow **stored** intensity via `appliedGoldIntensity()` (same helper as CSS and Settings preview). They freeze when `applied < 20` / hidden / reduced-motion — not because Home has not shipped. Default stored 75 means light dust is allowed on Command Home after PR 2.
- One canvas only. Orb does **not** get its own particle disc.
- Canvas 2D, `devicePixelRatio` capped at 2. Drive with `requestAnimationFrame`. Resize via `ResizeObserver` on `#root` (or the canvas parent).
- 80 dots default, 140 if `innerWidth ≥ 1600` and applied intensity ≥ 70.
- Each dot: 1.0–1.8px, color `#E0B83A` / `goldHot #F5D76A`, alpha `0.12–0.40 * (appliedGoldIntensity() / 100)`.
- Drift 4–12 px/s. Link two dots with 0.5px stroke if distance &lt; 72px, max 120 links. Spatial-hash or early-exit so the link pass is not a naive 140² every frame if p95 exceeds budget.
- **Freeze** (pause rAF, leave last frame; **do not unmount**) when `document.hidden`, `prefers-reduced-motion`, or applied intensity &lt; 20.
- If rolling 30-frame average `performance.now` delta for the particle step &gt; 6 ms, drop to 40 dots and disable links.
- Combined Home budget (particles + `HomeEquityChart` canvas): **≤ 8 ms p95**. Operator verify: 1440p live folder, `localStorage.luminantDebugGold = "1"`, scroll the open book with no visible stutter.
- Not `AmbientOrbs`. Do not remount that component (`src/components/layout/AmbientOrbs.tsx` may stay on disk unused).

**Motion**

- Route change: keep `App.tsx` 280ms `[0.22, 1, 0.36, 1]` fade/slide.
- Cards: 180ms border-color + glow. No looping bloom on every card.
- Orb rings: 12s linear rotate if intensity ≥ 40 and motion allowed; otherwise static SVG.
- Chart first paint: existing 400ms draw on ECharts.
- Tooltips: keep `TOOLTIP_DELAY_MS = 400`, portal, `z-[80]`, `side=bottom`.

---

### Visual system (pixel-level)

Extend, do not fork.

#### Color tokens

Add to `src/lib/palette.ts` and mirror in `src/index.css :root`:

| Token | Hex / value | Role |
|-------|-------------|------|
| `void` | `#070C16` (keep) | Page. Also allow `#05070B` as `--void-deep` for rail/top. |
| `voidDeep` | `#05070B` | Rail, top bar |
| `card` | `#0B0E14` | Card fill |
| `cardElevated` | `#10141C` | Nested wells |
| `hairline` | `rgba(201,162,39,0.34)` | 1px card border |
| `hairlineMuted` | `rgba(201,162,39,0.16)` | Dividers |
| `gold` | `#C9A227` | Brand, buttons, active, equity **line** |
| `goldBright` | `#E0B83A` | Hover, chip active |
| `goldGlow` | `#D4B04A` | Keep |
| `goldHot` | `#F5D76A` | Particle highlight, orb rim |
| `profit` | `#3DDC97` | Win, +P/L. Never gold. |
| `loss` | `#FF6B7A` | Loss, −P/L |
| `pending` | `#F59E0B` | Pending / Confirmed / open stake |
| `indigo` | `#8B95FF` | Refunded / Night Spectrum secondary |
| `muted` | `#A8B6CA` | Axis / labels |
| `ink` | `#1A1408` | Text on gold fill |

`--gold-intensity` is 0–1 CSS. Settings persist `goldIntensity` 0–100. Apply `style.setProperty("--gold-intensity", String(applied / 100))`.

`--gold-intensity: 0.75` (0–1). Glow alpha multiplies this.

```css
.gold-card {
  background:
    linear-gradient(180deg, rgba(201,162,39, calc(0.07 * var(--gold-intensity))) 0%, transparent 28%),
    linear-gradient(180deg, #10141C 0%, #0B0E14 100%);
  border: 1px solid rgba(201,162,39, calc(0.34 * (0.55 + var(--gold-intensity) * 0.45)));
  border-radius: 14px;
  box-shadow:
    0 0 0 1px rgba(201,162,39, calc(0.08 * var(--gold-intensity))) inset,
    0 0 28px -10px rgba(201,162,39, calc(0.28 * var(--gold-intensity))),
    0 18px 40px -24px rgba(0,0,0,0.75);
}
.gold-card-hero {
  border-radius: 16px;
  box-shadow:
    0 0 0 1px rgba(245,215,106, calc(0.14 * var(--gold-intensity))) inset,
    0 0 48px -12px rgba(201,162,39, calc(0.40 * var(--gold-intensity)));
}
```

Radius: `.gold-card` **14px**, `.gold-card-hero` **16px**, chips **8px**, pills **999px**. Global `--radius` stays `1rem` so existing glass cards do not jump in PR 1.

#### Type

Keep Google fonts already in `index.html`: Outfit + IBM Plex Mono. Do **not** add Instrument Serif.

| Role | Face | Size / weight | Where |
|------|------|----------------|-------|
| Display numeral | Outfit 600, tabular | 36–44px Home equity; 28px yesterday P/L; 22px KPI | Home orb, Book KPI, Review tiles |
| Table / ticket numeral | IBM Plex Mono 500 | 12–13px | Book, Odds, open book |
| Section label | Outfit 600 | 10–11px, uppercase, tracking 0.16–0.20em, gold 80% | Every card title |
| Body | Outfit 400/500 | 13px | UI |
| Wordmark | Outfit 600 | 15px “Lumina” + gold “NT” | TopBar |

Lift the 15px `.metric-value` cap **only** on Gold Desk hero classes (`.gold-display`, `.gold-display-lg`). Tables stay 12–13px.

#### Status pills

New `src/components/gold/StatusPill.tsx` wrapping `resultBadgeClass` / `resultDisplayLabel`:

| Result | Fill | Label |
|--------|------|-------|
| Pending | gold/pending `#F59E0B` | Pending |
| ConfirmedPlaced | pending + ring | Confirmed |
| Win | profit | Won |
| Loss | loss | Lost |
| Refunded / Void / Push | indigo | existing labels |
| Abandoned | muted, line-through | Abandoned |

#### Charts

- Gold line `#C9A227`, area `rgba(201,162,39,0.22)` → transparent. Profit/loss **fills** may tint vs baseline; the **line stays gold**.
- Donut / bar accents from `seriesCool` / `colorForSport` / `colorForResult`.
- Grid `rgba(168,182,202,0.14)` unchanged.
- Tooltip chrome: void + gold 35% border (already in `HomeEquityChart`).
- Restyle `src/lib/charts.ts` defaults (line width 2, gold) so Review/Odds inherit without a second chart library. ECharts stays. No Recharts add.

#### Crown / trophy

- Brand: 2D crown SVG (three tines, gold stroke, no 3D render).
- Featured card may show the crown/trophy **as ornament** behind the match name (opacity 0.15–0.25). Not a photo of a cup.

---

### Home — gold command surface (Alternative D)

`src/views/Dashboard.tsx` is rewritten in composition, not in mutators. PR 3a lands helpers+tests with **no** layout change; PR 3b is the composition.

```mermaid
flowchart TB
  subgraph home [Home 1440+]
    direction LR
    L[Left 300px]
    C[Center flex]
    R[Right 340px]
  end
  L --> LiveBook[Open book every isOpenRisk]
  L --> Feed[Collection soonest 5 matches]
  C --> Orb[Bankroll orb SVG]
  C --> Era[HomeEquityChart ~180px full era]
  C --> Streak[Win streak 12px]
  R --> Feat[Featured event inert 1/X/2]
  R --> Console[Place-ack console]
  home --> Bottom[System · yesterday tickets · risk gauge]
```

**Breakpoints**

| Width | Layout |
|-------|--------|
| ≥1440 | 3 columns 300 / flex / 340. Center = orb (~200px) + era chart (~180px) + streak. Bottom band ~132px (yesterday tickets scroll inside). |
| 1280–1439 | 2 columns: center+right stacked in the main pane, left 280px. Era chart stays ~160px. |
| &lt;1280 | Single column scroll: orb → era chart → featured/console → open book → yesterday → system. Particles freeze or drop to 40. |

Height at 1440×900 WebView2 is tight (40 + 200 + 180 + 132 + chrome ≈ 552 + lists). Left/right panes scroll internally; center does not drop the era chart. At 1280, era chart shrinks before the orb.

No page title “Home”.

#### Center — bankroll orb + era chart

New `src/components/gold/BankrollOrb.tsx` (static SVG in PR 1; wired in PR 3b).

- Size: `min(220px, 28vh)` square at ≥1440 (smaller than the original 360px so the era chart fits). Settings live preview may use 160px.
- Visual: **SVG only** — 3 concentric dashed rings (`#C9A227` 20–40% stroke), slow rotate if intensity ≥ 40 and motion allowed. **No particle disc on the orb.** Page-level `GoldParticleLayer` is the dust.
- Center stack:
  1. Label `EQUITY` 11px gold tracking.
  2. `formatNokPlain(status.equity)` 36–40px Outfit 600 gold. Append `NOK` 12px muted.
  3. Subline: if `status.todayPl != null`, signed P/L in profit/loss color + `today (Oslo)`.
  4. Optional Sim EV: `const sim = normalizePortfolioSim(snapshot.simulator)` from `src/lib/portfolioSim.ts`. If `hasUsableSim(sim)` and `Number.isFinite(sim.model?.portfolio_ev_on_stake)`, show `Sim EV {formatPct(sim.model.portfolio_ev_on_stake)}` 11px indigo, tooltip “advisory · simulator_last.json”. Fraction 0.056 → `+5.6%`. Else omit. **Never** “LIVE EV +13,842.” Never raw `snapshot.simulator`.
- No EDGE STATUS ELITE stars. Optional 11px `status.phaseId` — real, not VIP.
- **Win streak (D27):** under the orb, 12px Outfit. `const s = computeMetrics(allBets).currentStreak`. If `s.type === "—" || s.count === 0`, omit. Else `{s.count}{s.type}` (`7W` / `3L`).
- **Era chart (D26):** immediately under orb+streak, full center width, **~180px** (`~160px` at 1280). Reuse `HomeEquityChart` with **all** `equityCurve(allBets, baseline, "settlement")` points — last 14 *settlement days that have settles* is **not** the series (that would be a spark; we are not shipping a spark). Click day → existing `openDay` / `betIdsForDim(..., { dateMode: "settlement" })`. Empty → existing “No settled P/L yet”.
- **Yesterday is not in the center.** Headline + tickets = bottom band only.

#### Left — live book + collection

**Live book** (open risk) stays mandatory.

- Header `OPEN` + count.
- Rows 30px: Match · Market (`selection` or family) · Odds · Stake · Kickoff (`date`) · Status. Same columns as Command Home. Click → Book + `bet_id`.
- Every `isOpenRisk` row. Scroll inside. Stake micro-bar vs `maxOpenStake` stays.
- Empty: one line “No open tickets.”

**Collection feed** (Prime Odds “Live Odds Feed”) under the book, max 5 rows.

- Source: `useDataStore.odds` this-run collection, sorted by kickoff ascending, skip events whose kickoff is &gt; 5 min in the past if parseable.
- Row: 8px color tick using `colorForSport(sport)` (returns a **hex**, not a lucide glyph — there is no `iconForSport`). Sport label text + match truncate. **Inert** 1 / X / 2 if `extract1x2` returns them, else primary line odds only. Kickoff: if `kickoff_iso` is parseable, format with `timeZone: "Europe/Oslo"`; do **not** call `formatKickoffDisplay` and label it Oslo (`formatKickoffDisplay` uses local midnight + `+02:00` fallback).
- Click row → Odds + `setSelectedOddsLineId`.
- Stale: extract `collectionStaleReason(snapshot): string | null` from the IIFE in `Odds.tsx` (new shared helper, `src/lib/odds.ts`). If non-null, show that badge and hide the feed. Do not invent matches.

Market Watch table (EV% / trend arrows) = **omit**.

#### Right — featured + place-ack console

New `src/lib/featuredEvent.ts` (PR 3a, **new file**, not existing). Types:

```ts
export type FeaturedSource = "place_these" | "collection" | "open_ticket";

export type FeaturedEvent = {
  source: FeaturedSource;
  match: string;
  home?: string;
  away?: string;
  sport?: string;
  league?: string;
  kickoff?: string;
  kickoffIso?: string;
  betId?: string | null;
  selection?: string;
  odds?: number | null;
  stake?: number | null;
  /** Join-only. Never render on the featured card (D9). */
  ev?: number | null;
  pModel?: number | null;
  result?: string | null;
  eventId?: string | null;
  oneXTwo: { one?: OddsLine; draw?: OddsLine; two?: OddsLine };
};

export function canAckFeatured(ev: FeaturedEvent, bets: Bet[]): boolean {
  if (!ev.betId) return false;
  const book = bets.find((b) => String(b.bet_id) === String(ev.betId));
  return !!book && isPendingResult(book.result);
}

export function canAbandonFeatured(ev: FeaturedEvent, bets: Bet[]): boolean {
  if (!ev.betId) return false;
  const book = bets.find((b) => String(b.bet_id) === String(ev.betId));
  return !!book && isOpenRisk(book.result);
}
```

**Picker fixtures** (implement as table-driven tests in `featuredEvent.test.ts`):

| Case | PLACE_THESE | Collection | Open book | Result |
|------|-------------|------------|-----------|--------|
| pending + collection hit | First card with `isPendingResult` after ledger join, match joins collection | Hit | — | `source: "place_these"`, 1X2 from collection lines |
| pending + no collection | Same card | Miss | — | `source: "place_these"`, `oneXTwo` empty |
| collection only | No unacked Pending card | Soonest future kickoff | — | `source: "collection"`, Place-ack **disabled** |
| open ticket only | Empty / all acked | Empty | Soonest `date` among `isOpenRisk` | `source: "open_ticket"`, Place-ack disabled unless that ticket is still Pending (then `canAck` true) |
| empty | Empty | Empty | Empty | `null` — hide the card |

**Join law**

1. Unacked = `isPendingResult` on the **ledger** row (`src/lib/placeSlip.ts`), not `isOpenRisk`.
2. Walk `placeCards` in file order. For each card: resolve ledger via `betId` or (if no id) lowercase `match+selection` — same as today’s `Dashboard.tsx` join.
3. Skip if no ledger or `!isPendingResult(ledger.result)`.
4. Attach collection: if ledger has `event_id` (extra column) and a collection event matches that id, use it; else normalize match (`trim`, lower, collapse spaces, `–`/`-` → `vs`) and compare to `OddsLine.match` / `` `${home} vs ${away}` ``.
5. First card that is unacked is featured, whether or not collection hit.
6. If none, soonest collection event with parseable kickoff ≥ now − 5 min (Oslo `now`).
7. If none, soonest `openBook` by `date` then `match`.
8. Else `null`.

**`extract1x2(lines: OddsLine[])`** — one signature, in `src/lib/odds.ts`. Export `PRIMARY_MARKET_RE` (today it is a **private** const). Filter to markets matching that regex. Map outcomes:

- `1` / home name / `Hjemme` / `Hjemmeseier` → `one`
- `X` / `Uavgjort` / `Draw` → `draw`
- `2` / away name / `Borte` / `Borteseier` → `two`

Return `{ one?: OddsLine; draw?: OddsLine; two?: OddsLine }`. Tests in **both** `odds.dedupe.test.ts` (Viking / Uavgjort fixture lives here) and `odds.group.test.ts`.

**Featured card**

- League + countdown only if `kickoffIso` parses. Countdown clock = `Intl` with `timeZone: "Europe/Oslo"`. Stop at `00:00:00`. No fake live clock. Do not use `formatKickoffDisplay` for this.
- Match names large.
- 1 / X / 2 tiles: present legs only. **Inert** (`<div>`, no `onClick`, no `button`, no selected fill). Show the ticket’s `selection` as a caption under the tiles, not as a selected 1X2 cell.
- **Do not render `ev`.** `pModel` if finite: `p_model {formatPct(pModel)}` (0–1).
- Place-ack: **only** when `canAckFeatured`. Same handler as the console: `onPlaceAck(card)` — not a second code path. Confirm string stays:
  `I placed this on NT.\n\nPlace-ack {id}?\n{match} · {selection}`
  then `runNt(["place-ack", "--ids", id], { skipConfirm: true })`.
- Otherwise the button is **disabled** with caption “Skills author picks — no place-ack for this row.”
- **Do not render Confirm Stake or a lock icon.**
- Drop / Abandon next to Place-ack when `canAbandonFeatured` (existing `onAbandon` + reason prompt).

**Place-ack console** (maps Quick Bet Console)

- List all `parsePlaceTheseMd` rows (`src/lib/capital.ts`) — compact, same as today’s slip table.
- Stake chips: `unit = status.unit || 10` → `[unit, 2u, 5u, 10u]` NOK. Highlight nearest to the selected row’s stake. `pointer-events: none; aria-disabled`.
- Read-only `p_model` if present. No EV. No Confirm Stake.
- Empty slip: do **not** render the console. One-line note in the live-book header from `classifyEmptySlip`. Stale ids: 11px pending warning inside the console (`stalePlaceIds`).
- Mutators off in demo / non-Tauri: same errors as today.

**Help copy (same PR as the CTA):** `HelpOverlay.tsx` line ~52 today: “Execute slip on NT from PLACE_THESE.md → place-ack…”. Change to: “Operator places on the NT website. LuminaNT only place-acks ledger Pending rows (Pending → ConfirmedPlaced). It never submits a ticket.”

**Quick Bets tiles** = **omit**.

#### Bottom band

Three gold-cards, height ~132px (yesterday list scrolls):

1. **System** — not 98.7%.
   - Host: `snapshot.host_kind`
   - Snapshot `valid` · `loaded_at` local
   - Coverage: `coverage_complete` / `n_unfinished` if ledger present
   - Watch: `settings.autoWatch` ? “watch on” : “watch off”
   - Git: `snapshot.git.summary` truncate
2. **Yesterday** — the **only** yesterday surface. `yesterdaySettledRows`. Headline signed P/L 28px + `W–L`. Ticket list match / result / P/L, max 6 then scroll. Click = existing `openTicket` / `openDay`. Empty: `Yesterday · no settles` + `0,00`.
3. **Risk** — `GoldRiskGauge` (primitive in PR 1):
   - Numerator `status.openRisk`
   - Denominator = `status.regimeOpenCap` **only** if `Number.isFinite(cap) && cap > 0`. **Never** `daily_risk_cap_nok`. **Never** `openRisk + remaining`.
   - If no cap: show open-risk NOK only — **no % bar** (do not draw a mock-like 32%).
   - Second line: `Remaining {formatNokPlain(status.remaining)} NOK`. Gate chip from `status.gate` (`CLEAR` / `REDUCED` / `FROZEN` / …).
   - VaR: `const sim = normalizePortfolioSim(snapshot.simulator)`; if `hasUsableSim(sim)` and `sim.sim?.var_5pct` is finite, 11px `Sim VaR5 {formatNokPlain(var_5pct)} · advisory`. Not raw `snapshot.simulator.sim`.

Phone **Balance + Deposit**: balance = `status.equity`. Deposit = omit.

---

### Book — Premium Desk bet history

`src/views/BetsExplorer.tsx` keeps virtualization, filters, forensic, Case File. Presentation becomes 3-pane.

```
┌ left 240px KPI ┐  ┌ center tickets ┐  ┌ right 320px Case File + risk ┐
```

≥1440: three panes. 1100–1439: KPI collapses to a horizontal chip row; Case File stays dock. &lt;1100: Case File modal (already).

#### Left KPI rail

New `src/lib/bookKpis.ts` (pure, tested) from **full book** (not filtered — filtered counts belong on the chips):

| Widget | Source | Label |
|--------|--------|-------|
| Pending | `bets.filter((b) => isPendingResult(b.result)).length` (`src/lib/placeSlip.ts`) | Pending |
| Confirmed | `bets.filter((b) => isConfirmedPlacedResult(b.result)).length` | Confirmed (second number, not mixed into Pending) |
| Settled today | settled ∧ `betCalendarDay(b,"settlement") === todayOslo` | Settled today |
| Stake today | sum `stake_nok` of those settled-today | Stake today |
| Net P/L today | sum `p_l_nok` of those | P/L today |
| Status overview | counts by `normalizeResultKey` — Pending, ConfirmedPlaced, Win, Loss, Void+Push, Abandoned as **separate** buckets | Status |
| Export | `downloadText` CSV of **displayRows** + `downloadJson` same (`src/lib/utils.ts`; new call site) | Export log |

Do **not** label “24h” unless the filter is actually `updated_at ≥ now-24h`. Oslo calendar day is the desk clock — call it **today**.

Optional “+3 new” delta = omit (we do not have a previous snapshot to diff).

#### Center

- Title `BOOK` + `{displayRows.length} of {allBets.length}`.
- Search stays (`data-shortcut="bets-search"`). Style as gold hairline field (Premium Desk search).
- Filter chips **All / Pending / Won / Lost** as first-class gold pills with counts (write `filters.results`). Keep the existing advanced filter panel behind “Filters” (phase, sport, grade, band, market, date, odds).
- Sort: keep newest-first default; pending still pinned top (current `isPending` sort).
- **Ticket cards** replace 48px table rows. Virtualized (`estimateSize: 88` or 112 if insight strip present).
  - Sport color tick (`colorForSport` hex) + sport **text** label (no lucide sport icon)
  - League/family · match
  - `StatusPill`
  - Odds · Stake · Outcome/selection · P/L via `formatPlDisplay` (open risk shows `—`)
  - `date` + `bet_id` 11px mono
  - Insight strip only when D24 has text; “View analysis” = select row (Case File)
- Click card = `setSelectedBetId` (toggle). Selected card: brighter gold border.

#### Right

- **Case File** (`CaseFileContent`) — this is Premium Desk “AI Analytics” done honestly.
- Below, if height allows: same `GoldRiskGauge` as Home (one component).
- No 87/100. No “Recommended plays 6.”

Export CSV columns: `bet_id,date,match,selection,decimal_odds,stake_nok,result,p_l_nok,sport,market_type,phase,research_grade`. Filename `luminant_book_YYYY-MM-DD.csv`.

---

### Review / Performance — Elite Edge

`src/views/Review.tsx` chrome: gold tab bar (same tabs). Default tab Performance restyled in `PerformancePanel`.

Keep: filter scope, forensic banner, Families / Calibration / Learnings / Evidence / Sim, export, period compare, settlement/match day toggle, click-to-Book drills.

#### KPI tiles (5)

All from `useScopeMetrics()` + `breakdownBy` + `periodWindows(30)`:

| Tile | Value | Spark |
|------|-------|-------|
| Total P/L | `formatNokPlain(metrics.totalPl)` signed via existing prefix | last 14 **`dailyPl` points** (calendar days with settles) |
| Current streak | format `{count}{type}` from `metrics.currentStreak` (`{ type: "W"\|"L"\|"—"; count: number }` — **not** the string `"18W"`) | none |
| Best sport | sport with max P/L among settled, `n ≥ 3`; else “—” | omit spark |
| ROI 30d | `formatPct(computeMetrics(settledInWindow).roi)` where window = `periodWindows(30)` (Oslo calendar). `roi` is 0–1. | **same window’s `dailyPl`**, not `rollingRoi` (rollingRoi is **one point per settled ticket**, different grain) |
| Avg P/L / bet | `totalPl / settledCount` **labeled Avg P/L** | omit |

**Avg EV (optional second 11px line):** only if PR 5 adds `parseEvFromNotes(notes): number | null` to `src/lib/notesTokens.ts` (does **not** exist today — `notesTokens.ts` only comments that `EV=` exists; `processHealthKpis` only detects `/EV\s*=/i`). Parse like `CaseFileContent.parseNotesMeta` (`EV=` , abs&gt;1 → /100). Require ≥ 8 settled tickets with a finite EV from notes **or** `decisions[].ev`. Else omit — do not invent.

Deltas vs prior 30d via `periodWindows` — show `▲` only when both windows have `settledCount ≥ 5`. Else omit.

#### Charts

- **Cumulative equity (above the fold):** keep existing `equityChartOption` at ~320px in “Equity & daily flow”. **Do not** move it into `CollapsibleSection` “More”.
- **ROI & win rate over time:** new `roiWrDualOption` in `src/lib/charts.ts` (does not exist today). Signature of the existing helper is `afterRollingReady(points, window = ROLLING_WINDOW_DEFAULT, minN = ROLLING_MIN_N)` — **second arg is the window, not `ROLLING_MIN_N`**. Call exactly as `Performance.tsx` does today:

```ts
afterRollingReady(rollingWinRate(bets, 20, dateMode), 20, ROLLING_MIN_N)
afterRollingReady(rollingRoi(bets, 20, dateMode), 20, ROLLING_MIN_N)
```

Passing `ROLLING_MIN_N` (5) as the second argument treats n≥5 as a full window and drops the 20-bet warm-up. **Units:** both series stay **0–1** (`winRate`, `roi`). Dual y-axis, both formatted with `formatPct`. Gold **line** = ROI; gold **bars** = WR. Do not plot WR as 0–100 against ROI as 0–1. Arrays **differ** (WR drops voids/pushes; ROI does not) — join on `date` (last point per day) or plot by index independently; unit-test empty, n&lt;5, and mixed lengths. Window 20, `ROLLING_MIN_N` is 5.
- **P/L over time:** existing `dailyPl` as gold area. Title **P/L over time**, not “EV over time.”
- Calendar + histograms + extra breakdowns may stay in “More”. Equity does **not**.
- **Sport donut:** keep/use existing `pieOption(breakdownBy(settled, "sport"))` next to the sport table (phone Statistics idea).

#### Radar

Call-site: if `snapshot.phase?.phase_state` is missing or not a non-empty object, **hide** the radar (“No phase health scores on this snapshot”). `phaseRadarDims()` **always** returns 5 dims with 0.5 defaults — do not use “empty helper” as the hide test.

New `phaseRadarOption(dims: PhaseRadarDim[])` in `src/lib/charts.ts` (does not exist today). Axes use the helper’s **existing labels**:

| `id` | Helper `label` (render this) | Score scale |
|------|------------------------------|-------------|
| `equity` | Equity | 0–100 |
| `dd` | DD health | 0–100 |
| `process` | Process | 0–100 |
| `conc` | Diversify | 0–100 |
| `cal` | Calib | 0–100 (thin sample already mid-50) |

Do not relabel to “Equity path” / “Concentration”. ECharts radar, gold stroke + fill 20%. Never plot mock CLV / EV realization / “vs market avg.”

#### Sport breakdown table

`breakdownBy(settled, "sport")`: Sport · n · WR · ROI · P/L · Avg P/L. Gold mini bar = ROI scaled to max abs. Click row → existing `drill("sport", ...)`.

#### Footer band

- **Process** (D25): `phaseRadarDims(phase).find(d => d.id === "process")?.score` (already 0–100). Show `Math.round(score)` + `/100`. Only when `phase?.phase_state` exists. **No** `processSolidPct` fallback.
- **Insight of the day**: first string in `snapshot.learning.lessons` (humanize if object); else yesterday’s best sport line; else omit the band.
- Confidence dots = omit (fake). Review already has Calibration tab for real p_model work.

---

### Settings — Elite Bet Desk card grid

`src/views/Settings.tsx`: drop `max-w-2xl` single column. Use a left section rail (200px) + 2-column card grid. Footer sticky: dirty badge + **Save settings** (existing `save()`).

| Section (left) | Cards (real controls) |
|----------------|------------------------|
| General | Tracker repository (path, Browse, Connect, Load demo, snapshot meta). Python CLI (path, Test). |
| Bankroll & risk | **Display only**: equity, open risk, remaining, liquid, unit, phase, can_bet, size_mode from `deriveRiskStatus`. No “Adjust bankroll.” Copy: “Engine writes `bankroll.json` / `risk.json`. LuminaNT does not edit them.” |
| Notifications | Existing coverage-critical + stale-risk switches (`ensureNotificationPermission`). |
| Appearance | Theme Gold Imperial / Obsidian / Night Spectrum. Gold intensity slider 0–100, persist `settings.goldIntensity`. Live preview = small `BankrollOrb` (PR 1 primitive) using **`status.equity`** (not $2.8M) and the **same** `appliedGoldIntensity(local.goldIntensity, local.goldTheme)` as `App.tsx` / the canvas. |
| AI | Existing provider / API key / model allowlist / Test. Agent enabled switch + embedded `Agent` if on. |
| System | Auto-watch + interval. About phases (existing copy). Help buttons. |

**Omit (visual-only non-goals):** Security & Biometrics, Sovereign Protocol AES-256, session auto-lock, latency 12.4 ms, uptime 99.99%, Save Preset, Advanced Filters sliders (Smart / Liquidity / Volatility / News Sentiment), Integrations.

Theme persistence:

```ts
// AppSettings additions — src/types/index.ts
goldTheme?: "imperial" | "obsidian" | "spectrum"; // default "imperial"
goldIntensity?: number; // 0–100, default 75
```

Apply on `<html>` in `App.tsx` (PR 1, ~10-line effect) via a shared helper:

```ts
export function appliedGoldIntensity(
  stored: number | undefined,
  theme: AppSettings["goldTheme"]
): number {
  const n = Number.isFinite(stored) ? Number(stored) : 75;
  const clamped = Math.max(0, Math.min(100, n));
  return theme === "obsidian" ? Math.min(clamped, 40) : clamped;
}
```

`--gold-intensity = appliedGoldIntensity(...) / 100`. Stored value unchanged. Spectrum sets `--accent-secondary` to indigo. **Settings preview, CSS glow, and `GoldParticleLayer` all call this helper** — no second “applied = 0 until Home ships” path.

Dirty fingerprint (`settingsFingerprint` in `Settings.tsx`) must include `goldTheme` + `goldIntensity` in the same PR that exposes the controls (PR 6). PR 1 may persist defaults without a Settings UI.

`--radius` stays `1rem` globally. Gold cards use their own `border-radius: 14px` on `.gold-card` only.

---

### Odds — live feed restyle

`src/views/Odds.tsx` behavior stays: collection SSOT, filters, virtualizer, detail pane, Collect from NT, stale badges, “Lines are display-only — skills / desk-run author picks.”

Presentation:

- Header: `ODDS` + `n_events` / `n_lines` + collected_at + window + coverage link (already there).
- Match mode: each row becomes a **gold ticket** — sport, match, kickoff, 1/X/2 if extractable, else primary market + odds, line count.
- Upcoming block on the right (≥1440) or under header: next 6 kickoffs, two prices (home/away or 1/2). Same collection. Click → select.
- No PLACE BET on Odds.
- Lines mode remains a dense table for power users (gold header, not white hairline).

New `extract1x2` lives in `src/lib/odds.ts` next to `groupOddsByMatch` and is unit-tested with the existing Viking / Uavgjort fixture (`odds.dedupe.test.ts` / `odds.group.test.ts`).

---

## API / Interface Changes

No Tauri command changes. No `nt-betting-export` API. UI-only + local settings.

### Settings shape

```ts
export interface AppSettings {
  repoPath: string;
  pythonCmd: string;
  autoWatch: boolean;
  watchIntervalMs: number;
  aiProvider: AiProvider;
  aiApiKey: string;
  aiModel: string;
  demoMode: boolean;
  simpleMode?: boolean;
  notifyCoverageCritical?: boolean;
  notifyStaleRisk?: boolean;
  showTopWorkspaceTabs?: boolean;
  agentEnabled?: boolean;
  /** Gold Desk */
  goldTheme?: "imperial" | "obsidian" | "spectrum";
  goldIntensity?: number;
}
```

Defaults in `src/stores/app-store.ts`: `goldTheme: "imperial"`, `goldIntensity: 75`. CSS: `--gold-intensity = appliedGoldIntensity(stored, theme) / 100`.

### Helper contracts (existing vs new)

Display rules: 0–1 ratios → `formatPct`. NOK → `formatNokPlain` + thin `NOK`. Do not invent a second equity formula.

| Helper | Path | Status | Contract |
|--------|------|--------|----------|
| `deriveRiskStatus` | `src/lib/riskStatus.ts` | existing | `(risk, bankroll?, phase?) → RiskStatus`. **`equity`** = `bankroll.equity_nok ?? risk.equity_nok` only. **`betLabel`** = `"BET YES" \| "BET NO" \| "REDUCED" \| "FROZEN"`. Also `openRisk`, `remaining`, `todayPl`, `unit`, `regimeOpenCap`, `gate`. |
| `computeMetrics` | `src/lib/analytics.ts` | existing | `equity = baseline + Σ settled p_l` — **different** from `status.equity`. `currentStreak = { type, count }`. `roi` / `winRate` are 0–1. |
| `equityCurve` | `src/lib/analytics.ts` | existing | One point per **settlement day that has settles**, not per calendar day. Full array on Home. |
| `yesterdaySettledRows` | `src/lib/analytics.ts` | existing | Oslo yesterday. |
| `periodWindows` | `src/lib/analytics.ts` | existing | `{ aFrom, aTo, bFrom, bTo }` Oslo calendar. |
| `rollingWinRate` / `rollingRoi` | `src/lib/analytics.ts` | existing | **Per settled ticket**, not per day. WR filters to W/L only; ROI all settled. Arrays differ. |
| `afterRollingReady` | `src/lib/charts.ts` | existing | `(points, window = 20, minN = 5)`. Call `afterRollingReady(series, 20, ROLLING_MIN_N)`. Do not pass `ROLLING_MIN_N` as `window`. |
| `breakdownBy` | `src/lib/analytics.ts` | existing | `roi` / `winRate` 0–1. |
| `isOpenRisk` / `isPending` | `src/lib/utils.ts` | existing | Pending **or** ConfirmedPlaced. Home live book only. |
| `isPendingResult` / `isConfirmedPlacedResult` | `src/lib/placeSlip.ts` | existing | Pending-only / Confirmed-only. `canAck` / Book Pending KPI. |
| `parsePlaceTheseMd` | `src/lib/capital.ts` | existing | Returns `ShortlistCard[]`. |
| `nextActionToday` | `src/lib/nextAction.ts` | existing | Needs a constructed `NextActionTodayInput` (9 fields). Not a selector. |
| `buildNextActionInput` | `src/lib/nextAction.ts` | **new** (PR 2) | Pure. Tested in existing `src/lib/nextAction.test.ts`. Signature and field map below. |
| `phaseRadarDims` | `src/lib/phaseRadar.ts` | existing | Always 5 dims, scores 0–100. Labels Equity / DD health / Process / Diversify / Calib. Hide radar on missing `phase_state`. |
| `simpleModeSummary` / `resolveReasoningChain` | `src/lib/resolveReasoningChain.ts` | existing | D24 one-liner. |
| `normalizePortfolioSim` / `hasUsableSim` | `src/lib/portfolioSim.ts` | existing | Sim EV / VaR. `portfolio_ev_on_stake` is a **fraction**. |
| `useScopeMetrics` | `src/hooks/use-tracker-data.ts` | existing | Review KPIs. |
| `formatNokPlain` / `formatPct` / `downloadText` / `downloadJson` | `src/lib/utils.ts` | existing | Book export is a **new call site**. |
| `colorForSport` | `src/lib/palette.ts` | existing | Returns **hex**. No `iconForSport`. |
| `formatKickoffDisplay` | `src/lib/odds.ts` | existing | Local day, not Oslo. Do not use for “Oslo countdown.” |
| `PRIMARY_MARKET_RE` | `src/lib/odds.ts` | **export** (today private) | Shared with `extract1x2`. |
| `extract1x2` | `src/lib/odds.ts` | **new** | `(lines: OddsLine[]) => { one?: OddsLine; draw?: OddsLine; two?: OddsLine }` |
| `collectionStaleReason` | `src/lib/odds.ts` | **new** | Extracted from Odds.tsx IIFE. `string \| null` |
| `pickFeaturedEvent` | `src/lib/featuredEvent.ts` | **new** | See Home fixture table. |
| `bookKpis` | `src/lib/bookKpis.ts` | **new** | `{ pending, confirmed, settledToday, stakeToday, plToday, byResult }` |
| `roiWrDualOption` / `phaseRadarOption` | `src/lib/charts.ts` | **new** | PR 5. 0–1 dual axes; radar 0–100. |
| `parseEvFromNotes` | `src/lib/notesTokens.ts` | **new, optional** | Only if Avg EV line ships. |

`buildNextActionInput(snapshot, placeCards, status, allBets): NextActionTodayInput` — **exactly these nine fields**. Do not invent extra coverage counters.

| Field | Source |
|-------|--------|
| `canBet` | `status.canBet` (`deriveRiskStatus`) |
| `remaining` | `status.remaining` |
| `pendingUnacked` | Count of `placeCards` whose **ledger** row is `isPendingResult(book.result)`. Join like Dashboard today: `betId` or lowercase match+selection. Missing ledger row does **not** count. |
| `coverageLoaded` | `emptySlipInputFromLedger(placeCards.length === 0, snapshot.coverage_ledger).coverageLoaded` (`src/lib/emptySlip.ts`) |
| `coverageComplete` | Same helper’s `coverage_complete` (`boolean \| null`; missing → `null`) |
| `nUnfinished` | Same helper’s `n_unfinished` (`number \| null`) |
| `placeRows` | `placeCards.length` |
| `allPlaceAcked` | `allPlaceRowsAcked(placeCards, allBets)` (`src/lib/placeSlip.ts`) |
| `fullCoverageEmpty` | Same empty-slip helper’s `full_coverage_empty === true` (boolean; missing/false → `false`) |

```ts
// src/lib/bookKpis.ts (new)
export function bookKpis(bets: Bet[], todayOslo: string): {
  pending: number;      // isPendingResult
  confirmed: number;    // isConfirmedPlacedResult
  settledToday: number;
  stakeToday: number;
  plToday: number;
  byResult: Record<string, number>;
};
```

### Unchanged mutators

```ts
await runNt(["place-ack", "--ids", id], { skipConfirm: true });
await runNt(["abandon", "--ids", id, "--reason", trimmed], { skipConfirm: true });
```

Still one `window.confirm` / `window.prompt` in the UI. Still no `append_pending`.

### Keyboard (unchanged)

`src/lib/keyboard.ts` `VIEW_KEYS` stays `1 dashboard / 2 bets / 3 odds / 4 performance / 0 settings`. `Ctrl+K`, `Ctrl+R`, `/`, `g` then letter, `,` settings, `Esc` forensic.

---

## Data Model Changes

No ledger schema change. No migration of `bets.csv`.

Persisted UI settings: two optional fields above (Zustand `persist` already used). Old sessions without them get Imperial / 75.

Derived-only views: featured event, 1X2, book KPIs, 30d ROI tile, process score. All tested.

---

## Honesty table

| Mock widget | Verdict | Justification |
|-------------|---------|---------------|
| Bankroll / Balance hero | **real data** | `status.equity` only (`bankroll.equity_nok ?? risk.equity_nok`) |
| Era equity chart on Home | **real data** | Full `equityCurve(..., "settlement")` via `HomeEquityChart` ~180px |
| 14-point / “14-day” spark | **visual-only omit** | Replaced by era chart (D26) |
| Yesterday P/L + tickets | **real data** | `yesterdaySettledRows` |
| Open book | **real data** | `isOpenRisk` |
| Featured match | **real data** | D5 picker |
| 1 / X / 2 tiles | **real data** or hide | `extract1x2(lines)` only; **inert** |
| PLACE BET | **maps to place-ack** | Existing `onPlaceAck`; `canAck = isPendingResult` |
| Confirm Stake / lock | **visual-only omit** | Second submit never rendered |
| Stake chips | **derived** display-only | `status.unit` multiples; `pointer-events: none` |
| Confidence slider 82% | **visual-only omit** | Fake sizing control |
| Featured `ev` | **join-only, do not render** | D9 |
| Read-only p_model | **real data** if present | notes / PLACE_THESE / decisions |
| Collection live feed / upcoming | **real data** | this-run `OddsCollection` |
| Live scoreboard / court SVG | **visual-only omit** | No score feed |
| Market Watch EV% / trend arrows | **visual-only omit** | Entire Market Watch table omitted; no joined-EV exception |
| Quick Bets tiles (Top Leagues / Safe Picks) | **visual-only omit** | Casino shortcuts |
| Win streak | **real data** | Format `{count}{type}` from `currentStreak` (D27 on) |
| Personal best streak | **visual-only omit** | Not in PR 3 |
| Phone Statistics sport donut | **real data** | Existing `pieOption(breakdownBy(sport))` on Review |
| Vantage period summary bar | **visual-only omit** | Date filters + today KPIs cover it |
| Prime Odds circuit-board floor | **visual-only omit** | Particles only |
| Home Upcoming rail | **derived** | Next 5 collection rows on Home left; full Upcoming on Odds |
| Deposit / VIP / XP / credits / EliteUser | **visual-only omit** | Forbidden economy |
| USD $128,750 | **never** | NOK only |
| Theme Gold Imperial + intensity | **real** (UI settings) | Persist |
| Theme Light | **visual-only omit** | Not a desk surface |
| Timezone / language / odds-format pickers | **visual-only omit** | Oslo + decimal locked |
| Bet-slip “accept better odds” / default $100 | **visual-only omit** | No such engine flag |
| Sound toggles | **visual-only omit** | Non-goal |
| OS notify coverage / stale risk | **real** | Existing settings |
| Biometric / AES-256 / session lock | **visual-only omit** | Theater |
| Adjust bankroll | **visual-only omit** | Engine-owned files |
| AI provider / key / model | **real** | Existing |
| System 98.7% / latency 12.4 ms / uptime 99.99% | **visual-only omit** | Replace with snapshot/host/coverage |
| AI Insights carousel (weather, sharp money) | **visual-only omit** | Replace bottom system + `nextActionToday` + lessons |
| Risk exposure % | **derived** only if `status.regimeOpenCap > 0`; else NOK only | Never `daily_risk_cap_nok` |
| VaR 95% | **real data** only via `normalizePortfolioSim(...).sim?.var_5pct` | Advisory |
| Sim EV on orb | **real data** only via `hasUsableSim` + `portfolio_ev_on_stake` fraction | `formatPct` |
| Book KPI pending | **real data** | `isPendingResult` only |
| Book KPI confirmed | **real data** | `isConfirmedPlacedResult` |
| Book export | **real data** | filtered display rows |
| Ticket AI Insight strip | **real data** or omit | `simpleModeSummary` / notes |
| AI Edge 87/100 | **visual-only omit** | Process axis 0–100 from `phaseRadarDims` if `phase_state` present; else omit |
| Recommended plays 6 | **visual-only omit** | Skills author picks |
| Review KPI tiles | **real / derived** | `computeMetrics`, `periodWindows(30)`, `breakdownBy` |
| ROI & WR chart | **derived** | existing rolling helpers |
| “EV over time” | **visual-only omit** as EV; show P/L over time | No honest EV series |
| Radar vs market (CLV, EV realization) | **visual-only omit** | Use `phaseRadarDims` instead |
| Sport table | **real data** | `breakdownBy(..., "sport")` |
| Insight of the day | **real data** or omit | `learning.lessons` |
| Confidence dots HIGH | **visual-only omit** | Fake |
| Parlay / system distribution | **visual-only omit** | Not NT desk structure |
| Leaderboard / Explore / Profile tabs | **visual-only omit** | Not destinations |
| Bell count 7 | **visual-only omit** | No unread-alert store |
| Gold 3D crown / 3D globe | **visual-only omit** (2D stand-in) | Perf + honesty |

---

## Alternatives Considered

### A — Restyle-in-place of the five destinations *(recommended)*

Rebuild chrome and each destination’s layout to match the desktop mocks, keep Home/Book/Odds/Review/Settings.

| Pros | Cons |
|------|------|
| Matches operator “as close as possible” without breaking workflow law | Tighter 1440 height (orb + 180px era) |
| Incremental PRs, existing stores/helpers | Three-column Home is denser to implement than a skin |
| No fake destinations | Phone bottom-tab IA discarded (correct for Tauri) |

### B — New IA matching Prime Odds top-nav

Add Dashboard / Portfolio / Live Odds / Research / AI Insights / History as top destinations.

| Pros | Cons |
|------|------|
| Pixel-closer to image 3’s chrome | Duplicates Book/Review; invites casino pages (Portfolio as bankroll shop) |
| Familiar to the mock | Breaks keys `1–4`/`0` and skills-desk five-place law |
| | Research/AI Insights as peers already rejected (Agent is Settings-only) |

**Reject B.** Map those labels onto existing places (D1).

### C — Keep Command Home layout, only skin it gold

Two-pane heartbeat + live book, gold borders, maybe particles.

| Pros | Cons |
|------|------|
| Smallest diff | Operator already called Command Home terrible |
| Keeps full-era chart on Home | Does not deliver featured event, orb, console, KPI rails |
| | Ignores “get as close as possible” |

**Reject C.** Gold paint on a rejected composition is still the rejected composition.

### D — Prime Odds chrome **plus** Command Home era chart *(recommended Home composition)*

Orb + featured + place-ack console + particles + **wide-era `HomeEquityChart` (~180px) under the orb**, yesterday tickets on Home (bottom band). Five destinations stay (IA = A).

| Pros | Cons |
|------|------|
| Matches the six images’ chrome without dropping first-open usefulness | Tighter height at 1440×900 (~200 orb + 180 chart + 132 bottom) |
| Era path stays on first open; Review equity stays above the fold | 1280 must shrink the orb/chart before dropping either |
| No extra destinations, no 14-point spark | More layout work than C |

**Recommendation: IA = A, Home composition = D.** This is not a later PR. D4/D26 lock it now. C is still rejected. B is still rejected.

---

## Security & Privacy Considerations

| Threat | Severity | Mitigation |
|--------|----------|------------|
| PLACE BET looks like it submits to NT | **High** | Label **Place-ack**; no Confirm Stake; inert 1/X/2; confirm “I placed this on NT”; no NT network; Odds has no bet button; HelpOverlay copy in the same PR. |
| `append_pending` sneaking in via console | **High** | Console cannot create rows. `canAck = isPendingResult`. PR 3b vitest/RTL: Home has no `append_pending`, no `recommend`, no `runNt` other than `place-ack` / `abandon`. New test file `src/views/Dashboard.mutators.test.tsx` (none exists today). |
| AI API key in Settings gold card | **Med** | Keep `type=password`, local persist only, never log (`scrubDebugText`). Test hits models endpoint only (`testAiConnection`). |
| Demo mistaken for live money | **Med** | 4px gold DEMO hairline + `DEMO` stay. Mutators already off in demo. |
| Particle canvas fingerprint / CPU | **Low** | Local only; pause when hidden; intensity gate. |
| Export CSV leaves the machine | **Low** | Existing client download; operator-initiated. Same as Performance export. |
| Biometric/AES theater implying encryption we do not have | **Med** | Not built (D12). |
| Invented bankroll → bad real-money decision | **High** | Honesty table; NOK; snapshot SSOT; no USD. |

Auth: none. Single-operator desktop. No accounts.

---

## Observability

- Existing toast / `lastError` / CLI drawer stay.
- Place-ack / abandon already go through `runNt` (stdout in CLI drawer).
- No new analytics backend.
- Dev-only: `GoldParticleLayer` can `console.debug` average frame ms when `localStorage.luminantDebugGold = "1"`.
- If snapshot invalid: keep `formatSnapshotReasons` on TopBar; Home still renders whatever tickets/curve exist (Command Home empty-state table, still valid).
- Metrics we *display* are the product metrics (equity, open risk). No extra APM.

Alerting: existing opt-in OS toasts (coverage critical, stale risk). No new toasts for gold theme.

---

## Rollout Plan

1. **PR 1** tokens + gold primitives including **static** `BankrollOrb` + `GoldRiskGauge` + `appliedGoldIntensity()`. Theme attribute on `<html>` via `App.tsx` from **stored** intensity (Obsidian cap only). **Do not** change global `--radius`. Default stored 75 — glow is live from PR 1; there is no force-0 gate.
2. **PR 2** shell (80px rail, 40px TopBar, particle layer). Particles follow `appliedGoldIntensity()`; freeze only at &lt; 20 / hidden / reduced-motion. `buildNextActionInput` (9-field table) + clock + `betLabel` + compact equity.
3. **PR 3a** helpers + tests only (`extract1x2`, `pickFeaturedEvent`, `collectionStaleReason`, `bookKpis` may wait for PR 4). No Dashboard layout change.
4. **PR 3b** Dashboard Alternative D composition + mutator RTL test + HelpOverlay copy. Does **not** change intensity (already stored 75).
5. **PR 4–6** Book / Review / Settings — depend on PR 1–2 only (orb/gauge already in PR 1).
6. **PR 7** Odds restyle + polish (particle budget, reduced motion). 1280 Home stack is specified in PR 3b; PR 7 only verifies it.

**Flag:** no remote flag. `appliedGoldIntensity() < 20` freezes particles. Obsidian cap 40 is the quiet theme. Settings slider and canvas share the helper.

**Rollback:** revert the PR(s). Leftover Zustand persist keys (`goldTheme`, `goldIntensity`) are **harmless** if types revert — the old app ignores unknown fields at runtime. Do **not** claim that reverting TypeScript types strips storage.

**Verify (operator)**

1. Demo + live folder: Home shows **real NOK** `status.equity` in the orb, not $128,750.
2. Home shows the **full-era** `HomeEquityChart` (~180px), not a 14-point spark. Click a day → Book.
3. Yesterday tickets are in the **bottom band only**.
4. Featured 1/X/2 only when collection has those legs; tiles do not click.
5. No Confirm Stake. Place-ack confirms once and does not talk to NT. Collection-only featured is disabled.
6. Empty PLACE_THESE → no console, no invented tickets.
7. Open book lists every Pending + Confirmed (`isOpenRisk`).
8. Book **Pending** KPI excludes ConfirmedPlaced.
9. Book export downloads current rows.
10. Review `equityChartOption` is above the fold. Radar hidden when `phase_state` missing.
11. Settings has no AES/biometric card.
12. `1 2 3 4 0` and `Ctrl+K` work. DEMO hairline on.
13. `prefers-reduced-motion`: no particle drift, no orb spin.
14. **1440p live folder:** scroll the open book; `luminantDebugGold` p95 particles+chart ≤ 8 ms, no visible stutter.

---

## Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Orb + 3-col Home crowds the era chart | **Med** | Era chart is required (~180px); shrink orb first at 1280; Review equity stays above the fold |
| Gold wash hurts P/L scan | **High** | Profit/loss colors unchanged; gold never means Win |
| PLACE BET CTA trains a dangerous habit | **High** | Copy + confirm + disabled when not ackable |
| Canvas particles jank WebView2 | **Med** | Budget, cap, pause, intensity gate |
| Home cramped at 1280 | **Med** | Documented breakpoints; single-column scroll |
| Operator wanted Prime Odds top-nav literally | **Low** | D1 + Alternatives; can add labels in TopBar later without new dests |
| Scope creep into engine files | **High** | Repo-only LuminaNT; no `append_pending` |

---

## Open Questions

No remaining product holes that change the build. Items that *were* open in the first draft are now locked:

| Topic | Lock |
|-------|------|
| Home composition | Alternative D (D4 / D26) |
| Review equity | Above the fold (D11) |
| 1/X/2 tiles | Inert (D6) |
| Confirm Stake | Not rendered (D7) |
| Obsidian intensity | Visual **cap** 40 (D20) |
| TopBar numbers | Command Home utility-row ban **waived** (D14) |
| Book Pending | `isPendingResult` only (D10) |
| Process score | `phaseRadarDims` Process axis or omit (D25) |
| Risk % | `regimeOpenCap` only (D19 + Home risk gauge) |
| Light / VIP / Deposit / slider / biometric / extra dests | **No** |

Nothing here needs an operator tick before PR 1. If the operator later rejects D’s height trade-off, that is a new review — not a silent spark.

---

## File map

Existing vs new is explicit. `src/components/gold/` does **not** exist yet.

| Area | Path | Notes |
|------|------|--------|
| Tokens | `src/lib/palette.ts`, `src/index.css`, `tailwind.config.js` | existing; extend |
| Theme settings | `src/types/index.ts`, `src/stores/app-store.ts` | add two optional fields |
| Theme apply | `src/App.tsx`, `src/lib/goldTheme.ts` (**new** `appliedGoldIntensity`) | PR 1 effect |
| Primitives | `src/components/gold/{GoldCard,StatusPill,BankrollOrb,GoldRiskGauge,GoldParticleLayer,TicketCard,KpiTile,FeaturedEventCard,PlaceAckConsole}.tsx` | **new** |
| UI chrome | `src/components/ui/{button,card,badge}.tsx` | existing |
| Shell | `src/components/layout/{AppRail,TopBar,BrandMark}.tsx` | existing |
| Help | `src/components/layout/HelpOverlay.tsx` | PR 3b copy |
| Home | `src/views/Dashboard.tsx` | existing; rewrite in 3b |
| PLACE_THESE parse | `src/lib/capital.ts` | existing `parsePlaceTheseMd` |
| Place-ack helpers | `src/lib/placeSlip.ts` | existing `isPendingResult` |
| Featured picker | `src/lib/featuredEvent.ts` | **new** |
| Book | `src/views/BetsExplorer.tsx`, `src/lib/bookKpis.ts` (**new**) | |
| Case File | `src/components/bets/CaseFileContent.tsx` | chrome only |
| Review | `src/views/Review.tsx`, `src/views/Performance.tsx` | existing |
| Metrics hook | `src/hooks/use-tracker-data.ts` | `useScopeMetrics` |
| Charts | `src/lib/charts.ts`, `src/lib/phaseRadar.ts`, `src/components/charts/HomeEquityChart.tsx` | consume; add `roiWrDualOption` / `phaseRadarOption` |
| Sim | `src/lib/portfolioSim.ts` | `normalizePortfolioSim` |
| Insight strip | `src/lib/resolveReasoningChain.ts` | `simpleModeSummary` |
| Notes EV (optional) | `src/lib/notesTokens.ts` | add `parseEvFromNotes` only if Avg EV ships |
| Settings | `src/views/Settings.tsx` | fingerprint + grid |
| Odds | `src/views/Odds.tsx`, `src/lib/odds.ts` | add `extract1x2`, export `PRIMARY_MARKET_RE`, `collectionStaleReason` |
| Tests | `src/lib/featuredEvent.test.ts` (**new**), `src/lib/bookKpis.test.ts` (**new**), `src/lib/odds.dedupe.test.ts`, `src/lib/odds.group.test.ts`, `src/lib/charts.roiWr.test.ts` (**new**), `src/views/Dashboard.mutators.test.tsx` (**new**), existing `placeSlip` / `emptySlip` / `ntSafety` / yesterday / equity |

Do not touch `nt-betting-export`. Do not revive `AmbientOrbs` or `DeskStrip` as primary chrome.

---

## References

- Operator references (read in full for this spec):
  - `D:\Inbox\Downloads\e9abca22-a52d-45ca-8057-17d455d3ba8f.jpg`
  - `D:\Inbox\Downloads\be80812a-101b-43d6-bab8-66182b2315a1.jpg`
  - `D:\Inbox\Downloads\grok-f8552afb-e0b7-4f7a-873d-a552ffd0e2bf.jpg`
  - `D:\Inbox\Downloads\grok-e7c2cac6-6b8d-466b-9cb3-c25d35694d24.jpg`
  - `D:\Inbox\Downloads\grok-59f1b13c-6a8d-47a6-80c1-8ebed100bc08.jpg`
  - `D:\Inbox\Downloads\grok-becca602-4e8f-481e-89e3-7da8333d7cfd.jpg`
- `docs/superpowers/specs/2026-08-13-luminant-skills-desk-design.md` — workflow law
- `docs/superpowers/specs/2026-08-13-luminant-command-home-design.md` — rejected visual; data contracts still used
- `docs/superpowers/specs/2026-08-13-luminant-trading-floor-ui-design.md` — rejected quiet floor
- SSOT helpers: `deriveRiskStatus`, `equityCurve`, `yesterdaySettledRows`, `isOpenRisk`, `isPendingResult` (`placeSlip.ts`), `parsePlaceTheseMd` (`capital.ts`), `classifyEmptySlip`, `groupOddsByMatch`, `phaseRadarDims`, `computeMetrics`, `periodWindows`, `breakdownBy`, `nextActionToday`, `normalizePortfolioSim`, `simpleModeSummary`

---

## PR Plan

### PR 1: Visual system / theme tokens / gold chrome primitives

**Description:** Extend `palette.ts` + `:root` with void-deep, card, hairline, **`goldHot`** (`#F5D76A` — do not also add `goldBrightGlow`), `--gold-intensity`. Add `.gold-card`, `.gold-card-hero`, `.gold-display` (14px radius **on these classes only**; do not change global `--radius`). `StatusPill`, `GoldCard`. Static SVG `BankrollOrb` + `GoldRiskGauge` (no particles, no Dashboard wiring). Persist `goldTheme` / `goldIntensity` (defaults Imperial / 75). Add `appliedGoldIntensity()` and apply `data-gold-theme` + `--gold-intensity` in `App.tsx` from **stored** (Obsidian cap only). Lift display-number cap only on `.gold-display`. Profit/loss unchanged. No destination layout change.

**Files/components affected:** `src/lib/palette.ts`, `src/index.css`, `tailwind.config.js`, `src/types/index.ts`, `src/stores/app-store.ts`, `src/App.tsx`, `src/lib/goldTheme.ts`, `src/components/gold/GoldCard.tsx`, `src/components/gold/StatusPill.tsx`, `src/components/gold/BankrollOrb.tsx`, `src/components/gold/GoldRiskGauge.tsx`, `src/components/ui/badge.tsx`, `src/components/ui/button.tsx`, `src/components/ui/card.tsx`

**Dependencies:** None

### PR 2: Shell (rail + top bar + particle layer)

**Description:** Widen `AppRail` to 80px, gold hairline, crown `BrandMark`. Restyle `TopBar` to 40px: wordmark, `nextActionToday(buildNextActionInput(snapshot, placeCards, status, allBets)).title` using the **9-field table**, Oslo clock (`timeZone: "Europe/Oslo"`), `status.betLabel` as-is, compact `status.equity`, existing icons. Mount `GoldParticleLayer` driven by `appliedGoldIntensity()` (freeze only &lt; 20 / hidden / reduced-motion). Keep 4px DEMO hairline. Keyboard unchanged. Do not rewrite Dashboard.

**Files/components affected:** `src/App.tsx`, `src/components/layout/AppRail.tsx`, `src/components/layout/TopBar.tsx`, `src/components/layout/BrandMark.tsx`, `src/components/gold/GoldParticleLayer.tsx`, `src/lib/nextAction.ts`, `src/lib/nextAction.test.ts`

**Dependencies:** PR 1

### PR 3a: Home helpers (no layout)

**Description:** Add `extract1x2`, export `PRIMARY_MARKET_RE`, `collectionStaleReason`, `pickFeaturedEvent` + fixture table tests. No `Dashboard.tsx` composition change.

**Files/components affected:** `src/lib/odds.ts`, `src/lib/odds.dedupe.test.ts`, `src/lib/odds.group.test.ts`, `src/lib/featuredEvent.ts`, `src/lib/featuredEvent.test.ts`

**Dependencies:** None (can land parallel to PR 2)

### PR 3b: Home gold command surface

**Description:** Alternative D composition in `Dashboard.tsx`: orb + **full-era `HomeEquityChart` ~180px** + win-streak line, left open book + collection feed, right featured (inert 1/X/2, no featured EV, no Confirm Stake) + place-ack console (chips `pointer-events: none`). Bottom system / yesterday / `GoldRiskGauge` (`regimeOpenCap` only). Same `onPlaceAck` / `onAbandon` as today. Intensity unchanged (already stored 75). RTL test `Dashboard.mutators.test.tsx`: no `append_pending`, no `recommend`, `runNt` only `place-ack` / `abandon`. Update `HelpOverlay.tsx` place-ack copy.

**Files/components affected:** `src/views/Dashboard.tsx`, `src/views/Dashboard.mutators.test.tsx`, `src/components/gold/FeaturedEventCard.tsx`, `src/components/gold/PlaceAckConsole.tsx`, `src/components/charts/HomeEquityChart.tsx`, `src/components/layout/HelpOverlay.tsx`

**Dependencies:** PR 1, PR 2, PR 3a

### PR 4: Book / bet log restyle

**Description:** Three-pane Premium Desk Book: left `bookKpis` (`isPendingResult` + separate Confirmed), center virtualized gold ticket cards + All/Pending/Won/Lost chips, right Case File + `GoldRiskGauge` from PR 1. CSV/JSON export of `displayRows`. Keep `/`, forensic, ≥1440 dock, pending-pinned sort.

**Files/components affected:** `src/views/BetsExplorer.tsx`, `src/lib/bookKpis.ts`, `src/lib/bookKpis.test.ts`, `src/components/gold/TicketCard.tsx`, `src/components/bets/CaseFileContent.tsx`, `src/lib/utils.ts`

**Dependencies:** PR 1, PR 2

### PR 5: Review / performance restyle

**Description:** Elite Edge overview on `PerformancePanel`. Keep **`equityChartOption` above the fold** (~320px). Five KPI tiles with correct grains. Add `roiWrDualOption` calling `afterRollingReady(series, 20, ROLLING_MIN_N)` (window **20**, not minN as the second arg; test empty / n&lt;5 / mixed lengths) and `phaseRadarOption`. Hide radar and Process footer when `phase_state` missing. Sport table + existing sport pie. P/L-over-time (not EV). Do **not** bury equity in “More.” Keep period compare, day-axis toggle, export, drills, other Review tabs.

**Files/components affected:** `src/views/Performance.tsx`, `src/views/Review.tsx`, `src/lib/charts.ts`, `src/lib/charts.roiWr.test.ts`, `src/lib/phaseRadar.ts`, `src/components/charts/ChartPanel.tsx`, `src/components/gold/KpiTile.tsx`

**Dependencies:** PR 1, PR 2

### PR 6: Settings restyle

**Description:** Elite Bet Desk grid: left section list + gold cards for tracker, Python, watch, notifications, appearance (three themes + intensity slider + live `BankrollOrb` preview using `status.equity` and **`appliedGoldIntensity(local…)`** — same helper as `App.tsx` / canvas), AI, display-only bankroll/risk, about-phases. Sticky Save. Extend `settingsFingerprint`. No biometric/AES/preset/filter-slider theater. May land before PR 3b; preview and canvas stay in lockstep.

**Files/components affected:** `src/views/Settings.tsx`, `src/stores/app-store.ts`, `src/types/index.ts`, `src/lib/goldTheme.ts`

**Dependencies:** PR 1, PR 2

### PR 7: Odds feed restyle + polish pass

**Description:** Gold match tickets with `extract1x2`, upcoming rail from this-run collection, `collectionStaleReason`, keep virtualizer / collect / display-only caption. Polish: particle budget under 1440p load, reduced-motion audit, StatusPill consistency, leftover glass-white hairlines. Confirm 1280 Home stack from PR 3b — do not re-specify it here.

**Files/components affected:** `src/views/Odds.tsx`, `src/lib/odds.ts`, `src/index.css`, `src/components/gold/GoldParticleLayer.tsx`

**Dependencies:** PR 3a, PR 3b
