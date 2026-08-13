# Design: LuminaNT command Home (heartbeat + live book)

| Field | Value |
|-------|-------|
| **Title** | Command Home — editorial craft, useful first open |
| **Date** | 2026-08-13 |
| **Status** | Draft for operator review |
| **Repo** | `LuminaNT` only |
| **Supersedes (visual / Home / chrome)** | `2026-08-13-luminant-trading-floor-ui-design.md` (quiet empty table, two-row header, no rail) |
| **Does not replace** | Skills-desk *workflow* law in `2026-08-13-luminant-skills-desk-design.md` (ledger empty-slip, place-ack, `host_kind`, no `append_pending`) |

---

## 1. First principles

LuminaNT is a **private money desk**. Opening the app must show:

1. **Every open ticket** — `Pending` and `Confirmed` (`ConfirmedPlaced`) with the details that matter.
2. **The heartbeat** — equity from the first bet to now, and **yesterday’s results** (Oslo settlement day): the P/L and the tickets that made it.

Useful is not a sparse slip table. Useful is the live book + the long curve + yesterday’s story, in one screen, with no empty pits.

**Craft** is editorial (the Grok 4.6 / X bar: type that has rank, tight spacing, motion that means something, quiet confidence). **Not** a multi-screen landing. **Not** cinematic orbs. One composed screen you can read in a second and use all day.

If wow fights command, **command wins** — but wow is not “delete the charts.”

### What failed before

| Attempt | Why it failed |
|---------|----------------|
| Skills-desk / trading-floor Home | Slip table + chips; equity, yesterday, and the open book were gone or buried |
| Old Desk (pre-snapshot) | Had the data (charts, blotter, KPIs) but stacked chrome and a 12-item map |
| Trading-floor spec | “Quiet floor” was implemented as *less information* |

This spec restores **truth on first open** and applies editorial craft **without** wasting space.

---

## 2. Decisions (locked)

| Decision | Choice |
|----------|--------|
| First-open composition | **Equal priority, unequal width:** heartbeat is the **wide** pane; live book is the **narrow** dense list |
| Column order | Slim **rail left** → **heartbeat middle** → **live book right** |
| Width split | Heartbeat **~62%**, live book **~38%**. No `max-width` magazine gutter. Both columns `flex: 1; min-height: 0` and fill the window |
| Last day | **Number + tickets** — yesterday realized P/L (headline) and the settled bets (match, W/L, P/L). Not a second chart. Not a number alone |
| Navigation | **Slim left rail** (~72px): Home, Book, Odds, Review, Settings. Icon + short label. Gold on active |
| Place-ack slip | **On Home**, one compact band **under the live book**, only when PLACE_THESE has rows. Empty → **not rendered** |
| Visual language | Editorial craft on a dark desk. No orbs, no grain, no gold wash, no Instrument Serif heroes |
| Chart for equity | Time-series **area**, settlement day (Europe/Oslo), full era |
| Numbers | Snapshot only. `deriveRiskStatus`, `equityCurve`, settlement-day helpers, loaded ledger. No invented bankroll or filler tickets |
| Workflow | No `append_pending`. Skills / desk-run author picks. Place-ack / abandon stay single confirm + `skipConfirm: true` |
| Destinations | Home / Book / Odds / Review / Settings. Keys `1–4` / `0` |

---

## 3. Chrome — slim rail

Always on, including Home (except full-screen onboarding / fatal error).

```
┌──────┐
│ Home │  ← default, gold when on
│ Book │
│ Odds │
│ Rev. │
│      │
│ Set. │  ← quieter, bottom of rail
└──────┘
```

- Width **~72px**. Icon + 4–5 letter label (Home, Book, Odds, Rev, Set). Not a 200px sidebar.
- Active item: gold fill (`#C9A227`) + dark label. Inactive: muted icon/label.
- Demo: **4px gold hairline** on the window edge (or rail top) + 11px `DEMO`. Not a full-width banner.
- No second top bar of destinations. No `DeskStrip`. No AmbientOrbs.
- A **thin top utility** (one row, **36px**, always on): Refresh, folder, CLI, command, help — icon buttons only. Not a second status strip. Do **not** repeat Equity / Open / Room / YES·NO there. Current equity is the heartbeat title; open count is the live-book header.

Keyboard: `1` Home, `2` Book, `3` Odds, `4` Review, `0` Settings. `Ctrl+K` command palette. `/` on Home jumps to Book + focuses search; `/` in Book focuses search.

---

## 4. Home layout

One screen. No page title “Home” / “Today”. No scroll of the whole page if it can be avoided; panes scroll internally.

```
┌ rail ┐  ┌ heartbeat (~62%) ──────────────┐  ┌ live book (~38%) ──────┐
│ Home │  │ Equity from day 1              │  │ PENDING / CONFIRMED n  │
│ Book │  │ area chart (fills leftover)    │  │ match mkt odds stake   │
│ Odds │  │                                │  │ KO    status           │
│ Rev. │  │ Yesterday  +47,20              │  │ …every open ticket     │
│ Set. │  │ those settled tickets (5–8+)   │  ├ slip if PLACE_THESE ───┤
└──────┘  └────────────────────────────────┘  └────────────────────────┘
```

### 4.1 Heartbeat (middle, widest)

**Equity from the first bet to now**

- Series: `equityCurve(bets, baseline, "settlement")` (existing helper). X = Oslo settlement day. Y = equity NOK.
- Chart type: **area**. Gold line (`#C9A227`). Fill may tint profit/loss vs previous point or vs baseline; the line stays gold.
- Real axes, readable ticks, hover tooltip: date, equity, that day’s realized P/L if known.
- The chart **owns the leftover height** of the heartbeat column (above the yesterday block). Not a 80px sparkline.
- `dataZoom` only if the era is long enough that labels collide; otherwise show the full path.
- Current equity (from `deriveRiskStatus`) is the chart’s title number — display size, mono, 2 decimals.

**Yesterday (Oslo settlement day, same clock as the engine)**

- Not a chart. Headline signed P/L (display size, profit/loss color) + `W–L` counts from those rows.
- **Yesterday** = Oslo calendar day **before** today (`settlementCalendarDay`). Headline P/L = sum of `p_l_nok` on settled rows for that day — **not** `today_realized_pl_nok` (that is today).
- Then those **settled tickets**: match, result (Win/Loss/…), P/L.
- Show **5–8 rows** then scroll inside this block. Click a row → Book with that `bet_id`. Click the yesterday headline → Book with `betIds` = that day’s settled ids (existing forensic filter).
- If no settles yesterday: headline `0,00` and copy **“Yesterday · no settles”**. Equity chart still draws.

### 4.2 Live book (right, narrower)

- Population: every bet where `isOpenRisk(result)` — **Pending** and **Confirmed** (`ConfirmedPlaced`). Not PLACE_THESE. Not settled.
- Header: `Open` + count.
- Columns (all required): **Match · Market · Odds · Stake · Kickoff · Status**.
  - Market = selection (truncate) or market family if selection is empty.
  - Status label: `Pending` / `Confirmed` via `resultDisplayLabel`.
  - Kickoff column = bet `date` (match day). Do not invent a clock time if the row has none.
- Row height **28–32px**. Mono for odds, stake, dates.
- **Every** open ticket is listed. Scroll inside the pane. One ticket does not leave a vertical pit (the table + pane fill the column).
- Click a row → Book, that `bet_id` selected (existing forensic / `setSelectedBetId` path).
- Optional: a thin in-cell stake bar for scan. **No** donut of open risk.

### 4.3 Slip (under live book only)

- If `parsePlaceTheseMd` yields rows: a **compact** band under the open list: match, odds, Ack, Drop.
- Same mutators as today: one `window.confirm`, `runNt(..., { skipConfirm: true })`. No `append_pending`.
- If the structured slip is empty (honest empty / process miss / etc.): **do not render the band**. Do not put a large empty-state card on Home. A one-line note in the live-book header is allowed if coverage says “nothing to place.”
- Stale slip ids: one 11px warning line inside the band, not a modal.

---

## 5. Craft

**Ink.** Ground `#07090e`. Panels `#0c1018` with hairline `#1c2230`. No glass stacks, no orbs, no grain, no radial gold/indigo.

**Type.** Outfit (or current `font-sans`) for UI. IBM Plex Mono for every number. **One** display moment: yesterday P/L and current equity. No Instrument Serif on rows, rail, or chart ticks.

**Color.**

| Token | Hex | Use |
|-------|-----|-----|
| Gold | `#C9A227` | Active rail, primary actions (Ack, Refresh), equity **line** |
| Profit | `#3DDC97` | Positive P/L, Win |
| Loss | `#F07178` | Negative P/L, Loss |
| Pending | warm amber (existing `--pending`) | Pending status, open stake |

Gold is not “profit.”

**Motion.** Chart line draws left→right on first paint (~400ms). Rows ease in **once**. Rail active pill slides. Hover on tickets/points is immediate (tooltip delay 400ms, portal, `z-80`, side bottom — keep `tooltipPolicy`). No looping atmosphere.

**Tooltips.** Keep Task 1 policy (`TOOLTIP_DELAY_MS = 400`, portal, `z-[80]`, `side=bottom`). No native `title=` on chrome.

---

## 6. Other destinations

Same rail. Shared ground + type + utility row so Book / Odds / Review do not look like a second product.

| Rail | View | Purpose |
|------|------|---------|
| Home | `dashboard` | §4 |
| Book | `bets` | Full ledger, search, filters, case file |
| Odds | `odds` | This-run collection |
| Review | `isReviewView` | Tabs: Performance, Families, Learnings, Calibration, Evidence, Sim — **not** extra rail items |
| Settings | `settings` | Repo, demo, prefs |

**Drill.** Home ticket → Book + that id. Yesterday row → Book + that day. Equity **hover** inspects; **click a day** → Book for that settlement day.

**Not on the rail.** Slip (Home band). CLI / command (`Ctrl+K`). Capital, Plans, Evidence as top-level items (they stay under Review or Settings).

Book / Odds / Review **internals** are out of scope except: mount inside the rail shell, drop leftover magazine `max-width` if it reappears, apply the same ink/type so the trip from Home is not a theme break.

---

## 7. Empty, demo, truth

| State | Home behavior |
|-------|----------------|
| No snapshot | Onboarding only (connect / Load demo). Do not fake Home. |
| Snapshot, zero open risk | Live book: one line “No open tickets.” Heartbeat still fills the wide pane. |
| No settles yesterday | “Yesterday · no settles” + `0,00`. Equity still draws the era. |
| One open ticket | That row at the top of the book pane; pane still fills. |
| Empty PLACE_THESE | Slip band **absent**. |
| Demo | Hairline + `DEMO`. Real demo ledger, same layout. |
| Partial snapshot | One-line reasons (utility or toast). Show whatever tickets and curve exist. |

**Never** invent equity points, tickets, or yesterday P/L to make the layout look full.

---

## 8. File map (implementation hint)

Change presentation and Home composition. Do not fork math.

| Area | Role |
|------|------|
| `src/App.tsx` | Rail shell; unmount destination tabs / two-row metric header as primary nav |
| New `src/components/layout/AppRail.tsx` | Slim rail |
| `src/views/Dashboard.tsx` | Replace trading-floor table Home with §4 |
| `src/components/charts/` | Equity area for Home (reuse `equityCurve` / `FluidPlChart` or a dedicated Home area) |
| `src/lib/analytics.ts` | Yesterday’s settled rows helper if not already isolated — **pure**, tested |
| `src/lib/headerStatus.ts` / TopBar | Shrink to utility row or fold into shell |
| Book / Odds / Review | Shell only |

Existing SSOT stays: `deriveRiskStatus`, `equityCurve`, `settlementCalendarDay`, `isOpenRisk`, `parsePlaceTheseMd`, `classifyEmptySlip`, place-ack handlers.

---

## 9. Out of scope

- New betting math, auto-place on NT, `append_pending`
- Extra rail destinations
- Restoring `DeskStrip`, AmbientOrbs, Instrument Serif heroes
- Rewriting Book/Odds/Review feature logic
- Landing-page scroll stories, hero videos, decorative 3D
- Invented series to “fill” the area chart

---

## 10. Verify (operator)

1. Load demo (or live folder): Home shows **wide equity from the first demo/live bet**, not a sparkline.
2. Yesterday block shows a **signed P/L** and the **settled tickets** for that Oslo day (or the empty copy).
3. Right column lists **every** Pending and Confirmed with match, market, odds, stake, kickoff, status.
4. PLACE_THESE rows → slip under the book; Ack/Drop still confirm once. Empty slip → no band.
5. Rail: Home / Book / Odds / Review / Settings; `1–4` / `0` work; click a ticket lands in Book.
6. No orbs, no serif on rows, no empty pit under one ticket, no side magazine gutters.
7. Resize ~1200 and ~1440: heartbeat stays the widest pane; both columns fill; lists scroll inside.

No TBD.
