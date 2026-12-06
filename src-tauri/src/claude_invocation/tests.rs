use super::*;

macro_rules! assert_args_contain {
    ($args:expr, [$($value:expr),+ $(,)?] $(,)?) => {
        $(
            assert!($args.contains(&$value.to_string()), "missing {}", $value);
        )+
    };
}

macro_rules! assert_args_lack {
    ($args:expr, [$($value:expr),+ $(,)?] $(,)?) => {
        $(
            assert!(!$args.iter().any(|arg| arg == &$value.to_string()), "unexpected {}", $value);
        )+
    };
}

macro_rules! assert_no_arg_contains {
    ($args:expr, $fragment:expr $(,)?) => {
        assert!(!$args.iter().any(|arg| arg.contains($fragment)));
    };
}

fn agent_request(
    message: &str,
    system_prompt: Option<&str>,
    permission_mode: AiAgentPermissionMode,
) -> AgentStreamRequest {
    AgentStreamRequest {
        message: message.into(),
        model: None,
        system_prompt: system_prompt.map(str::to_string),
        document_root_path: "/tmp/documents".into(),
        allowed_roots: Vec::new(),
        writable_roots: Vec::new(),
        permission_mode,
    }
}

fn arg_value_after<'a>(args: &'a [String], name: &str) -> Option<&'a str> {
    let index = args.iter().position(|arg| arg == name)?;
    args.get(index + 1).map(String::as_str)
}

#[test]
fn oversized_windows_agent_invocations_pipe_prompt_to_stdin() {
    let long_message = "x".repeat(WINDOWS_COMMAND_LINE_STDIN_THRESHOLD);
    let agent_req = agent_request(
        &long_message,
        Some("Read the active document folder first."),
        AiAgentPermissionMode::Safe,
    );
    let agent_invocation = agent_with_windows_limit(&agent_req, true).unwrap();

    assert_eq!(
        agent_invocation.args.first().map(String::as_str),
        Some("-p")
    );
    assert_args_lack!(
        agent_invocation.args,
        [
            long_message.as_str(),
            "--append-system-prompt",
            "Read the active document folder first."
        ]
    );
    assert_args_contain!(
        agent_invocation.args,
        ["--mcp-config", "--strict-mcp-config"]
    );
    assert!(agent_invocation
        .fallback_args
        .iter()
        .flatten()
        .all(|arg| arg != &long_message));
    let agent_stdin = agent_invocation.stdin_text.as_deref().unwrap();
    assert!(agent_stdin.contains("System instructions:\nRead the active document folder first."));
    assert!(agent_stdin.contains("User request:\n"));
    assert!(agent_stdin.contains(&long_message));
}

#[test]
fn agent_args_with_system_prompt() {
    if let Ok(args) = agent_args(&agent_request(
        "do it",
        Some("Act as expert."),
        AiAgentPermissionMode::Safe,
    )) {
        assert_args_contain!(args, ["--append-system-prompt", "Act as expert."]);
    }
}

#[test]
fn agent_args_passes_an_explicit_model_once() {
    let mut request = agent_request("do it", None, AiAgentPermissionMode::Safe);
    request.model = Some("sonnet".into());

    let args = agent_args(&request).unwrap();

    assert_eq!(arg_value_after(&args, "--model"), Some("sonnet"));
    assert_eq!(
        args.iter().filter(|arg| arg.as_str() == "--model").count(),
        1
    );
}

#[test]
fn agent_args_empty_system_prompt_is_skipped() {
    if let Ok(args) = agent_args(&agent_request("x", Some(""), AiAgentPermissionMode::Safe)) {
        assert!(!args.contains(&"--append-system-prompt".to_string()));
    }
}

#[test]
fn agent_args_without_session_persistence_keeps_tools_allowlist() {
    let args = agent_args_without_session_persistence(&agent_request(
        "Rename the note",
        None,
        AiAgentPermissionMode::Safe,
    ))
    .unwrap();

    assert_args_contain!(args, ["--tools", "Read,Edit,MultiEdit,Write,Glob,Grep,LS"]);
    assert_args_lack!(args, ["--no-session-persistence"]);
}

#[test]
fn agent_args_compat_uses_allowed_and_disallowed_tools_without_removed_flags() {
    let args = agent_args_compat(&agent_request(
        "Rename the note",
        None,
        AiAgentPermissionMode::Safe,
    ))
    .unwrap();

    assert_eq!(
        arg_value_after(&args, "--allowedTools"),
        Some("Read,Edit,MultiEdit,Write,Glob,Grep,LS,mcp__ink__get_document,mcp__ink__update_document")
    );
    assert_args_contain!(args, ["--disallowedTools"]);
    assert_args_lack!(args, ["--tools"]);
    assert_args_lack!(args, ["--no-session-persistence"]);
}

#[test]
fn agent_args_use_safe_mode_without_bash_by_default() {
    let args = agent_args(&agent_request(
        "Rename the note",
        None,
        AiAgentPermissionMode::Safe,
    ))
    .unwrap();

    assert_args_contain!(
        args,
        ["--strict-mcp-config", "--permission-mode", "acceptEdits"]
    );
    assert_args_contain!(args, ["Read,Edit,MultiEdit,Write,Glob,Grep,LS"]);
    assert_no_arg_contains!(args, "Bash");
    assert_eq!(
        arg_value_after(&args, "--allowedTools"),
        Some("mcp__ink__get_document,mcp__ink__update_document")
    );
    assert_args_lack!(args, ["--dangerously-skip-permissions"]);
}

#[test]
fn agent_args_allow_bash_in_power_user_mode_without_dangerous_bypass() {
    let args = agent_args(&agent_request(
        "Rename the note",
        None,
        AiAgentPermissionMode::PowerUser,
    ))
    .unwrap();

    assert_args_contain!(args, ["--strict-mcp-config"]);
    assert_args_contain!(args, ["Read,Edit,MultiEdit,Write,Glob,Grep,LS,Bash"]);
    assert_args_lack!(args, ["--dangerously-skip-permissions"]);
}

#[test]
fn agent_args_preapprove_bash_for_power_user_runs() {
    let args = agent_args(&agent_request(
        "Run a local script",
        None,
        AiAgentPermissionMode::PowerUser,
    ))
    .unwrap();

    assert_eq!(
        arg_value_after(&args, "--allowedTools"),
        Some("Bash,mcp__ink__get_document,mcp__ink__update_document")
    );
}

#[test]
fn agent_invocation_keeps_short_windows_prompt_on_args() {
    let req = agent_request(
        "summarize the documents",
        Some("Read the active document folder first."),
        AiAgentPermissionMode::Safe,
    );
    let invocation = agent_with_windows_limit(&req, true).unwrap();

    assert_args_contain!(
        invocation.args,
        ["-p", "summarize the documents", "--append-system-prompt"]
    );
    assert!(invocation.stdin_text.is_none());
}

#[test]
fn mcp_config_is_valid_json() {
    let extra_document_roots = vec!["/tmp/secondary-documents".to_string()];
    if let Ok(config_str) = mcp_config("/tmp/test-documents", &extra_document_roots, &[]) {
        let parsed: serde_json::Value = serde_json::from_str(&config_str).unwrap();
        assert!(parsed["mcpServers"]["ink"]["command"].is_string());
        assert_eq!(
            parsed["mcpServers"]["ink"]["env"]["INK_WRITABLE_ROOTS"],
            "[]"
        );
        assert_eq!(
            parsed["mcpServers"]["ink"]["env"]["INK_DOCUMENT_ROOT_PATH"],
            "/tmp/test-documents"
        );
        assert_eq!(
            parsed["mcpServers"]["ink"]["env"]["INK_ALLOWED_ROOTS"],
            "[\"/tmp/secondary-documents\"]"
        );
    }
}
#[test]
fn agent_document_tool_preapproval_survives_fallbacks_and_windows_stdin() {
    for mode in [
        AiAgentPermissionMode::Safe,
        AiAgentPermissionMode::PowerUser,
    ] {
        for message in [
            "Read the selected document".to_string(),
            "文档".repeat(20000),
        ] {
            let invocation =
                agent_with_windows_limit(&agent_request(&message, None, mode), true).unwrap();
            for args in std::iter::once(&invocation.args).chain(&invocation.fallback_args) {
                let mut expected = vec!["mcp__ink__get_document", "mcp__ink__update_document"];
                if mode == AiAgentPermissionMode::PowerUser {
                    expected.push("Bash");
                }
                if !args.contains(&"--tools".to_string()) {
                    expected.extend(["Read", "Edit", "MultiEdit", "Write", "Glob", "Grep", "LS"]);
                }
                expected.sort_unstable();
                let mut actual: Vec<_> = arg_value_after(args, "--allowedTools")
                    .expect("document tools must be preapproved")
                    .split(',')
                    .collect();
                actual.sort_unstable();
                assert_eq!(actual, expected);
                assert_eq!(
                    args.iter().filter(|arg| *arg == "--allowedTools").count(),
                    1
                );
                assert_args_lack!(args, ["--dangerously-skip-permissions"]);
            }
        }
    }
}
