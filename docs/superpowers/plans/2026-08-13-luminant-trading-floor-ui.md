# Trading-Floor UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild LuminaNT chrome and Today into one thin header plus a viewport-filling two-column board so the first second answers “can I bet / what’s next / what’s on the slip / what’s open,” without stacked bars, giant type, orbs, or tooltips trapped under the header.

**Architecture:** Keep destinations, snapshot loader, empty-slip ledger law, and place-ack/abandon as they are. Change only presentation: portal tooltips, merge `DeskStrip` + Today status rail into `TopBar`, flatten `index.css` / remove `AmbientOrbs`, rewrite `Dashboard` as a fill-height slip|book grid, strip `max-width` gutters from Review/Odds/Book wrappers.

**Tech Stack:** React 19, TypeScript, Tailwind, Radix Tooltip, Zustand (`useAppStore`, `useDataStore`), Vitest, existing `nextActionToday` / `deriveRiskStatus` / `parsePlaceTheseMd` / `parseCoverageLedger`.

## Global Constraints

- Repo: `D:\Work\Code\GitHub\LuminaNT` only. Do not edit `nt-betting-export`.
- Spec SSOT: `docs/superpowers/specs/2026-08-13-luminant-trading-floor-ui-design.md`.
- Workflow law stays: no `append_pending`; skills/`/desk-run` author picks; empty-slip SSOT is the coverage ledger.
- Destinations stay Today / Book / Odds / Review / Settings; keys `1–4` / `0`.
- Header metrics: Equity, Open, Room (`status.remaining`), Can bet. Coverage chips stay on Today right, not in the header.
- Type: Outfit + IBM Plex Mono. No Instrument Serif in the live shell. Chrome numbers ≤ 15px.
- Gold `#C9A227` = action only. Profit `#3DDC97`. Background `#07090e`. No AmbientOrbs / grain / gold wash.
- Each task must leave `npm run tauri:dev` / `npm run dev` + Load demo launchable.
- Do not invent bankroll numbers. Use `deriveRiskStatus` and snapshot fields only.

## File map

| File | Role |
|------|------|
| `src/components/ui/tooltip.tsx` | Portal + z-80 + bottom + collision |
| `src/main.tsx` | `TooltipProvider delayDuration={400}` |
| `src/lib/tooltipPolicy.test.ts` | **Create** — delay/z-index/side constants |
| `src/lib/tooltipPolicy.ts` | **Create** — shared tooltip constants |
| `src/components/layout/TopBar.tsx` | Two-row header; metrics + Now; no native `title=` |
| `src/components/layout/DestinationTabs.tsx` | No tooltips |
| `src/App.tsx` | Unmount `DeskStrip` and `AmbientOrbs` |
| `src/components/layout/DeskStrip.tsx` | Stop importing; file may remain unmounted |
| `src/index.css` | Flat ink, type scale, kill orbs/grain/serif display |
| `src/views/Dashboard.tsx` | v3 fill-height slip table + coverage + open book |
| `src/views/Review.tsx` | Drop `!max-w-[1720px]` |
| `src/views/Odds.tsx` | Fill remaining viewport, no magazine gutter |
| `index.html` | Drop Instrument Serif link if present |

---

### Task 1: Tooltip portal and delay

**Files:**
- Create: `src/lib/tooltipPolicy.ts`
- Create: `src/lib/tooltipPolicy.test.ts`
- Modify: `src/components/ui/tooltip.tsx`
- Modify: `src/main.tsx`

**Interfaces:**
- Consumes: Radix `@radix-ui/react-tooltip`
- Produces:
  - `export const TOOLTIP_DELAY_MS = 400`
  - `export const TOOLTIP_Z_CLASS = "z-[80]"`
  - `export const TOOLTIP_SIDE = "bottom" as const`
  - `export const TOOLTIP_COLLISION_PADDING = 8`
  - `TooltipContent` always wraps children in `TooltipPrimitive.Portal`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import {
  TOOLTIP_COLLISION_PADDING,
  TOOLTIP_DELAY_MS,
  TOOLTIP_SIDE,
  TOOLTIP_Z_CLASS,
} from "./tooltipPolicy";

describe("tooltipPolicy", () => {
  it("delays 400ms and opens below chrome", () => {
    expect(TOOLTIP_DELAY_MS).toBe(400);
    expect(TOOLTIP_SIDE).toBe("bottom");
    expect(TOOLTIP_COLLISION_PADDING).toBe(8);
    expect(TOOLTIP_Z_CLASS).toBe("z-[80]");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/tooltipPolicy.test.ts`
Expected: FAIL — `tooltipPolicy` module not found.

- [ ] **Step 3: Write constants + portal TooltipContent**

`src/lib/tooltipPolicy.ts`:

```ts
export const TOOLTIP_DELAY_MS = 400;
export const TOOLTIP_Z_CLASS = "z-[80]";
export const TOOLTIP_SIDE = "bottom" as const;
export const TOOLTIP_COLLISION_PADDING = 8;
```

`tooltip.tsx` — wrap content in Portal, default `side={TOOLTIP_SIDE}`, `sideOffset={TOOLTIP_COLLISION_PADDING}`, className includes `TOOLTIP_Z_CLASS` (replace `z-50`).

`main.tsx` — `delayDuration={TOOLTIP_DELAY_MS}` (import from `tooltipPolicy`).

- [ ] **Step 4: Run the tests**

Run: `npx vitest run src/lib/tooltipPolicy.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/tooltipPolicy.ts src/lib/tooltipPolicy.test.ts src/components/ui/tooltip.tsx src/main.tsx
git commit -m "fix(ui): portal tooltips below chrome at z-80"
```

---

### Task 2: Single two-row header; kill extra bars and fog

**Files:**
- Modify: `src/components/layout/TopBar.tsx`
- Modify: `src/components/layout/DestinationTabs.tsx`
- Modify: `src/App.tsx`
- Modify: `src/index.css`
- Modify: `index.html`
- Modify: `src/components/layout/AmbientOrbs.tsx` (export empty fragment or leave unused)
- Do not delete `DeskStrip.tsx` yet; stop rendering it

**Interfaces:**
- Consumes: `deriveRiskStatus(snapshot.risk, snapshot.bankroll, snapshot.phase)` → `{ equity, openRisk, remaining, canBet, todayPl }`
- Consumes: `nextActionToday({ canBet, remaining, pendingUnacked, coverageLoaded, coverageComplete, nUnfinished, placeRows, allPlaceAcked, fullCoverageEmpty })` → `{ title, detail, urgent }`
- Consumes: `parseCoverageLedger`, `isCoverageLedgerLoaded`, `parsePlaceTheseMd`, `allPlaceRowsAcked`, `isPendingResult` (same as current Dashboard)
- Produces: Header row 1: Brand + DestinationTabs + Equity (15px) + Open (15px, pending color) + Room (15px, `status.remaining`) + YES/NO pill + Refresh
- Produces: Header row 2: `Now` + `next.title` + `next.detail` (truncate) + `P/L {todayPl} · File {done|open|—} · Wave {wave}`
- Produces: Demo = 4px gold top hairline + 11px “DEMO” in header, not a full-width banner
- Produces: `App` does **not** render `<DeskStrip />` or `<AmbientOrbs />`

- [ ] **Step 1: Write a small header-copy test**

Create `src/lib/headerStatus.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { formatHeaderPl } from "./headerStatus";

describe("formatHeaderPl", () => {
  it("signs today P/L", () => {
    expect(formatHeaderPl(13)).toBe("+13.00");
    expect(formatHeaderPl(-10)).toBe("-10.00");
    expect(formatHeaderPl(null)).toBe("—");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/headerStatus.test.ts`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement `headerStatus.ts` + TopBar + flatten CSS**

`src/lib/headerStatus.ts`:

```ts
export function formatHeaderPl(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  const v = Number(n);
  const abs = Math.abs(v).toFixed(2);
  if (v > 0.005) return `+${abs}`;
  if (v < -0.005) return `-${abs}`;
  return abs;
}

export function fileDoneLabel(complete: boolean | null | undefined): string {
  if (complete === true) return "done";
  if (complete === false) return "open";
  return "—";
}
```

TopBar structure (no `title=` on buttons; tooltips only on Refresh / CLI / git, `side="bottom"`):

```tsx
<header className="z-20 shrink-0 overflow-visible border-b border-[#1c2230] bg-[#0b0e14]">
  {demo && <div className="h-[4px] bg-primary" />}
  <div className="flex h-9 items-center gap-3 px-3">
    {/* BrandMark compact — Outfit, not serif */}
    <DestinationTabs />
    <div className="ml-auto flex items-baseline gap-4 text-[15px] tabular-nums">
      <span>{formatNokPlain(status.equity)}</span>
      <span className="text-pending">{formatNokPlain(status.openRisk)} open</span>
      <span>{formatNokPlain(status.remaining)} room</span>
      <span className={canBet ? "rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground" : "rounded-full border border-loss/50 px-2 py-0.5 text-[11px] text-loss"}>
        {canBet ? "YES" : "NO"}
      </span>
    </div>
    {/* Refresh button */}
  </div>
  {snapshot && (
    <div className="flex h-7 items-center gap-2 border-t border-[#1c2230] px-3 text-[13px]">
      <span className="text-[11px] uppercase tracking-widest text-primary">Now</span>
      <span className="font-semibold truncate">{next.title}</span>
      <span className="text-muted-foreground truncate hidden md:inline">{next.detail}</span>
      <span className="ml-auto font-mono text-[12px] text-muted-foreground">
        P/L {formatHeaderPl(status.todayPl)} · File {fileDoneLabel(ledger.coverage_complete)} · Wave {ledger.wave ?? "—"}
      </span>
      {demo && <span className="text-[11px] text-primary">DEMO</span>}
    </div>
  )}
</header>
```

`App.tsx`: remove `<AmbientOrbs />` and `{view !== "settings" && <DeskStrip />}`.

`index.css`:
- `body` background: `#07090e` only (no radial gold/indigo).
- Delete or zero-out `.atmosphere-noise`, `.atmosphere-vignette`, `body::before` grid if it reads as fog.
- `.page-title` / `.metric-value` / `.metric-value-lg`: Outfit/mono, **max 15px in chrome**; do not use `font-display` Instrument Serif.
- `index.html`: remove `Instrument+Serif` from the Google Fonts href; keep Outfit + IBM Plex Mono.

`BrandMark`: wordmark in Outfit, not `font-display`.

`DestinationTabs`: no `<Tooltip>` wrappers.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/headerStatus.test.ts src/lib/tooltipPolicy.test.ts`
Expected: PASS.

Run: `npx tsc --noEmit`
Expected: PASS.

Manual: hover Refresh — tip appears **below** header, not under it.

- [ ] **Step 5: Commit**

```bash
git add src/lib/headerStatus.ts src/lib/headerStatus.test.ts src/components/layout/TopBar.tsx src/components/layout/DestinationTabs.tsx src/components/layout/BrandMark.tsx src/App.tsx src/index.css index.html
git commit -m "feat(ui): single two-row header; remove strip and orbs"
```

---

### Task 3: Today v3 board (fill height)

**Files:**
- Modify: `src/views/Dashboard.tsx`
- Modify: `src/App.tsx` (Today remains `fullBleed`: `h-full min-h-0 flex flex-col`)

**Interfaces:**
- Consumes: existing `placeCards`, `pending`, `ledger`, `emptySlip`, `onPlaceAck`, `onAbandon` in Dashboard (do not change mutator law)
- Produces: Layout:

```
div.h-full.min-h-0.flex.flex-col
  div.flex-1.min-h-0.grid.grid-cols-1.xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]
    left: slip table, overflow-auto
    right: coverage chip row + open book list flex-1 overflow-auto
```

- Produces: Slip row height 28–32px. Columns: Match | Mkt (`c.selection` truncated) | Odds | EV% | Ack | Drop
- Produces: No page title “Today”. No `OpenRiskConcentration` chart block (chips + list only). Last desk-run = one line under coverage chips (`deskRun.startedAt` + `n_seats` if present), not `DeskRunTimeline` card stack
- Produces: Empty slip = compact inline `emptySlip.title` + one button, not a large EmptyState card

- [ ] **Step 1: Add a layout-contract comment test for EV display**

Existing `placeThese` / `emptySlip` tests stay. Add `src/lib/slipRow.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { formatSlipEvPct } from "./slipRow";

describe("formatSlipEvPct", () => {
  it("formats EV as percent or em dash", () => {
    expect(formatSlipEvPct(0.0575)).toBe("+5.8%");
    expect(formatSlipEvPct(-0.02)).toBe("-2.0%");
    expect(formatSlipEvPct(null)).toBe("—");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/slipRow.test.ts`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement `slipRow.ts` and rewrite Dashboard JSX only**

```ts
export function formatSlipEvPct(ev: number | null | undefined): string {
  if (ev == null || !Number.isFinite(Number(ev))) return "—";
  const pct = Number(ev) * 100;
  const body = Math.abs(pct).toFixed(1) + "%";
  if (pct > 0.05) return `+${body}`;
  if (pct < -0.05) return `-${body}`;
  return body;
}
```

Dashboard root:

```tsx
<div className="h-full min-h-0 flex flex-col bg-[#07090e]">
  <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
    {/* left slip table */}
    {/* right coverage + open book */}
  </div>
</div>
```

Keep `onPlaceAck` / `onAbandon` bodies exactly as they are (single confirm + `skipConfirm: true`).

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/slipRow.test.ts src/lib/emptySlip.test.ts src/lib/placeThese.test.ts src/lib/nextAction.test.ts`
Expected: PASS.

Run: `npx tsc --noEmit`
Expected: PASS.

Manual: resize window — panes fill; one slip row does not leave a pit; open book lists all demo/live tickets in the right pane.

- [ ] **Step 5: Commit**

```bash
git add src/lib/slipRow.ts src/lib/slipRow.test.ts src/views/Dashboard.tsx src/App.tsx
git commit -m "feat(today): fill-height slip table and open book"
```

---

### Task 4: Book / Odds / Review fill the same frame

**Files:**
- Modify: `src/views/Review.tsx` (root `page-shell !max-w-[1720px]` → `h-full min-h-0 flex flex-col`)
- Modify: `src/views/Odds.tsx` (ensure `h-full min-h-0`, no outer max-width)
- Modify: `src/views/BetsExplorer.tsx` (already fullBleed; remove leftover large horizontal padding / max-width if any)
- Modify: `src/views/Performance.tsx` / `Families.tsx` only if they wrap in `page-shell !max-w-[…]`

**Interfaces:**
- Consumes: same `fullBleed` flag in `App.tsx` for `dashboard` | `bets` | `odds` | review views
- Produces: `App.tsx` `fullBleed` is true for `dashboard`, `bets`, `odds`, and `isReviewView(view)` so Review also gets `h-full` and `p-3` not `p-8`

- [ ] **Step 1: Extend fullBleed in App**

```tsx
const fullBleed =
  view === "bets" ||
  view === "odds" ||
  view === "dashboard" ||
  isReviewView(view);
```

Padding: `fullBleed ? "h-full min-h-0 p-2 flex flex-col" : "p-4"` (Settings can keep p-4).

- [ ] **Step 2: Strip max-width on Review root**

Change `Review.tsx` outer div from `page-shell !max-w-[1720px] !space-y-4` to `h-full min-h-0 flex flex-col gap-3`.

Odds: keep the existing split; ensure parent is `h-full min-h-0 flex flex-col`.

- [ ] **Step 3: Typecheck + existing tests**

Run: `npx tsc --noEmit`
Expected: PASS.

Run: `npx vitest run`
Expected: existing suite green (no new failures).

- [ ] **Step 4: Visual verify**

- Hover Refresh / git: tooltip below header, never under bar.
- No Instrument Serif; no orbs.
- Today fills window; header ≤ two rows.
- Book and Review have no empty side gutters.

- [ ] **Step 5: Commit**

```bash
git add src/App.tsx src/views/Review.tsx src/views/Odds.tsx src/views/BetsExplorer.tsx
git commit -m "fix(ui): fill-height Book Odds Review under one frame"
```

---

## Spec coverage (self-review)

| Spec § | Task |
|--------|------|
| §3 One chrome band; delete DeskStrip; demo hairline | Task 2 |
| §4 Today fill-height 60/40 table | Task 3 |
| §5 Type scale; no serif | Task 2 |
| §6 Flat ink; no orbs; gold = action | Task 2 |
| §7 Tooltip portal / z-80 / delay 400 / no dest tips | Task 1 + Task 2 |
| §8 Mutations unchanged | Task 3 keeps handlers |
| §9.4 Book/Odds/Review gutters | Task 4 |
| §10 Verify hovers, resize, type, background | Task 4 Step 4 |

No TBD. `nextActionToday` / `deriveRiskStatus` names match existing modules.
