use super::git;
use super::models::*;
use super::paths;
use crate::error::{AppError, AppResult};
use chrono::{DateTime, Datelike, Utc};
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

fn mtime_iso(path: &Path) -> Option<String> {
    let meta = fs::metadata(path).ok()?;
    let modified = meta.modified().ok()?;
    let dt: DateTime<Utc> = modified.into();
    Some(dt.to_rfc3339())
}

fn read_text(path: &Path) -> String {
    fs::read_to_string(path).unwrap_or_default()
}

fn read_json_value(path: &Path) -> Value {
    match fs::read_to_string(path) {
        Ok(s) => serde_json::from_str(&s).unwrap_or(json!({})),
        Err(_) => json!({}),
    }
}

fn list_files(dir: &Path, extensions: Option<&[&str]>) -> Vec<FileEntry> {
    let mut out = Vec::new();
    let Ok(rd) = fs::read_dir(dir) else {
        return out;
    };
    for entry in rd.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let is_dir = path.is_dir();
        if let Some(exts) = extensions {
            if !is_dir {
                let ext = path
                    .extension()
                    .and_then(|e| e.to_str())
                    .unwrap_or("")
                    .to_lowercase();
                if !exts.iter().any(|e| e.eq_ignore_ascii_case(&ext)) {
                    continue;
                }
            }
        }
        let size = fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        out.push(FileEntry {
            name,
            path: path.to_string_lossy().to_string(),
            size,
            modified: mtime_iso(&path),
            is_dir,
        });
    }
    out.sort_by(|a, b| b.modified.cmp(&a.modified));
    out
}

fn parse_jsonl(path: &Path) -> Vec<Value> {
    let text = read_text(path);
    text.lines()
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| serde_json::from_str(l).ok())
        .collect()
}

fn file_mtime(path: &Path) -> Option<SystemTime> {
    fs::metadata(path).ok().and_then(|m| m.modified().ok())
}

fn newest_file_with_prefix(dir: &Path, prefix: &str, suffix: &str) -> Option<PathBuf> {
    let rd = fs::read_dir(dir).ok()?;
    let mut best: Option<(SystemTime, PathBuf)> = None;
    for entry in rd.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.starts_with(prefix) || !name.ends_with(suffix) {
            continue;
        }
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(mt) = file_mtime(&path) else {
            continue;
        };
        if best.as_ref().map(|(t, _)| mt > *t).unwrap_or(true) {
            best = Some((mt, path));
        }
    }
    best.map(|(_, p)| p)
}

fn resolve_ledger_pointer(root: &Path, raw: &str) -> Option<PathBuf> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    match paths::resolve_under_root(root, trimmed) {
        Ok(p) if p.is_file() => Some(p),
        _ => None,
    }
}

/// Pointer `data/state/coverage_last.json` if valid, else newest outbox ledger.
pub fn pick_coverage_ledger_path(root: &Path) -> Option<PathBuf> {
    let pointer = paths::coverage_last_json(root);
    if pointer.is_file() {
        let v = read_json_value(&pointer);
        if let Some(p) = v.get("path").and_then(|x| x.as_str()) {
            if let Some(resolved) = resolve_ledger_pointer(root, p) {
                return Some(resolved);
            }
        }
    }
    newest_file_with_prefix(&paths::outbox_dir(root), "coverage_ledger_", ".json")
}

pub fn pick_board_coverage_path(root: &Path) -> Option<PathBuf> {
    newest_file_with_prefix(&paths::outbox_dir(root), "board_coverage_", ".json")
}

pub fn pick_latest_collection_path(root: &Path) -> Option<PathBuf> {
    newest_file_with_prefix(&paths::odds_collections_dir(root), "collection_", ".json")
}

fn last_sunday_of_month(year: i32, month: u32) -> chrono::NaiveDate {
    let first_next = if month == 12 {
        chrono::NaiveDate::from_ymd_opt(year + 1, 1, 1)
    } else {
        chrono::NaiveDate::from_ymd_opt(year, month + 1, 1)
    }
    .unwrap_or_else(|| chrono::NaiveDate::from_ymd_opt(year, 1, 1).unwrap());
    let last = first_next.pred_opt().unwrap_or(first_next);
    let wd = last.weekday().num_days_from_sunday();
    last - chrono::Duration::days(wd as i64)
}

/// Europe/Oslo: last Sunday of March 01:00 UTC → +2; last Sunday of October 01:00 UTC → +1.
pub fn oslo_offset_secs_at(utc: DateTime<Utc>) -> i32 {
    let y = utc.year();
    let start = last_sunday_of_month(y, 3)
        .and_hms_opt(1, 0, 0)
        .unwrap()
        .and_utc();
    let end = last_sunday_of_month(y, 10)
        .and_hms_opt(1, 0, 0)
        .unwrap()
        .and_utc();
    if utc >= start && utc < end {
        2 * 3600
    } else {
        3600
    }
}

fn oslo_ymd() -> String {
    oslo_ymd_at(Utc::now())
}

pub fn oslo_ymd_at(utc: DateTime<Utc>) -> String {
    let secs = oslo_offset_secs_at(utc);
    let tz =
        chrono::FixedOffset::east_opt(secs).unwrap_or(chrono::FixedOffset::east_opt(0).unwrap());
    utc.with_timezone(&tz).format("%Y-%m-%d").to_string()
}

pub fn pick_desk_run_md_path(root: &Path) -> Option<PathBuf> {
    let today = oslo_ymd();
    let named = paths::outbox_dir(root).join(format!("DESK_RUN_{today}.md"));
    if named.is_file() {
        return Some(named);
    }
    None
}

fn has_export_desk(root: &Path) -> bool {
    paths::coverage_last_json(root).is_file()
        || paths::desk_run_events_jsonl(root).is_file()
        || paths::classic_bet_log(root).is_file()
        || newest_file_with_prefix(&paths::outbox_dir(root), "coverage_ledger_", ".json").is_some()
}

/// export if run_nt.py exists; engine only with nt/ and no export desk.
pub fn detect_host_kind(root: &Path) -> String {
    if paths::run_nt_py(root).is_file() {
        return "export".into();
    }
    let has_nt = root.join("nt").is_dir();
    if has_nt && !has_export_desk(root) {
        return "engine".into();
    }
    "unknown".into()
}

fn odds_window_from_json(text: &str) -> Value {
    let Ok(v) = serde_json::from_str::<Value>(text) else {
        return json!({});
    };
    let obj = match v.as_object() {
        Some(o) => o,
        None => return json!({}),
    };
    let from = obj
        .get("window_from")
        .or_else(|| obj.get("from"))
        .cloned()
        .unwrap_or(Value::Null);
    let to = obj
        .get("window_to")
        .or_else(|| obj.get("to"))
        .cloned()
        .unwrap_or(Value::Null);
    let live = obj.get("live").cloned().unwrap_or(Value::Null);
    let day = obj.get("day").cloned().unwrap_or(Value::Null);
    if from.is_null() && to.is_null() && live.is_null() && day.is_null() {
        return json!({});
    }
    json!({ "from": from, "to": to, "live": live, "day": day })
}

fn push_fingerprint(parts: &mut Vec<String>, path: &Path) {
    if let Ok(meta) = fs::metadata(path) {
        let modified = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(SystemTime::UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or(0);
        parts.push(format!("{}:{}:{}", path.display(), meta.len(), modified));
    }
}

pub fn load_snapshot(root: &Path) -> AppResult<TrackerSnapshot> {
    let mut reasons = Vec::new();
    let valid = paths::looks_like_nt_repo(root);
    if !valid {
        reasons.push(
            "Folder does not look like an nt-betting-export root (need config.yaml + data/)".into(),
        );
    }

    let bets = paths::bets_csv(root);
    if !bets.is_file() {
        reasons.push("data/bets.csv not found".into());
    }

    let edges_path = paths::edges_jsonl(root);
    let evidence = list_files(&paths::evidence_dir(root), Some(&["json"]));
    let inbox = list_files(&paths::inbox_dir(root), None);
    let outbox = list_files(&paths::outbox_dir(root), None);

    let loaded_at = Utc::now().to_rfc3339();
    let git = git::status(root);

    // Prefer the *newer* of data/odds/latest.json vs artifacts/odds_structured.json
    // (CLI collector used to update only artifacts — stale latest.json made the UI show yesterday.)
    let odds_latest = paths::odds_latest_json(root);
    let odds_art = paths::odds_structured_json(root);
    let pick_odds = |a: &std::path::Path, b: &std::path::Path| -> Option<std::path::PathBuf> {
        let am = a.metadata().ok().and_then(|m| m.modified().ok());
        let bm = b.metadata().ok().and_then(|m| m.modified().ok());
        match (a.is_file(), b.is_file(), am, bm) {
            (true, true, Some(ta), Some(tb)) => {
                if ta >= tb {
                    Some(a.to_path_buf())
                } else {
                    Some(b.to_path_buf())
                }
            }
            (true, _, _, _) => Some(a.to_path_buf()),
            (_, true, _, _) => Some(b.to_path_buf()),
            _ => None,
        }
    };
    let odds_chosen = pick_odds(&odds_latest, &odds_art);
    let collection = pick_latest_collection_path(root);
    let odds_file = match (odds_chosen.as_ref(), collection.as_ref()) {
        (Some(a), Some(c)) => {
            let am = file_mtime(a);
            let cm = file_mtime(c);
            match (am, cm) {
                (Some(ta), Some(tb)) if tb > ta => Some(c.clone()),
                _ => Some(a.clone()),
            }
        }
        (Some(a), None) => Some(a.clone()),
        (None, Some(c)) => Some(c.clone()),
        _ => None,
    };
    let (odds_path, odds_json, odds_mtime) = if let Some(p) = odds_file {
        (
            Some(p.to_string_lossy().to_string()),
            read_text(&p),
            mtime_iso(&p),
        )
    } else {
        (None, String::new(), None)
    };
    let odds_window = odds_window_from_json(&odds_json);

    let host_kind = detect_host_kind(root);
    let coverage_ledger_path = pick_coverage_ledger_path(root);
    let coverage_ledger = coverage_ledger_path
        .as_ref()
        .map(|p| read_json_value(p))
        .unwrap_or_else(|| json!({}));
    let board_coverage_path = pick_board_coverage_path(root);
    let board_coverage = board_coverage_path
        .as_ref()
        .map(|p| read_json_value(p))
        .unwrap_or_else(|| json!({}));
    let desk_run_md_path = pick_desk_run_md_path(root);
    let desk_run_md = desk_run_md_path
        .as_ref()
        .map(|p| read_text(p))
        .unwrap_or_default();

    Ok(TrackerSnapshot {
        meta: SnapshotMeta {
            repo_root: root.to_string_lossy().to_string(),
            valid,
            reasons,
            bets_path: bets.to_string_lossy().to_string(),
            bets_mtime: mtime_iso(&bets),
            state_mtime: mtime_iso(&paths::bankroll_json(root)),
            loaded_at,
        },
        host_kind,
        bankroll: read_json_value(&paths::bankroll_json(root)),
        phase: read_json_value(&paths::phase_json(root)),
        risk: read_json_value(&paths::risk_json(root)),
        status_md: read_text(&paths::status_md(root)),
        config_raw: read_text(&paths::config_yaml(root)),
        bets_csv: read_text(&bets),
        edges: parse_jsonl(&edges_path),
        decisions: parse_jsonl(&paths::decisions_jsonl(root)),
        evidence_links: parse_jsonl(&paths::evidence_links_jsonl(root)),
        calibration: parse_jsonl(&paths::calibration_jsonl(root)),
        learning: read_json_value(&paths::learning_json(root)),
        learning_history: parse_jsonl(&paths::learning_history_jsonl(root)),
        learning_proposals: read_json_value(&paths::learning_proposals_json(root)),
        edges_summary_md: read_text(&paths::edges_summary_md(root)),
        phase_plan_md: read_text(&paths::phase_plan_md(root)),
        bankroll_plan_md: read_text(&paths::bankroll_plan_md(root)),
        evidence,
        inbox,
        outbox,
        place_these: read_text(&paths::place_these(root)),
        coverage_ledger,
        coverage_ledger_path: coverage_ledger_path.map(|p| p.to_string_lossy().to_string()),
        board_coverage,
        board_coverage_path: board_coverage_path.map(|p| p.to_string_lossy().to_string()),
        desk_run_md,
        desk_run_md_path: desk_run_md_path.map(|p| p.to_string_lossy().to_string()),
        odds_window,
        git,
        odds_structured_json: odds_json,
        odds_collected_at: odds_mtime,
        odds_source_path: odds_path,
        capital_segments: read_json_value(&paths::capital_segments_json(root)),
        stake_decisions: parse_jsonl(&paths::stake_decisions_jsonl(root)),
        control_signals: parse_jsonl(&paths::control_signals_jsonl(root)),
        settlement_reviews: parse_jsonl(&paths::settlement_reviews_jsonl(root)),
        coverage_health: read_json_value(&paths::coverage_health_json(root)),
        deep_queue: read_json_value(&paths::deep_queue_json(root)),
        reasoning_chains: parse_jsonl(&paths::reasoning_chains_jsonl(root)),
        desk_run_events: parse_jsonl(&paths::desk_run_events_jsonl(root)),
        simulator: read_json_value(&paths::simulator_last_json(root)),
        match_sim: read_json_value(&paths::match_sim_last_json(root)),
    })
}

pub fn read_file_text(path: &str) -> AppResult<String> {
    let p = PathBuf::from(path);
    if !p.is_file() {
        return Err(AppError::msg(format!("File not found: {path}")));
    }
    Ok(fs::read_to_string(p)?)
}

pub fn write_file_text(path: &str, content: &str) -> AppResult<()> {
    let p = PathBuf::from(path);
    if let Some(parent) = p.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(p, content)?;
    Ok(())
}

pub fn data_fingerprint(root: &Path) -> String {
    let mut parts = Vec::new();
    for p in [
        paths::bets_csv(root),
        paths::bankroll_json(root),
        paths::phase_json(root),
        paths::risk_json(root),
        paths::status_md(root),
        paths::edges_jsonl(root),
        paths::decisions_jsonl(root),
        paths::evidence_links_jsonl(root),
        paths::calibration_jsonl(root),
        paths::learning_json(root),
        paths::learning_history_jsonl(root),
        paths::learning_proposals_json(root),
        paths::place_these(root),
        paths::capital_segments_json(root),
        paths::stake_decisions_jsonl(root),
        paths::odds_structured_json(root),
        paths::odds_latest_json(root),
        paths::coverage_health_json(root),
        paths::coverage_last_json(root),
        paths::deep_queue_json(root),
        paths::control_signals_jsonl(root),
        paths::settlement_reviews_jsonl(root),
        paths::reasoning_chains_jsonl(root),
        paths::desk_run_events_jsonl(root),
        paths::simulator_last_json(root),
        paths::match_sim_last_json(root),
    ] {
        push_fingerprint(&mut parts, &p);
    }
    if let Some(p) = pick_coverage_ledger_path(root) {
        push_fingerprint(&mut parts, &p);
    }
    if let Some(p) = pick_board_coverage_path(root) {
        push_fingerprint(&mut parts, &p);
    }
    if let Some(p) = pick_latest_collection_path(root) {
        push_fingerprint(&mut parts, &p);
    }
    if let Some(p) = pick_desk_run_md_path(root) {
        push_fingerprint(&mut parts, &p);
    }
    parts.join("|")
}

#[cfg(test)]
mod host_and_ledger_tests {
    use super::*;
    use std::fs;

    fn tmp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("luminant_{}_{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn host_kind_export_when_run_nt_exists() {
        let dir = tmp("host_export");
        fs::write(dir.join("run_nt.py"), "print(1)\n").unwrap();
        fs::create_dir_all(dir.join("data")).unwrap();
        assert_eq!(detect_host_kind(&dir), "export");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn host_kind_engine_when_nt_package_only() {
        let dir = tmp("host_engine");
        fs::create_dir_all(dir.join("nt")).unwrap();
        assert_eq!(detect_host_kind(&dir), "engine");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn host_kind_unknown_without_signals() {
        let dir = tmp("host_unknown");
        fs::create_dir_all(dir.join("data")).unwrap();
        assert_eq!(detect_host_kind(&dir), "unknown");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn coverage_ledger_prefers_valid_pointer() {
        let dir = tmp("ledger_ptr");
        let outbox = dir.join("outbox");
        fs::create_dir_all(&outbox).unwrap();
        fs::create_dir_all(dir.join("data").join("state")).unwrap();
        let pointed = outbox.join("coverage_ledger_old.json");
        let newer = outbox.join("coverage_ledger_new.json");
        fs::write(&pointed, r#"{"coverage_complete":true}"#).unwrap();
        fs::write(&newer, r#"{"coverage_complete":false}"#).unwrap();
        let last = dir.join("data").join("state").join("coverage_last.json");
        fs::write(
            &last,
            format!(
                r#"{{"schema":"coverage_last_v1","path":{}}}"#,
                serde_json::to_string(&pointed).unwrap()
            ),
        )
        .unwrap();
        let picked = pick_coverage_ledger_path(&dir).unwrap();
        assert_eq!(picked.file_name().unwrap(), pointed.file_name().unwrap());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn coverage_ledger_falls_back_to_newest() {
        let dir = tmp("ledger_newest");
        let outbox = dir.join("outbox");
        fs::create_dir_all(&outbox).unwrap();
        let older = outbox.join("coverage_ledger_a.json");
        let newer = outbox.join("coverage_ledger_b.json");
        fs::write(&older, "{}").unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        fs::write(&newer, "{}").unwrap();
        let picked = pick_coverage_ledger_path(&dir).unwrap();
        assert_eq!(picked.file_name().unwrap(), newer.file_name().unwrap());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn coverage_ledger_ignores_pointer_outside_root() {
        let dir = tmp("ledger_escape");
        let outbox = dir.join("outbox");
        fs::create_dir_all(dir.join("data").join("state")).unwrap();
        fs::create_dir_all(&outbox).unwrap();
        let inside = outbox.join("coverage_ledger_ok.json");
        fs::write(&inside, r#"{"ok":true}"#).unwrap();
        let outside =
            std::env::temp_dir().join(format!("luminant_outside_{}.json", std::process::id()));
        fs::write(&outside, r#"{"escaped":true}"#).unwrap();
        fs::write(
            dir.join("data").join("state").join("coverage_last.json"),
            format!(r#"{{"path":{}}}"#, serde_json::to_string(&outside).unwrap()),
        )
        .unwrap();
        let picked = pick_coverage_ledger_path(&dir).unwrap();
        assert_eq!(picked.file_name().unwrap(), inside.file_name().unwrap());
        let _ = fs::remove_file(&outside);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn oslo_ymd_uses_winter_offset() {
        let utc = DateTime::parse_from_rfc3339("2026-01-15T23:30:00Z")
            .unwrap()
            .with_timezone(&Utc);
        assert_eq!(oslo_offset_secs_at(utc), 3600);
        assert_eq!(oslo_ymd_at(utc), "2026-01-16");
        let winter_late = DateTime::parse_from_rfc3339("2026-01-15T22:30:00Z")
            .unwrap()
            .with_timezone(&Utc);
        assert_eq!(oslo_ymd_at(winter_late), "2026-01-15");
    }

    #[test]
    fn oslo_ymd_uses_summer_offset() {
        let utc = DateTime::parse_from_rfc3339("2026-08-13T21:30:00Z")
            .unwrap()
            .with_timezone(&Utc);
        assert_eq!(oslo_offset_secs_at(utc), 2 * 3600);
        assert_eq!(oslo_ymd_at(utc), "2026-08-13");
    }
}
