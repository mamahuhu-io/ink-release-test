//! Native destination capabilities and recoverable first-save publication.
use crate::document_drafts::{DraftContent, DraftSnapshot, DraftStore};
use crate::draft_attachments::{self as assets, Link};
use crate::draft_file_io as io;
use crate::draft_runtime::{editor_window, DraftSessions};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Default)]
pub(crate) struct DraftFiles(Mutex<State>);
#[derive(Default)]
struct State {
    plans: HashMap<(String, String), Plan>,
    bound: HashMap<(String, String), Bound>,
}
struct Plan {
    token: String,
    path: PathBuf,
    expected: Option<Vec<u8>>,
    revision: Option<u64>,
}
struct Bound {
    path: PathBuf,
    expected: Vec<u8>,
    revision: u64,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Prepared {
    pub token: String,
    pub path: String,
    pub replace: bool,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct SaveRequest {
    pub id: String,
    pub token: String,
    pub expected: u64,
    pub content: String,
    #[serde(default)]
    pub original: Option<String>,
}
#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Journal {
    path: PathBuf,
    revision: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    original: Option<String>,
}

fn key(window: &str, id: &str) -> (String, String) {
    (window.into(), id.into())
}
fn read_journal(draft: &Path) -> Result<Option<Journal>, String> {
    io::optional(&draft.join("save-target.json"))?
        .map(|bytes| serde_json::from_slice(&bytes).map_err(|e| e.to_string()))
        .transpose()
}

pub(crate) fn restore_pending_source(
    store: &DraftStore,
    sessions: &DraftSessions,
    window: &str,
    id: &str,
) -> Result<DraftSnapshot, String> {
    editor_window(window)?;
    sessions.with_lease(window, id, |lease| {
        store.transaction(lease, |draft, mut snapshot| {
            if let Some(journal) = read_journal(draft)? {
                if journal.revision == snapshot.revision {
                    if let Some(original) = journal.original {
                        snapshot.source.content = original;
                    }
                }
            }
            Ok(snapshot)
        })
    })
}
fn write_journal(
    draft: &Path,
    path: &Path,
    revision: u64,
    content: &str,
    original: Option<String>,
) -> Result<(), String> {
    io::write_private(&draft.join("save-source.md"), content.as_bytes())?;
    let json = serde_json::to_vec(&Journal {
        path: path.into(),
        revision,
        original,
    })
    .map_err(|e| e.to_string())?;
    io::write_private(&draft.join("save-target.json"), &json)
}
fn matches(path: &Path, expected: Option<&[u8]>) -> Result<(), String> {
    if io::optional(path)?.as_deref() == expected {
        Ok(())
    } else {
        Err("DRAFT_FILE_CHANGED".into())
    }
}
impl DraftFiles {
    pub fn prepare(
        &self,
        store: &DraftStore,
        sessions: &DraftSessions,
        window: &str,
        id: &str,
        path: PathBuf,
    ) -> Result<Prepared, String> {
        editor_window(window)?;
        let mut state = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        sessions.with_lease(window, id, |lease| {
            store.transaction(lease, |draft, _| {
                let expected = io::optional(&path)?;
                let resumed = resumes(draft, &path, expected.as_deref())?;
                if !resumed {
                    preserve_original(draft, &path, expected.as_deref())?;
                }
                let token = uuid::Uuid::new_v4().to_string();
                let prepared = Prepared {
                    token: token.clone(),
                    path: path.to_string_lossy().into_owned(),
                    replace: expected.is_some() && !resumed,
                };
                state.plans.insert(
                    key(window, id),
                    Plan {
                        token,
                        path,
                        expected,
                        revision: None,
                    },
                );
                Ok(prepared)
            })
        })
    }
    pub fn hint(
        &self,
        store: &DraftStore,
        sessions: &DraftSessions,
        window: &str,
        id: &str,
    ) -> Result<Option<String>, String> {
        sessions.with_lease(window, id, |lease| {
            store.transaction(lease, |draft, _| {
                Ok(read_journal(draft)?.map(|j| j.path.to_string_lossy().into_owned()))
            })
        })
    }
    pub fn is_bound(&self, window: &str, id: &str) -> Result<bool, String> {
        editor_window(window)?;
        Ok(self
            .0
            .lock()
            .map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?
            .bound
            .contains_key(&key(window, id)))
    }
    pub fn export(
        &self,
        store: &DraftStore,
        sessions: &DraftSessions,
        window: &str,
        id: &str,
        urls: &[String],
    ) -> Result<Vec<Link>, String> {
        editor_window(window)?;
        let state = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let path = destination(&state, window, id)?;
        let parent = path.parent().ok_or("DRAFT_INVALID_PARENT")?;
        if state.bound.contains_key(&key(window, id)) {
            return store.archive(id, |draft| assets::export(draft, parent, urls));
        }
        sessions.with_lease(window, id, |lease| {
            store.transaction(lease, |draft, _| assets::export(draft, parent, urls))
        })
    }
    pub fn commit(
        &self,
        store: &DraftStore,
        sessions: &DraftSessions,
        window: &str,
        request: SaveRequest,
    ) -> Result<(), String> {
        let SaveRequest {
            id,
            token,
            expected,
            content,
            original,
        } = request;
        let id = id.as_str();
        editor_window(window)?;
        let mut state = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let plan = state
            .plans
            .get_mut(&key(window, id))
            .ok_or("DRAFT_SAVE_REQUIRED")?;
        if plan.token != token {
            return Err("DRAFT_SAVE_EXPIRED".into());
        }
        sessions.with_lease(window, id, |lease| {
            store.transaction(lease, |draft, snapshot| {
                publish_plan(plan, draft, snapshot.revision, expected, content, original)
            })
        })
    }
    pub fn finish(
        &self,
        store: &DraftStore,
        sessions: &DraftSessions,
        window: &str,
        id: &str,
        token: &str,
        revision: u64,
    ) -> Result<crate::file_index::FileEntry, String> {
        editor_window(window)?;
        let mut state = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let plan = state
            .plans
            .get(&key(window, id))
            .ok_or("DRAFT_SAVE_REQUIRED")?;
        let bound = bound_plan(plan, token, revision)?;
        let entry = crate::file_index::read_file_entry(&plan.path)?;
        sessions.with_lease(window, id, |lease| {
            store.retire_saved(lease, revision, || {
                matches(&plan.path, plan.expected.as_deref())
            })
        })?;
        state.bound.insert(key(window, id), bound);
        state.plans.remove(&key(window, id));
        Ok(entry)
    }
    pub fn write(
        &self,
        window: &str,
        id: &str,
        expected: u64,
        source: DraftContent,
    ) -> Result<DraftSnapshot, String> {
        editor_window(window)?;
        let mut state = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let bound = state
            .bound
            .get_mut(&key(window, id))
            .ok_or("DRAFT_NOT_BOUND")?;
        if bound.revision != expected || expected >= 9_007_199_254_740_991 {
            return Err("DRAFT_REVISION_CONFLICT".into());
        }
        io::publish(
            &bound.path,
            Some(&bound.expected),
            source.content.as_bytes(),
        )?;
        bound.expected = source.content.as_bytes().to_vec();
        bound.revision += 1;
        Ok(DraftSnapshot {
            id: id.into(),
            revision: bound.revision,
            updated_at: 0,
            source,
        })
    }
    pub fn bound_ids(&self, window: &str) -> Result<Vec<String>, String> {
        editor_window(window)?;
        let state = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        Ok(state
            .bound
            .keys()
            .filter(|(owner, _)| owner == window)
            .map(|(_, id)| id.clone())
            .collect())
    }
    pub fn close_window(&self, store: &DraftStore, window: &str) -> Result<(), String> {
        for id in self.bound_ids(window)? {
            self.close_saved(store, window, &id)?;
        }
        Ok(())
    }
    pub fn close_saved(&self, store: &DraftStore, window: &str, id: &str) -> Result<bool, String> {
        editor_window(window)?;
        let mut state = self.0.lock().map_err(|_| "DRAFT_SESSION_UNAVAILABLE")?;
        let Some(bound) = state.bound.get(&key(window, id)) else {
            return Ok(false);
        };
        let result = store.collect_saved(id, |draft| {
            matches(&bound.path, Some(&bound.expected))?;
            let content = std::str::from_utf8(&bound.expected).map_err(|e| e.to_string())?;
            assets::verify_exported(
                draft,
                bound.path.parent().ok_or("DRAFT_INVALID_PARENT")?,
                content,
            )
        });
        if let Err(error) = result {
            log::warn!("Saved draft recovery retained: {error}");
        }
        state.bound.remove(&key(window, id));
        Ok(true)
    }
}
fn publish_plan(
    plan: &mut Plan,
    draft: &Path,
    actual: u64,
    expected: u64,
    content: String,
    original: Option<String>,
) -> Result<(), String> {
    if actual != expected {
        return Err("DRAFT_REVISION_CONFLICT".into());
    }
    matches(&plan.path, plan.expected.as_deref())?;
    write_journal(draft, &plan.path, expected, &content, original)?;
    io::publish(&plan.path, plan.expected.as_deref(), content.as_bytes())?;
    plan.expected = Some(content.into_bytes());
    plan.revision = Some(expected);
    Ok(())
}
fn bound_plan(plan: &Plan, token: &str, revision: u64) -> Result<Bound, String> {
    if plan.token != token || plan.revision != Some(revision) {
        return Err("DRAFT_SAVE_EXPIRED".into());
    }
    matches(&plan.path, plan.expected.as_deref())?;
    Ok(Bound {
        path: plan.path.clone(),
        expected: plan.expected.clone().ok_or("DRAFT_SAVE_REQUIRED")?,
        revision,
    })
}
pub(crate) fn recover_assets(
    store: &DraftStore,
    original: &Path,
    destination: &Path,
    urls: &[String],
) -> Result<Vec<Link>, String> {
    let parent = destination.parent().ok_or("DRAFT_INVALID_PARENT")?;
    Ok(store
        .archives(|draft| {
            if read_journal(draft)?.is_some_and(|journal| journal.path == original) {
                let links = assets::export(draft, parent, urls)?;
                if !links.is_empty() {
                    io::write_private(&draft.join("recovery-retained.json"), b"true")?;
                }
                Ok(links)
            } else {
                Ok(Vec::new())
            }
        })?
        .into_iter()
        .flatten()
        .collect())
}

fn destination<'a>(state: &'a State, window: &str, id: &str) -> Result<&'a Path, String> {
    let k = key(window, id);
    if let Some(bound) = state.bound.get(&k) {
        return Ok(&bound.path);
    }
    state
        .plans
        .get(&k)
        .map(|p| p.path.as_path())
        .ok_or_else(|| "DRAFT_SAVE_REQUIRED".into())
}
fn resumes(draft: &Path, path: &Path, expected: Option<&[u8]>) -> Result<bool, String> {
    let Some(journal) = read_journal(draft)? else {
        return Ok(false);
    };
    if journal.path != path {
        return Ok(false);
    }
    Ok(io::optional(&draft.join("save-source.md"))?
        .as_deref()
        .is_some_and(|bytes| Some(bytes) == expected))
}
fn preserve_original(draft: &Path, path: &Path, original: Option<&[u8]>) -> Result<(), String> {
    if let Some(bytes) = original {
        io::write_private(&draft.join("save-original.md"), bytes)?;
        io::write_private(
            &draft.join("save-original-path.json"),
            &serde_json::to_vec(path).map_err(|e| e.to_string())?,
        )?;
    }
    Ok(())
}

#[cfg(test)]
#[path = "draft_files_tests.rs"]
mod tests;
