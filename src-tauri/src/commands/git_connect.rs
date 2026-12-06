use crate::git::GitAddRemoteResult;
use serde::Deserialize;

use super::expand_tilde;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitAddRemoteRequest {
    repository_path: String,
    remote_url: String,
}

#[cfg(desktop)]
#[tauri::command]
pub async fn git_add_remote(request: GitAddRemoteRequest) -> Result<GitAddRemoteResult, String> {
    let repository_path = expand_tilde(&request.repository_path).into_owned();
    let remote_url = match crate::git::validate_user_remote_url(&request.remote_url) {
        Ok(url) => url.to_string(),
        Err(message) => {
            return Ok(GitAddRemoteResult {
                status: "error".to_string(),
                message,
            });
        }
    };

    tokio::task::spawn_blocking(move || crate::git::git_add_remote(&repository_path, &remote_url))
        .await
        .map_err(|e| format!("Task panicked: {e}"))?
}

#[cfg(mobile)]
#[tauri::command]
pub async fn git_add_remote(_request: GitAddRemoteRequest) -> Result<GitAddRemoteResult, String> {
    Err("Adding git remotes is not available on mobile".into())
}

#[cfg(test)]
mod tests {
    use super::GitAddRemoteRequest;

    #[test]
    fn connection_request_uses_repository_path() {
        let request: GitAddRemoteRequest = serde_json::from_value(serde_json::json!({
            "repositoryPath": "/repo",
            "remoteUrl": "https://example.test/repo.git"
        }))
        .unwrap();
        assert_eq!(request.repository_path, "/repo");
        assert_eq!(request.remote_url, "https://example.test/repo.git");
    }

    #[test]
    fn connection_request_rejects_old_root_fields() {
        for field in ["vaultPath", "vault_path"] {
            let mut request = serde_json::Map::new();
            request.insert(field.into(), serde_json::json!("/repo"));
            request.insert(
                "remoteUrl".into(),
                serde_json::json!("https://example.test/repo.git"),
            );
            assert!(
                serde_json::from_value::<GitAddRemoteRequest>(serde_json::Value::Object(request))
                    .is_err()
            );
        }
    }
}
