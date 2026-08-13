use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResult {
    pub ok: bool,
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
    pub command: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GitStatus {
    pub is_repo: bool,
    pub branch: String,
    pub dirty: bool,
    pub ahead: i32,
    pub behind: i32,
    pub remote: String,
    pub last_commit: String,
    pub last_commit_msg: String,
    pub summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub size: u64,
    pub modified: Option<String>,
    pub is_dir: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SnapshotMeta {
    pub repo_root: String,
    pub valid: bool,
    pub reasons: Vec<String>,
    pub bets_path: String,
    pub bets_mtime: Option<String>,
    pub state_mtime: Option<String>,
    pub loaded_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackerSnapshot {
    pub meta: SnapshotMeta,
    /// export | engine | unknown
    #[serde(default)]
    pub host_kind: String,
    pub bankroll: Value,
    pub phase: Value,
    pub risk: Value,
    pub status_md: String,
    pub config_raw: String,
    pub bets_csv: String,
    pub edges: Vec<Value>,
    pub decisions: Vec<Value>,
    pub evidence_links: Vec<Value>,
    pub calibration: Vec<Value>,
    pub learning: Value,
    pub learning_history: Vec<Value>,
    /// Pending accept/reject proposals from settlement review
    #[serde(default)]
    pub learning_proposals: Value,
    pub edges_summary_md: String,
    pub phase_plan_md: String,
    pub bankroll_plan_md: String,
    pub evidence: Vec<FileEntry>,
    pub inbox: Vec<FileEntry>,
    pub outbox: Vec<FileEntry>,
    pub place_these: String,
    /// Latest coverage ledger JSON (pointer or newest outbox file)
    #[serde(default)]
    pub coverage_ledger: Value,
    #[serde(default)]
    pub coverage_ledger_path: Option<String>,
    /// Newest outbox/board_coverage_*.json
    #[serde(default)]
    pub board_coverage: Value,
    #[serde(default)]
    pub board_coverage_path: Option<String>,
    /// Today's Oslo DESK_RUN_YYYY-MM-DD.md
    #[serde(default)]
    pub desk_run_md: String,
    #[serde(default)]
    pub desk_run_md_path: Option<String>,
    /// Collection window when present on the chosen odds file
    #[serde(default)]
    pub odds_window: Value,
    pub git: GitStatus,
    /// Raw JSON array from artifacts/odds_structured.json (or data/odds/latest.json)
    #[serde(default)]
    pub odds_structured_json: String,
    #[serde(default)]
    pub odds_collected_at: Option<String>,
    #[serde(default)]
    pub odds_source_path: Option<String>,
    /// capital_v2 segments (secure, freeze, day/week snapshots, transfers)
    #[serde(default)]
    pub capital_segments: Value,
    /// Append-only stake decision audit lines
    #[serde(default)]
    pub stake_decisions: Vec<Value>,
    /// ControlSignals JSONL (temp_gate_raise + revokes)
    #[serde(default)]
    pub control_signals: Vec<Value>,
    /// Settlement reviews JSONL (process_error labels, packets)
    #[serde(default)]
    pub settlement_reviews: Vec<Value>,
    /// Research Coverage Health (`data/state/coverage_health.json`)
    #[serde(default)]
    pub coverage_health: Value,
    /// Deep queue composition SSOT (`data/state/deep_queue.json`, D17)
    #[serde(default)]
    pub deep_queue: Value,
    /// Reasoning chains SSOT (`data/state/reasoning_chains.jsonl`)
    #[serde(default)]
    pub reasoning_chains: Vec<Value>,
    /// Desk-run progress (`data/state/desk_run_events.jsonl`, Phase F)
    #[serde(default)]
    pub desk_run_events: Vec<Value>,
    /// Portfolio Monte Carlo SSOT (`data/state/simulator_last.json`, portfolio_sim_v1)
    #[serde(default)]
    pub simulator: Value,
    /// Match-level Dixon–Coles + secondary markets (`data/state/match_sim_last.json`, match_sim_v2)
    #[serde(default)]
    pub match_sim: Value,
}
