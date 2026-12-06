use serde::{Deserialize, Serialize};

pub(super) const FORMAT_VERSION: u32 = 1;
pub(super) const MAX_REVISION: u64 = 9_007_199_254_740_991;
pub(super) const MAX_SOURCE_BYTES: usize = 8 * 1024 * 1024;

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DraftContent {
    pub content: String,
    pub suggested_name: Option<String>,
    pub suggested_directory: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DraftOwner {
    pub process_id: u32,
    pub window_label: String,
    pub(super) token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DraftSnapshot {
    pub id: String,
    pub revision: u64,
    pub updated_at: u64,
    pub source: DraftContent,
}

/// A native-only capability. IPC must derive window identity, never accept this token.
#[derive(Debug)]
pub struct DraftLease {
    pub(super) id: String,
    pub(super) owner: DraftOwner,
}

impl DraftLease {
    pub fn id(&self) -> &str {
        &self.id
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub(super) enum DraftStatus {
    Active,
    Discarded,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct DraftState {
    pub version: u32,
    pub id: String,
    pub revision: u64,
    pub generation: String,
    pub status: DraftStatus,
    pub owner: Option<DraftOwner>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) struct RevisionMetadata {
    pub version: u32,
    pub id: String,
    pub revision: u64,
    pub updated_at: u64,
    pub suggested_name: Option<String>,
    pub suggested_directory: Option<String>,
}
