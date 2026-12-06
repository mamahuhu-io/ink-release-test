use super::*;
use std::sync::Arc;
use std::time::Duration;

#[test]
fn exit_rejects_new_sync_and_resume_allows_a_fresh_task() {
    let runtime = Arc::new(SyncRuntime::default());
    runtime.begin_shutdown();
    assert!(runtime.start().is_err());
    runtime.resume();
    assert!(runtime.start().is_ok());
}

#[test]
fn exit_waits_for_merge_without_cancelling_it() {
    let runtime = Arc::new(SyncRuntime::default());
    let task = runtime.start().unwrap();
    task.begin_merge().unwrap();
    runtime.begin_shutdown();
    assert!(!runtime.wait_idle(Duration::from_millis(10)));
    drop(task);
    assert!(runtime.wait_idle(Duration::from_millis(10)));
}

#[test]
fn cancelled_fetch_never_transitions_into_merge_even_after_exit_is_cancelled() {
    let runtime = Arc::new(SyncRuntime::default());
    let task = runtime.start().unwrap();
    runtime.begin_shutdown();
    runtime.resume();
    assert!(task.begin_merge().is_err());
}

#[cfg(unix)]
#[test]
fn shutdown_cancels_owned_network_process_tree_and_preserves_unrelated_process() {
    use std::process::{Command, Stdio};
    let runtime = Arc::new(SyncRuntime::default());
    let task = runtime.start().unwrap();
    let dir = tempfile::tempdir().unwrap();
    let marker = dir.path().join("ready");
    let mut unrelated = Command::new("sleep")
        .arg("20")
        .stdout(Stdio::null())
        .spawn()
        .unwrap();
    let worker = start_network_tree(task, &marker);
    runtime.begin_shutdown();
    let result = worker.join().unwrap();
    let unrelated_running = unrelated.try_wait().unwrap().is_none();
    unrelated.kill().unwrap();
    unrelated.wait().unwrap();
    assert!(
        marker.exists(),
        "network child must actually start before cancellation"
    );
    assert_eq!(result.unwrap_err().kind(), std::io::ErrorKind::Interrupted);
    assert!(unrelated_running);
    assert!(runtime.wait_idle(Duration::from_secs(1)));
    assert_child_stopped(&marker);
}

#[cfg(unix)]
fn start_network_tree(
    task: SyncTask,
    marker: &std::path::Path,
) -> std::thread::JoinHandle<io::Result<std::process::Output>> {
    let marker_arg = marker.to_owned();
    let worker = std::thread::spawn(move || {
        let mut command = std::process::Command::new("/bin/sh");
        command
            .args(["-c", "sleep 20 & echo $! > \"$1\"; wait", "test"])
            .arg(marker_arg);
        task.network_output(command, Duration::from_secs(10))
    });
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    while !marker.exists() && std::time::Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(10));
    }
    worker
}

#[cfg(unix)]
fn assert_child_stopped(marker: &std::path::Path) {
    let pid = std::fs::read_to_string(marker).unwrap();
    let state = std::process::Command::new("ps")
        .args(["-p", pid.trim(), "-o", "stat="])
        .output()
        .unwrap();
    let state = String::from_utf8_lossy(&state.stdout);
    assert!(
        state.trim().is_empty() || state.trim().starts_with('Z'),
        "child still running: {state}"
    );
}

#[cfg(unix)]
#[test]
fn network_timeout_is_bounded() {
    let runtime = Arc::new(SyncRuntime::default());
    let task = runtime.start().unwrap();
    let mut command = std::process::Command::new("sleep");
    command.arg("20");
    let started = std::time::Instant::now();
    assert_eq!(
        task.network_output(command, Duration::from_millis(50))
            .unwrap_err()
            .kind(),
        std::io::ErrorKind::TimedOut
    );
    assert!(started.elapsed() < Duration::from_secs(3));
}

#[cfg(unix)]
#[test]
fn captures_successful_network_output_without_pipe_backpressure() {
    let runtime = Arc::new(SyncRuntime::default());
    let task = runtime.start().unwrap();
    let mut command = std::process::Command::new("/bin/sh");
    command.args(["-c", "printf 'result'; printf 'diagnostic' >&2"]);
    let output = task
        .network_output(command, Duration::from_secs(2))
        .unwrap();
    assert!(output.status.success());
    assert_eq!(output.stdout, b"result");
    assert_eq!(output.stderr, b"diagnostic");
}
