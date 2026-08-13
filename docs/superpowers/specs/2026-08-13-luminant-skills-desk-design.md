# Design: LuminaNT Skills-Desk Rebuild (Day Shell)

| Field | Value |
|-------|-------|
| **Title** | LuminaNT day-shell rebuild for `/desk-run` + NT Betting Export |
| **Date** | 2026-08-13 |
| **Status** | Draft for operator review (design approved in conversation; this file is the written SSOT) |
| **Repo** | `LuminaNT` only |
| **Host** | `nt-betting-export` (classic `bet_log.csv` SSOT + `run_nt.py` bridge) |
| **Supersedes** | Phase 2 “Approach 3” deferred in `2026-08-06-luminant-decision-clarity-design.md` |
| **Does not replace** | Phase 1 family/explore analytics — those stay under Review |

---

## 1. Context

LuminaNT is a Tauri + React companion. The operator’s real desk is **`/desk-run` on `nt-betting-export`**: settle → learn → can_bet → collect → coverage ledger → research seats → desk-pipeline → auto-log `PLACE_THESE.md`. Skills author picks. Lumina displays, drills, and invokes CLI. It never invents bankroll, EV floors, or coverage percentages.

### Pain (2026-08-13 walkthrough)

| Area | Issue |
|------|--------|
| Navigation | Sidebar **and** top workspace tabs; **Desk nested under Desk** |
| Honesty | Engine-era chrome (Exploration regime, EV 2–4%, “Review shortlist”, Recommend-as-engine) on an export host that uses **phase 1B**, **EV > 0** floors, Wave U/L, coverage ledger |
| Empty slip | Success keyed off `coverage_health.shortlist_with_deep_n`, not desk-run `coverage_complete` / `full_coverage_empty` |
| Onboarding | Still says `nt-betting-tracker`, not the export hybrid |
| Visual | Brand gold used as **profit**, **action**, and **status** — P/L is hard to scan |
| Ops | Board → Ready → Recommend pipeline from the old engine day; desk-run already wrote PLACE_THESE |
| Loader | Reads `coverage_health.json` / `deep_queue.json`; does **not** treat `outbox/coverage_ledger_*.json` as SSOT |

### Product law (unchanged)

1. **Code is law** — `run_nt.py` + `safe_bet_log_edit.py` mutate; TS only displays and invokes.
2. **Skills / desk-run are the only pick author.** Ops must never look like a pick engine.
3. **Never auto-place on Norsk Tipping.**
4. **Empty slip is not success** unless the ledger says the file is finished (`coverage_complete`) and the pipeline is honestly empty (`full_coverage_empty` or `waveL_empty` after a real pass).
5. **No invented numbers** — remaining, can_bet, phase, coverage counts, EV come from files the export host already writes.

---

## 2. Goals and non-goals

### Goals

1. Rebuild IA as a **day shell**: five destinations, one nav, no clone.
2. Make **Today** the `/desk-run` pulse: remaining, can_bet, coverage, waves, last-run timeline, PLACE_THESE + place-ack, open blotter.
3. Align empty-slip, labels, and onboarding with **export + desk-run**, not FEH shortlist.
4. Restyle: gold = action/brand only; profit and loss get independent colors; terminal density.
5. Host-aware chrome: hide engine-only widgets when those files are absent or stale on the export root.
6. Mutations stay confirm-gated CLI: `place-ack`, `abandon`, `settle`, `refresh`. No `append_pending` from the UI.

### Non-goals

- Spawning research seats or running `/desk-run` inside Lumina.
- Auto-place on NT or rewriting `bet_log.csv` from TypeScript.
- Inventing coverage %, family parks, or TODAY DISCIPLINE EV floors.
- Dual-shell “full engine app” vs “export app” (export-first; engine widgets appear only when data is real).
- iOS NT Desk / Flet desktop / mobile-view HTML restyle (other repos).
- Framework migration.

---

## 3. Information architecture

### Destinations (exactly five)

| Place | Role | Replaces |
|-------|------|----------|
| **Today** | Desk-run pulse + mutators + open blotter | `dashboard` + most of `workflow` + place-ack queue |
| **Book** | Full ledger + case files | `bets` |
| **Odds** | This-run collection / latest structured board | `odds` (promoted; not a Book tab) |
| **Review** | Performance, families, calibration, learnings, evidence | `performance` + `families` + `calibration` + `learnings` + `evidence` + `simulator` |
| **Settings** | Tracker root, Python, demo, Agent toggle | `settings` |

### Navigation

- **One** primary nav: top destination tabs (`Today 1` · `Book 2` · `Odds 3` · `Review 4` · `Settings 0`).
- **No** left workspace tree. **No** nested “Desk → Desk”. **No** second WorkspaceTabs row.
- Optional **icon rail** is out of scope unless the operator asks later.
- Review has **in-page sub-tabs** (Performance · Families · Calibration · Learnings · Evidence · Sim). Default = Performance.
- Keyboard: `1` Today, `2` Book, `3` Odds, `4` Review, `0` Settings, `Ctrl/Cmd+R` refresh snapshot (`run_nt.py refresh` when live + not demo). Command palette (`Ctrl+K`) lists destinations + pending place-ack ids.

### Host detection (`host_kind`)

Loader sets `snapshot.host_kind`:

| Value | When |
|-------|------|
| `export` | `run_nt.py` exists and `nt-betting-tracker/bet_log.csv` exists (or `data/bets.csv` is the Lumina projection of classic log) |
| `engine` | `nt/` package present **and** no export-style `run_nt.py` desk-run events / coverage ledger |
| `unknown` | Folder valid enough to open, kind unclear |

**Rule:** treat the operator’s production root as `export`. Engine-only chips (regime Exploration, weekly explore 0/2, EV 2–4% min, capital Unfreeze, FEH composition bars, Recommend-as-picks) render **only** when the backing file exists **and** is not stale. Missing file = hide, never invent.

---

## 4. Visual system

### Tokens

Keep the deep navy void. Change **semantic roles**:

| Role | Token | Hex / note |
|------|--------|------------|
| Page | `--background` | `#070C16` / current void |
| Card | `--card` | `#12161F` (align with export “desk night” surface) |
| Text | `--foreground` / muted / dim | `#F3F5F9` / `#8B95A8` / `#5C6678` |
| **Brand / primary action** | `--primary` | `#C9A227` gold — **buttons, focus, Today tab, Can bet YES** |
| **Profit** | `--profit` | `#3DDC97` — **not gold** |
| **Loss** | `--loss` | `#FF6B7A` |
| **Pending / open risk** | `--pending` | `#F59E0B` amber |
| **Info** | `--indigo` | `#8B95FF` — ConfirmedPlaced secondary, refunded |
| Radius | `--radius` | `10px` default cards (was 0.9rem / 14px+); `6px` chips |
| Type | KPI numbers | Tabular, 600–700, no neon text-shadow |
| Grid / orbs | | Grid opacity ≤ 0.05; **remove AmbientOrbs** from the live shell |

Gold is **never** the profit color. Charts, KPI deltas, and Win badges use `--profit`. Destructive / Loss use `--loss`.

### Chrome

- Persistent **strip** (all destinations except Settings): Equity · Liquid · Open risk · Remaining · Phase · Can bet. One line. No regime / explore / MODE NORMAL on export.
- **Can bet** is a pill: YES gold, NO coral. Clicking does not override the engine.
- Density: one 8px rhythm; fewer 2xl rounded hero cards; section labels uppercase 11px muted tracking.
- Motion: respect `prefers-reduced-motion`; default transitions ≤ 150ms; no holo-border bloom on every card.

### Empty / error

Shared `EmptyState` with **kind**, never a trophy for process miss:

| Kind | Visual |
|------|--------|
| `honest_empty` | Neutral, “file finished — no ticket” |
| `process_miss` | Coral rail, “coverage unfinished” |
| `no_host` | Onboarding |
| `stale` | Amber banner + last-good time |
| `cli_failed` | Coral + last command + stderr excerpt |

---

## 5. Today (home)

Order, top to bottom. Nothing above the fold repeats strip numbers except **Next action**.

1. **Freshness** — snapshot `loaded_at`, last `run_nt.py refresh`, last desk-run `ts`. Stale if collection kick-off window has passed and no new collect, or fingerprint unchanged > 15 min while app focused (hint only).
2. **Next action** — one sentence from `nextActionFor` rewritten for export:
   - `can_bet=false` + remaining < 10 → “Daily room closed — settle or wait.”
   - Unacked Pending rows → “Place on NT, then place-ack (n).”
   - `coverage_complete=false` → “Desk-run file unfinished — n_unfinished=N.”
   - PLACE_THESE has rows, all acked → “Slip logged — waiting for results.”
   - `full_coverage_empty` → “Coverage complete, 0 survivors — not a failed night.”
   - Else “Clear to size new risk” **only** if can_bet and remaining ≥ 10.
3. **Coverage pulse** — from latest `outbox/coverage_ledger_*.json` (pointer `data/state/coverage_last.json` if present, else newest by mtime): `n_urgent` / `n_later` / `n_stale`, `coverage_complete`, `n_unfinished`, `wave`, `n_logged`, `n_survivors`, reject histogram (compact). **No** preferred-share / 55/25 bars.
4. **Last desk-run** — existing `DeskRunTimeline` from `desk_run_events.jsonl` (stages, n_seats). Link “open DESK_RUN.md” if `outbox/DESK_RUN_YYYY-MM-DD.md` exists.
5. **PLACE_THESE** — structured cards from `outbox/PLACE_THESE.md` (parser must read `bet_id`, match, selection, odds, stake, EV). Per card: **Place-ack** (confirm) · **Abandon** (confirm + reason). Empty state uses §8 taxonomy.
6. **Open blotter** — Pending + ConfirmedPlaced. Columns: match, selection, odds, stake, result, kickoff if known. Click → Book case file. Concentration chip (same-match, dog+HC) stays; drill filters Book.
7. **Today P/L** — one compact row: today realized (settlement-day Oslo), n settled today. Not a second equity hero.

**Not on Today:** Bankroll Plan rooms, Unfreeze, FEH shortlist, Recommend, Agent, full charts.

---

## 6. Book

- Virtualized table of `data/bets.csv` (Lumina projection of classic log).
- Filters: result (including ConfirmedPlaced / Abandoned), sport, family (`cat=` / canonical), explore, date (match/KO day default; settlement-day toggle).
- Forensic drill from Review/Today writes `filters.betIds` and shows a clearable trail chip.
- Case file: notes tokens (`p_model`, `EV`, `cat`, `sources=`), result, P/L, place-ack vs pending. No invented p_model.
- Abandoned is **not** open risk and **not** in performance samples (existing law).

---

## 7. Odds

- First-class destination.
- SSOT: newer of `data/odds/latest.json` and `artifacts/odds_structured.json`; if `data/odds/collections/collection_*.json` is newer, prefer the latest collection (this-run desk-run file).
- Show window (`from`/`to`/`live`), `n_events`, by_sport, mid-band family counts from `outbox/board_coverage_*.json` when present (`boardCoverage.ts` already parses this).
- Event list: sport, kickoff Oslo, match, mid-band n. Click expands markets. **Do not invent lines.**
- Stale badge if collection mtime is older than a newer desk-run collect, or KO window ended.
- No “analyze odds → recommend” CTA. Secondary: “Open coverage ledger” if ledger exists.

---

## 8. Review

In-page tabs. Keep Phase 1 family/explore work.

| Tab | Source | Notes |
|-----|--------|-------|
| Performance | settled bets | Equity / daily P/L / WR / ROI; **settlement-day Oslo default**; match-date toggle labeled |
| Families | `cat=` / sport / explore tokens | n, W–L, P/L, WR, ROI; click → Book. Sample < 8 = “monitor”, no promote/pause |
| Calibration | `calibration.jsonl` if present | Hide tab if file missing |
| Learnings | `learning.json` + edges | Mults display only; never apply a second stake law in UI |
| Evidence | `evidence/*.json` + seat JSON in outbox | Read-only packs |
| Sim | `simulator_last.json` / `match_sim_last.json` | Advisory; hide if missing. Never place from sim |

**Agent** is not a Review peer. Settings toggle only; default **off** on export.

---

## 9. Empty-slip taxonomy (replace `emptySlip.ts` gates)

Classify from **coverage ledger + PLACE_THESE**, not FEH `shortlist_with_deep_n`.

| Kind | When | Celebrate? |
|------|------|------------|
| `has_picks` | PLACE_THESE has ≥1 place row | n/a |
| `process_miss` | Empty **and** (`coverage_complete=false` **or** `n_unfinished>0` **or** wave2/rescan skipped when it should have run) | **No** |
| `coverage_unavailable` | Empty **and** no ledger on disk | **No** (fail closed) |
| `honest_empty` | Empty **and** `coverage_complete=true` **and** (`full_coverage_empty=true` **or** `n_survivors=0` after a finished pass) | **Yes** — copy: “file finished, 0 survivors” |
| `waveL_empty` | Empty this pulse after U logged and L completed empty | Neutral — “L empty after real pass”, not a failed night |

Remove `honest_no_edge` that requires `shortlist_with_deep_n ≥ 1`. Keep `coverage_health.json` as an **optional** chip if the file exists; it is **not** the empty-slip SSOT.

---

## 10. Mutations and CLI

All mutations go through existing `runNtCommand` → `python run_nt.py …` in the tracker root.

| UI control | Command | Confirm? |
|------------|---------|----------|
| Refresh | `refresh` | No |
| Place-ack | `place-ack --ids <id>[,…]` | Yes — “I placed this on NT” |
| Abandon | `abandon --ids <id> --reason <text>` | Yes — reason required |
| Settle (Ops drawer) | `settle` / `settle_from_results` path the export already supports | Yes |
| Unfreeze | `capital unfreeze …` | **Hidden on export** unless `risk.capital_v2_enabled===true` **and** freeze is actually set |

**Forbidden in UI:** `append_pending`, editing `bet_log.csv`, live `recommend` presented as picks, auto-place.

Ops **page** is removed. Today hosts place-ack/abandon. A **CLI drawer** (Today overflow or Settings) keeps status / validate / last stdout for debugging. Board / Ready / Recommend buttons are **removed** on `host_kind=export` (or relabeled “guidance only” and demoted below the fold if a full-engine host appears).

Demo mode: mutators disabled; banner “Demo — not live money”.

---

## 11. Data flow

```text
nt-betting-export/
  nt-betting-tracker/bet_log.csv     SSOT
  data/bets.csv                      Lumina projection (refresh)
  data/state/{bankroll,risk,phase,status,desk_run_events,coverage_last}.json
  data/odds/collections/collection_*.json
  outbox/PLACE_THESE.md
  outbox/DESK_RUN_YYYY-MM-DD.md
  outbox/coverage_ledger_*.json
  outbox/board_coverage_*.json
        │
        ▼
  Tauri load_snapshot (paths.rs + loader.rs)
        │
        ▼
  Zustand data-store → Today / Book / Odds / Review
```

### Loader additions (parse-on-read, no export-repo change required)

| Field | Source |
|-------|--------|
| `host_kind` | Heuristic in §3 |
| `coverage_ledger` | `data/state/coverage_last.json` path or newest `outbox/coverage_ledger_*.json` |
| `board_coverage` | Newest `outbox/board_coverage_*.json` |
| `place_these` | Existing `outbox/PLACE_THESE.md` — **parser must extract `bet_id`** |
| `desk_run_md` | `outbox/DESK_RUN_YYYY-MM-DD.md` for today Oslo |
| `desk_run_events` | Already loaded |

Fingerprint for auto-reload must include coverage ledger + PLACE_THESE + latest collection, not only `coverage_health.json`.

Onboarding copy: “Select your **nt-betting-export** root (folder with `config.yaml`, `run_nt.py`, and `data/`).”

---

## 12. Error handling

| Failure | UI |
|---------|----|
| Not a tracker root | Onboarding; do not invent demo numbers |
| Snapshot load partial | Show what loaded; banner lists missing files |
| CLI non-zero | Toast + CLI drawer stderr; do not flip ticket state locally |
| Place-ack id missing | Refuse; show which id is not open |
| Stale PLACE_THESE vs open book | Warn if markdown ids are not in Pending |
| Parser fail on PLACE_THESE | Raw markdown fallback (existing Slip pattern) |

---

## 13. Testing

| Layer | What |
|-------|------|
| Unit | New `emptySlip` table (ledger flags); PLACE_THESE `bet_id` parse; `host_kind`; coverage ledger pick-newest |
| Unit (keep) | Family performance, settlement-day, boardCoverage parse, deskRunEvents |
| Visual | Snap Today / Book / Odds / Review empty + with picks (extend `outbox-ui/snap.mjs`) |
| Manual | Point at live `nt-betting-export`; strip matches `run_nt.py refresh` remaining/can_bet; place-ack one Pending; abandon one; empty-slip copy when ledger complete vs unfinished |

Do **not** add UI tests that reimplement remaining-risk math.

---

## 14. Implementation shape (for the later plan)

Suggested PR cut (not this spec’s job to schedule in detail):

1. Tokens + strip + kill duplicate nav (five destinations).
2. Loader: `host_kind`, coverage ledger, fingerprint, PLACE_THESE bet_ids.
3. Today pulse + empty-slip rewrite + remove export Recommend/Board CTAs.
4. Odds promotion + Review sub-tabs.
5. Mutator confirms on Today; hide Unfreeze/regime on export.
6. Onboarding + demo-data + snaps.

Each PR must leave the app launchable (`npm run tauri:dev` / demo browser).

---

## 15. Spec self-review

| Check | Result |
|-------|--------|
| Placeholders | None. `host_kind=unknown` is an explicit third state, not TBD. |
| Consistency | Empty-slip SSOT is the **coverage ledger**, not `coverage_health`. Gold ≠ profit. Five destinations include Odds. |
| Scope | LuminaNT only. No iOS/Flet. No in-app desk-run. One host posture: export-first. |
| Ambiguity | “Newest ledger” = `coverage_last.json` pointer if valid, else max mtime `outbox/coverage_ledger_*.json`. Place-ack only for Result=`Pending`. |
| Standing law | Skills remain pick author; no append_pending from UI; no auto-place. |

---

## Related

| Doc | Role |
|-----|------|
| `docs/superpowers/specs/2026-08-06-luminant-decision-clarity-design.md` | Phase 1 (families, nav honesty) — still in force for Review |
| `docs/PROFESSIONAL_STANDARDS_CHECKLIST.md` | Update after implement: empty-slip table + capital_v2 “hide on export” |
| `nt-betting-export` `.grok/skills/desk-run/SKILL.md` | Operator day path this UI mirrors |
| `nt-betting-export` `docs/LUMINA_INTEGRATION.md` | Engine contracts Lumina must not reimplement |
