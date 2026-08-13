# Design: LuminaNT trading-floor UI (ground-up)

| Field | Value |
|-------|-------|
| **Title** | Quiet trading-floor shell — wow from command, not empty luxury |
| **Date** | 2026-08-13 |
| **Status** | Draft for operator review |
| **Repo** | `LuminaNT` only |
| **Companion** | Frame v3 + craft locked in session `win-1786630921` |
| **Supersedes (visual / chrome)** | Fat strip, status rail, Instrument Serif heroes, orbs/grain from the skills-desk visual pass |
| **Does not replace** | Skills-desk *workflow* law (destinations, ledger empty-slip, place-ack, `host_kind`, no `append_pending`) in `2026-08-13-luminant-skills-desk-design.md` |

---

## 1. First principles

LuminaNT is a **private money desk**. The first second must answer: *can I bet, what do I do now, what’s on the slip, what’s open.* If wow fights that, **command wins**.

Wow is **precision**: aligned numbers, one type scale, no stacked chrome, no fog, no bar covering hovers. Not a landing page. Not a magazine.

### What is broken now (operator)

| Symptom | Cause |
|---------|--------|
| Bar covers tooltips / hover | Tooltips render inside `z-10` chrome; native `title=` fights Radix; delay 0 |
| Layout nonsense | Nav + demo + fat strip + warning + status rail + page = five bands |
| Too big / too small | Display serif at ~40px next to empty slip void |
| Empty sides / bottom | `max-width` + stacked heroes; columns don’t fill viewport |
| Weird background | Gold/indigo orbs + grain + vignette |
| No overview | Status split across strip, rail, and buried cards |

---

## 2. Decisions (locked)

| Decision | Choice |
|----------|--------|
| First second | Both wow and command; **command wins** if they fight |
| Persistent chrome | **Thin frame** — one header, not a fat cockpit |
| Aesthetic | **Quiet trading floor** (Linear / night Bloomberg), not cinematic luxury, not product-site glass |
| Shape | **Single frame + one Today board** |
| Density | **v3**: Now-line **inside** the header; slip is a short table; columns **fill the window** |

---

## 3. Chrome (one band)

Always on every destination except a full-screen error/onboarding:

```
[Brand] [Today Book Odds Review Settings]     602.65   50 open   2 room   YES   [Refresh]
[Now] Place on NT, then place-ack (4)          P/L +13 · File done · Wave L
```

Rules:

- **Delete** `DeskStrip` as a second bar. Metrics live in the header.
- **Delete** the extra Today status rail (duplicate P/L / unfin / wave).
- Demo warning is a **4px gold hairline + 11px label in the header**, not a full-width banner.
- Partial-snapshot reasons are a one-line header note or toast, not a third bar.
- Header height: two rows, ~64–72px total. `overflow: visible`.
- Five destinations stay. Keyboard `1–4` / `0` unchanged.

---

## 4. Today (the board)

Today is a **height-filling flex grid** (`flex: 1; min-height: 0`). No `max-width`. No page title “Today”.

```
┌─────────────────────────────┬──────────────────┐
│ Slip (table)                │ Coverage chips   │
│ match · mkt · odds · EV ·Ack│ Open book list   │
│ rows ~28–32px               │ (fills leftover) │
└─────────────────────────────┴──────────────────┘
```

- Left ~60%: PLACE_THESE as a **dense table**. Empty slip uses the ledger taxonomy (honest_empty / process_miss) as a compact inline empty, not a huge card.
- Right ~40%: coverage chips (one row) + open book list filling remaining height. Last desk-run is a single compact line under coverage, not a third card stack.
- Lists **grow with rows** and scroll inside the pane. Never a void under one ticket.
- Book / Odds / Review use the **same header** and fill the remaining viewport the same way (no magazine gutter).

---

## 5. Type

**Outfit** (UI) + **IBM Plex Mono** (odds, ids, money). **Remove Instrument Serif** from the live shell.

| Role | Size | Weight |
|------|------|--------|
| Nav / body / table | 13px | 400–500 |
| Header metrics | 15px tabular | 500 |
| Section labels | 11px uppercase tracking | 500 |
| Next-action | 13–14px | 600 |
| **Forbidden** | ≥24px display numbers in chrome or empty states | |

---

## 6. Color and background

- Page: flat ink `#07090e`. **No AmbientOrbs, no grain overlay, no gold radial wash.**
- Hairlines: `#1c2230`. Panels one step up `#0d1118`.
- Gold `#C9A227`: active tab, YES, Ack, Refresh only.
- Profit `#3DDC97` · loss `#FF6B7A` · pending `#F59E0B`.
- Can-bet YES = gold pill. NO = coral outline, not a second fat bar.

---

## 7. Tooltips and hover

The “top bar showing over tooltips” bug is a **hard fix**:

1. Tooltip content **portals to `document.body`** (`TooltipPrimitive.Portal`).
2. `z-index: 80`. Header `z-index: 20`.
3. `side="bottom"`, collision padding ≥ 8. Never `side="top"` from header icons.
4. Delay **400ms**. Destinations have **no** tooltip.
5. Strip native `title=` from header controls so two tips don’t fight.
6. Header and chrome-bar: `overflow: visible`.

---

## 8. Mutations and data (unchanged law)

- Skills / `/desk-run` author picks. UI displays and invokes CLI.
- Place-ack / abandon stay on slip rows (Ack / Drop). Confirm once. No `append_pending`.
- Empty-slip SSOT remains the **coverage ledger**.
- Loader / `host_kind` / fingerprint from the skills-desk spec stay.

---

## 9. Implementation shape

1. Tooltip portal + z-index + delay (bugfix, safe first).
2. Merge strip + status rail into the two-row header; delete extra bars; flatten background; drop serif.
3. Today v3 board (fill height, table slip, chips + open book).
4. Book / Odds / Review: remove max-width gutters; inherit header.

Each step must leave `npm run tauri:dev` / demo launchable.

---

## 10. Testing / verify

- Hover Refresh / CLI / git: tooltip appears **below** the header, never clipped or under the bar.
- Resize window: Today columns fill; no empty pit under one slip row.
- Type: no chrome number > 15px.
- Background: no moving orbs.
- Live export folder: 5 open tickets visible in open book without scrolling the whole page first.
- Existing unit tests (emptySlip, placeThese, hostKind) stay green.

---

## 11. Spec self-review

| Check | Result |
|-------|--------|
| Placeholders | None |
| Consistency | One header; Now is inside it; gold ≠ profit; command wins |
| Scope | LuminaNT visual/chrome/Today only. No export-repo change. No in-app desk-run. |
| Ambiguity | Header metrics are Equity, Open, Room (remaining), Can bet. Coverage chips stay on Today right, not in the header. |

---

## Related

| Doc | Role |
|-----|------|
| `2026-08-13-luminant-skills-desk-design.md` | Workflow / destinations / ledger law — still in force |
| Companion `frame-today-v3.html` | Locked wireframe |
