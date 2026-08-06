# Design: LuminaNT Decision Quality + Bridge Clarity (Phase 1)

| Field | Value |
|-------|-------|
| **Title** | LuminaNT decision analytics + IA honesty for skills-bridge desk |
| **Date** | 2026-08-06 |
| **Status** | Approved for implementation planning |
| **Repos** | `LuminaNT` (UI primary); optional thin notes in `nt-betting-export` only if parse-on-read is insufficient |
| **Priorities** | **A** Decision quality · **C** App clarity/cleanup |
| **Phase 2** | Full skills-desk redesign (Approach 3) — separate design later |

---

## 1. Context

### Operator state

- Production desk is **skills-first** (`/desk-run` on `nt-betting-export`): classic `bet_log.csv` SSOT, bridge sync to Lumina snapshot.
- Sample is mature enough for learning: **~110+ settled**, equity ~600 NOK era, rich `cat=` / `explore=` notes tokens.
- LuminaNT (Tauri + React) already provides capital strip, Desk risk, Analyze charts, Ledger, Odds, Research shortlist, Ops CLI — validated via local demo walkthrough (Vite + headless Chromium, 2026-08-06).

### Pain observed

| Area | Issue |
|------|--------|
| Decision quality | No first-class **family / explore** performance from notes `cat=` / `explore=`; hard to see what works at n≥100 |
| Settlement windows | Period compare can show “Last 14d N=0” while the book has settles (day-axis / `updated_at` gaps) |
| Navigation | **Sidebar + top WorkspaceTabs** duplicate the same destinations |
| Bridge honesty | Ops **Recommend** reads like a pick engine; **Agent** sits peer to Shortlist; strip may show engine **EV 2–4%** as if it were place law |
| Coverage chrome | FEH deep-queue / composition bars when bridge data is stub or missing |

### Product non-goals (standing)

- Skills / desk-run remain the **only** pick author.
- UI **displays and drills**; bankroll math and mutations stay in Python / classic mutators (`run_nt.py`, `safe_bet_log_edit.py`).
- No invented coverage %, mults, or P/L.

---

## 2. Goals & non-goals

### Goals (Phase 1)

1. **Decision quality** — From settled tickets, answer which **families / sports / explore vs familiar** work, inside Lumina, with forensic drill to Ledger.
2. **Bridge honesty** — Labels and chrome match the export desk (EV>0 / explore ≥0.02 place bar; skills author PLACE_THESE).
3. **Clarity** — One primary nav path; demote dead or misleading controls; hide engine-only chrome when data is absent.
4. **Code is law** — Display + drill only; Refresh reloads snapshot; no dual-write bankroll from TS.

### Non-goals (Phase 1)

- Full **Approach 3** Day workspace / in-app desk-run orchestrator
- Board coverage file browser, desk-run timeline UI, `learn=` settle panel (Phase 2)
- Shortlist place-ack on every card (optional later; not required for A+C)
- Capital unfreeze / secure transfer engine parity
- Replacing `/desk-run` or research-seat spawn
- Auto settlement from sport APIs

### Success criteria

- **Analyze → Families**: table of family (and sport / explore dimensions) with n, W–L, stake, P/L, WR, ROI; click → Ledger filtered.
- Last-14d period window is **not** empty when Oslo settlement days exist in range.
- Recommend is not presented as the pick engine; Agent is not a default peer of Shortlist.
- No new dual-write of bankroll; tests cover family priority and period axis.

---

## 3. Phases

| Phase | Scope |
|-------|--------|
| **1 (this design)** | Family/explore panel · settlement-day fix · canonical families in filters · nav dedupe · Ops/strip/Agent honesty |
| **2 (later — Approach 3)** | Desk-run day strip · `board_coverage_*` viewer · `learn=` settle UI · deeper lifecycle CTAs · further FEH cleanup |

---

## 4. Architecture & data flow

### System posture (unchanged)

```text
classic bet_log.csv  →  sync / refresh  →  data/bets.csv + data/state/*
                                       →  Lumina snapshot (read-only UI)
skills / desk-run                          display + forensic drill only
```

Phase 1 is primarily **React analytics + IA**. Prefer **parse-on-read** from bet notes over forcing bridge schema changes. Only add export sync fields if parse-on-read is insufficient.

### Data sources

| Input | Role |
|-------|------|
| Snapshot bets (`data/bets.csv`) | Settled P/L, sport, odds, notes, dates |
| Notes `cat=`, `explore=zero\|thin`, `structure=`, `EV=`, `p_model=` | Skills labels (preferred) |
| `inferMarketFamily(selection, market_type)` (`lib/markets.ts`) | Fallback when `cat=` missing |
| `date` vs `updated_at` (Europe/Oslo) | Match day vs settlement day |
| Existing learnings / risk JSON | Unchanged mult tables and capital strip SSOT |

### Family key resolution (priority)

1. Parse `cat=` from notes when present and non-empty.
2. Else map existing `market_family` / `inferMarketFamily` to a **stable display family** via an explicit map (document in code):
   - e.g. HUB / Match result → **HUB** (or display “Match result (HUB)”)
   - TOTALS / Totals / Totals Over|Under → **TOTALS** (optionally keep O/U side as sub-key later)
   - Clean sheet / CS → **CS** where notes use CS
   - ExactSets, BB_TOTALS, TEAM_TOTALS, GamesTotal, etc. pass through when from `cat=`
3. Else **Other**.

### Explore key

| Source | Bucket |
|--------|--------|
| Notes `explore=zero` | zero |
| Notes `explore=thin` | thin |
| Else if family settled n &lt; 3 in **current aggregate** (derived) | thin *(label as derived)* |
| Else | familiar |

### Module sketch

| Piece | Responsibility |
|-------|----------------|
| `src/lib/notesTokens.ts` | `parseCat`, `parseExplore`, safe scans |
| `src/lib/familyPerformance.ts` | Aggregate scoped settled bets → rows (key, n, wins, losses, stake, pl, wr, roi, tag) |
| `src/lib/analytics.ts` | Harden period-compare + settlement day keys (align with PR12 helpers) |
| Analyze **Families** tab | UI table + chart + drill |
| Ledger filters | Canonical family grouping; optional explore chips |
| Layout / Ops / strip | Clarity only |

### Families data flow

```text
scoped bets (Full book | Filtered)
  → default: exclude Abandoned from performance KPIs
  → resolve family + explore per row
  → aggregate by dimension (family | sport | explore)
  → table / bar chart
  → click → drillForensic(bet_ids) → Ledger Filtered
```

### Settlement-day fix

- Default day axis: **settlement** = Europe/Oslo calendar day from `updated_at` (existing `betCalendarDay` intent).
- Period compare (last 14d / prior 14d) **must** use the same key as equity/daily P/L.
- If `updated_at` missing/unusable: fall back to match `date` + UI note *“settlement time missing — using match date”*.
- Pending / ConfirmedPlaced are **not** settled wins in period KPIs.
- Unit tests: fixture with Oslo-dated settles in last 14d → N &gt; 0.

### Explicit non-writes

- No edits to `bet_log.csv` / bankroll from these panels.
- No inventing `coverage_health` deep% or deep_queue composition.
- Phase 2 owns desk-run timeline + board_coverage browser.

---

## 5. UI / information architecture

### Navigation

- **Primary:** sidebar (workspaces + sub-views + keyboard digits).
- **Default:** do **not** render top `WorkspaceTabs` (or Settings toggle off by default: “Show top workspace tabs”).
- Page title / subtitle remains the context breadcrumb.

### Analyze tabs

```text
[ Performance ]  [ Calibration ]  [ Families ]
```

**Families panel**

1. Scope line — Full book / Filtered · settled n · open n  
2. Dimension toggle — **Family** | **Sport** | **Explore**  
3. Summary KPIs — P/L · ROI · WR · n (Abandoned excluded by default)  
4. Sortable table: Key · n · W–L · Stake · P/L · WR% · ROI% · Tag  
5. Click row → forensic Ledger  
6. Secondary bar chart P/L by key  
7. Empty / small-n honest empty states  

**Ledger (light)**

- Market filter prefers **canonical family** labels (group raw NT string duplicates).
- Optional chips: Explore / Familiar from notes.

### Research

| Tab | Phase 1 |
|-----|---------|
| Shortlist | Default; PLACE_THESE decision board |
| Learnings | Unchanged mult tables |
| Evidence | Unchanged |
| Agent | Demoted: Settings `agentEnabled` default **false** for new installs; if already true in stored settings, respect true; not a peer emphasis of Shortlist |

### Ops

| Change | Spec |
|--------|------|
| Grouping | Diagnostics (Board, Ready) → Guidance (**PLACE_THESE preview**) → Place lifecycle → Aux |
| Recommend label | **PLACE_THESE preview** — *zero ledger mutations · skills/desk-run author picks* |
| Copy | Keep `/desk-run` as primary author language |
| SettleDesk | Unchanged |

### Capital strip

- Keep equity / liquid / open / remaining / CAN BET / phase.
- Explore used/max: only when engine fields exist.
- **Do not** present EV 2–4% as place law on bridge; tooltip: *Engine regime band — skills place bar EV&gt;0 / explore ≥0.02*.
- Deep-queue composition bars: only if snapshot has real composition data; else hide + one-line bridge note.

### Desk home (optional)

- Link to **Analyze → Families** under next-action / process KPIs.
- No day-run strip (Phase 2).

### Visual

- Existing dark forensic desk; no new design system.

---

## 6. Error handling

| Case | Behavior |
|------|----------|
| Missing `cat=` | Fallback family inference |
| Abandoned | Out of core performance KPIs by default |
| No settled in scope | Empty state |
| Missing `updated_at` | Match date fallback + note |
| Empty period with data | Bug — fix axis, don’t accept silently |
| Missing deep_queue | Hide bars |
| Agent disabled | No Agent tab (or disabled entry) |
| Drill 0 ids | Toast; stay on Families |

---

## 7. Testing

| Layer | Coverage |
|-------|----------|
| Unit | Token parse; family priority; explore buckets; period window Oslo |
| Unit | Aggregates n / W–L / stake / P/L / WR / ROI |
| Unit | Abandoned excluded by default |
| Regression | Existing settlement-day / Performance tests |
| Manual | Demo Families + nav + Agent demotion |
| Manual | Live export root: `cat=` / explore= drill |

---

## 8. PR plan

| PR | Scope | Standalone value |
|----|--------|------------------|
| **PR-A** | `notesTokens` + `familyPerformance` + Analyze Families tab + forensic drill | Decision quality (A) |
| **PR-B** | Settlement-day / period-compare fix + Ledger family filter grouping | Analytics reliability (A) |
| **PR-C** | Hide top WorkspaceTabs; Agent demotion; Ops renames; strip explore honesty | Clarity (C) |

Suggested order: **A → B → C** (A and C may parallelize).

---

## 9. Phase 2 boundary (Approach 3 — later)

Out of this design; future doc when prioritized:

- Desk-run day timeline (`desk_run_events.jsonl` UI)
- Board coverage map browser (`outbox/board_coverage_*`)
- `learn=` settle classification panel
- Shortlist place-ack / abandon CTAs (if not done as micro-follow-up)
- Full Day workspace / broader FEH panel removal
- In-app desk-run runner

---

## 10. Risks

| Risk | Mitigation |
|------|------------|
| Family name mismatch (`HUB` vs Match result) | Explicit map + unit tests |
| Full book vs Filtered confusion | Always show scope line; clear forensic CTA |
| Strip honesty confuses capital users | Tooltip / conditional band only; never remove remaining/can_bet |

---

## 11. Related docs

- `LuminaNT/README.md` — feature matrix
- `LuminaNT/docs/PROFESSIONAL_STANDARDS_CHECKLIST.md`
- `nt-betting-export/docs/DESIGN_LUMINANT_FULL_INTEGRATION.md` — bridge fidelity
- `nt-betting-export/.grok/skills/desk-run/SKILL.md` — place bar / exploration mandate

---

## 12. Approval record

| Section | Status |
|---------|--------|
| 1 Goals / phases / non-goals | Approved (operator) |
| 2 Architecture & data flow | Approved |
| 3 UI / IA | Approved |
| 4 Errors, testing, PR split, Phase 2 | Approved |

**Next step after user review of this file:** invoke **writing-plans** for Phase 1 PR-A/B/C implementation plan — not implementation until plan is agreed.
