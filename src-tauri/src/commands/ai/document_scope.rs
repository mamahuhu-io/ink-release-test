use crate::ai_agents::AiAgentStreamRequest;
use crate::document_access::{authorized_tool_root, AuthorizedToolRoot};
use std::path::Path;

fn canonical_grants(paths: &[String]) -> Result<Vec<AuthorizedToolRoot>, String> {
    let mut grants: Vec<AuthorizedToolRoot> = Vec::new();
    for path in paths {
        let grant = authorized_tool_root(Path::new(path))?;
        if !grants.iter().any(|existing| existing.path == grant.path) {
            grants.push(grant);
        }
    }
    Ok(grants)
}

fn grant_paths(grants: Vec<AuthorizedToolRoot>) -> Vec<String> {
    grants
        .into_iter()
        .map(|grant| grant.path.to_string_lossy().into_owned())
        .collect()
}

pub(super) fn validate(mut request: AiAgentStreamRequest) -> Result<AiAgentStreamRequest, String> {
    let readable = canonical_grants(&request.allowed_roots)?;
    let writable = canonical_grants(&request.writable_roots)?;
    if writable
        .iter()
        .any(|grant| !readable.iter().any(|root| root.contains(&grant.path)))
    {
        return Err("DOCUMENT_PATH_NOT_AUTHORIZED".into());
    }
    let context = Path::new(&request.document_root_path);
    if !context.is_absolute() || !context.is_dir() {
        return Err("DOCUMENT_PATH_UNAVAILABLE".into());
    }
    request.document_root_path = context
        .canonicalize()
        .map_err(|_| "DOCUMENT_PATH_UNAVAILABLE")?
        .to_string_lossy()
        .into_owned();
    request.allowed_roots = grant_paths(readable);
    request.writable_roots = grant_paths(writable);
    Ok(request)
}

#[cfg(test)]
mod tests;
