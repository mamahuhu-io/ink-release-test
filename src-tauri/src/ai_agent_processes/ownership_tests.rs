use super::*;

fn owner(window: &str, conversation: &str, stream: &str) -> StreamOwner {
    StreamOwner::new(window, conversation, &format!("ai-agent-stream-{stream}")).unwrap()
}

#[test]
fn cancellation_requires_the_originating_window_and_conversation() {
    let active = owner("ownership-main", "conversation-a", "isolation");
    with_stream_owner(active.clone(), || {
        assert!(!abort_stream(&owner(
            "ownership-peer",
            "conversation-a",
            "isolation"
        ))?);
        assert!(!abort_stream(&owner(
            "ownership-main",
            "conversation-b",
            "isolation"
        ))?);
        assert!(abort_stream(&active)?);
        assert!(!abort_stream(&active)?);
        Ok(())
    })
    .unwrap();
    assert!(!abort_stream(&active).unwrap());
}

#[test]
fn duplicate_active_owners_are_rejected_without_replacing_the_original() {
    let active = owner("duplicate-window", "conversation-a", "duplicate");
    with_stream_owner(active.clone(), || {
        let invoked = std::cell::Cell::new(false);
        let duplicate = with_stream_owner(active.clone(), || {
            invoked.set(true);
            Ok(())
        });
        assert!(duplicate.is_err());
        assert!(!invoked.get());
        assert!(abort_stream(&active)?);
        Ok(())
    })
    .unwrap();
}

#[test]
fn destroying_one_window_keeps_other_window_streams_active() {
    let first = owner("window-stop-a", "conversation-a", "window-a");
    let second = owner("window-stop-b", "conversation-b", "window-b");
    with_stream_owner(first.clone(), || {
        with_stream_owner(second.clone(), || {
            assert_eq!(abort_window_streams("window-stop-a")?, 1);
            assert!(!abort_stream(&first)?);
            assert!(abort_stream(&second)?);
            Ok(())
        })
    })
    .unwrap();
}

#[test]
fn invalid_ownership_tokens_and_non_agent_events_are_rejected() {
    for (window, conversation, event) in [
        ("", "conversation", "ai-agent-stream-valid"),
        ("main", " ", "ai-agent-stream-valid"),
        ("main", "conversation\nother", "ai-agent-stream-valid"),
        ("main", "conversation", "ai-model-stream-valid"),
        ("main", "conversation", "ai-agent-stream-"),
        ("main", "conversation", "ai-agent-stream-../other"),
    ] {
        assert!(StreamOwner::new(window, conversation, event).is_err());
    }
}

#[cfg(unix)]
fn sleeping_child() -> Child {
    std::process::Command::new("sleep")
        .arg("30")
        .spawn()
        .unwrap()
}

#[cfg(unix)]
#[test]
fn a_pending_cancellation_stops_a_child_registered_later() {
    let active = owner("pending-window", "conversation-a", "pending");
    with_stream_owner(active.clone(), || {
        assert!(abort_stream(&active)?);
        assert!(register_current_stream_child(sleeping_child()).is_err());
        Ok(())
    })
    .unwrap();
}

#[cfg(unix)]
#[test]
fn cancellation_stops_only_the_owned_child() {
    let active = owner("child-window", "conversation-a", "child");
    with_stream_owner(active.clone(), || {
        let registered = register_current_stream_child(sleeping_child())?;
        assert!(abort_stream(&active)?);
        assert!(!registered.wait()?.success());
        Ok(())
    })
    .unwrap();
}

#[cfg(unix)]
#[test]
fn leaving_the_stream_scope_stops_a_remaining_child() {
    let active = owner("cleanup-window", "conversation-a", "cleanup");
    let registered = with_stream_owner(active.clone(), || {
        register_current_stream_child(sleeping_child())
    })
    .unwrap();
    assert!(!registered.wait().unwrap().success());
    assert!(!abort_stream(&active).unwrap());
}

#[test]
fn closing_a_window_before_its_worker_starts_prevents_execution() {
    let active = owner("queued-window", "conversation-a", "queued");
    let reservation = StreamReservation::new(active.clone()).unwrap();
    assert_eq!(abort_window_streams("queued-window").unwrap(), 1);
    let invoked = std::cell::Cell::new(false);
    let result = with_stream_reservation(reservation, || {
        invoked.set(true);
        Ok(())
    });
    assert!(result.is_err());
    assert!(!invoked.get());
    assert!(!abort_stream(&active).unwrap());
}

#[cfg(unix)]
#[test]
fn a_second_child_is_rejected_without_displacing_the_running_child() {
    let active = owner("duplicate-child-window", "conversation-a", "children");
    with_stream_owner(active.clone(), || {
        let registered = register_current_stream_child(sleeping_child())?;
        assert!(register_current_stream_child(sleeping_child()).is_err());
        assert!(abort_stream(&active)?);
        assert!(!registered.wait()?.success());
        Ok(())
    })
    .unwrap();
}

#[cfg(unix)]
#[test]
fn unwinding_a_worker_reaps_its_child_and_releases_its_reservation() {
    let active = owner("panic-worker-window", "conversation-a", "unwind");
    let child = sleeping_child();
    let mut surviving_child = None;
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        with_stream_owner(active.clone(), || -> Result<(), String> {
            surviving_child = Some(register_current_stream_child(child)?);
            panic!("simulated worker failure");
        })
    }));
    assert!(result.is_err());
    assert!(!surviving_child.unwrap().wait().unwrap().success());
    assert!(!abort_stream(&active).unwrap());
    with_stream_owner(active, || Ok(())).unwrap();
}

#[cfg(desktop)]
#[test]
fn a_ready_event_does_not_cancel_an_active_stream() {
    let active = owner("ready-window", "conversation-a", "ready");
    with_stream_owner(active.clone(), || {
        handle_run_event(&tauri::RunEvent::Ready);
        assert!(abort_stream(&active)?);
        Ok(())
    })
    .unwrap();
}

#[test]
fn failed_cancellation_reports_the_error_and_teardown_releases_ownership() {
    let active = owner("failed-cancel-window", "conversation-a", "failed-cancel");
    with_stream_owner(active.clone(), || {
        let stream = CURRENT_STREAM.with(|cell| cell.borrow().clone()).unwrap();
        let poisoned = std::panic::catch_unwind(|| {
            let _slot = stream.child.lock().unwrap();
            panic!("simulated registry-slot failure");
        });
        assert!(poisoned.is_err());
        assert!(abort_stream(&active).unwrap_err().contains("registry lock"));
        Ok(())
    })
    .unwrap();
    assert!(!abort_stream(&active).unwrap());
    with_stream_owner(active, || Ok(())).unwrap();
}

#[cfg(unix)]
#[test]
fn cancellation_unblocks_a_child_that_does_not_read_large_stdin() {
    let directory = tempfile::TempDir::new().unwrap();
    let marker = directory.path().join("pid");
    let active = owner("blocked-stdin-window", "conversation-a", "blocked-stdin");
    let worker_owner = active.clone();
    let worker_marker = marker.clone();
    let (completed, receiver) = std::sync::mpsc::channel();
    let worker = std::thread::spawn(move || {
        let result = with_stream_owner(worker_owner, || {
            let command = non_reading_stdin_command(&worker_marker);
            let input = "x".repeat(1_048_576);
            crate::cli_agent_runtime::run_json_line_process_with_stdin(
                crate::cli_agent_runtime::JsonLineProcess::new(command, "stdin-fixture")
                    .with_stdin(Some(&input)),
                &mut |_| {},
                |message| message,
                |_, _, _| {},
            )
            .map(|_| ())
        });
        completed.send(result).unwrap();
    });
    let deadline = std::time::Instant::now() + Duration::from_secs(5);
    let pid = loop {
        if let Some(pid) = recorded_fixture_pid(&marker) {
            break pid;
        }
        assert!(
            std::time::Instant::now() < deadline,
            "Fixture did not record a valid PID"
        );
        std::thread::sleep(Duration::from_millis(10));
    };
    assert!(abort_stream(&active).unwrap());
    let result = receiver.recv_timeout(Duration::from_secs(1));
    if result.is_err() {
        std::process::Command::new("kill")
            .args(["-KILL", &pid.to_string()])
            .status()
            .unwrap();
    }
    worker.join().unwrap();
    assert!(
        result.is_ok(),
        "Cancellation must unblock the stdin writer before it finishes input"
    );
    assert!(!abort_stream(&active).unwrap());
}

#[cfg(unix)]
fn recorded_fixture_pid(marker: &std::path::Path) -> Option<u32> {
    std::fs::read_to_string(marker).ok()?.trim().parse().ok()
}

#[cfg(unix)]
#[test]
fn fixture_pid_is_not_ready_until_its_contents_are_valid() {
    let directory = tempfile::TempDir::new().unwrap();
    let marker = directory.path().join("pid");
    assert_eq!(recorded_fixture_pid(&marker), None);
    std::fs::write(&marker, "").unwrap();
    assert_eq!(recorded_fixture_pid(&marker), None);
    std::fs::write(&marker, "pending").unwrap();
    assert_eq!(recorded_fixture_pid(&marker), None);
    std::fs::write(&marker, "12345\n").unwrap();
    assert_eq!(recorded_fixture_pid(&marker), Some(12345));
}

#[cfg(unix)]
fn non_reading_stdin_command(marker: &std::path::Path) -> std::process::Command {
    let mut command = std::process::Command::new("sh");
    command
        .args(["-c", "echo $$ > \"$1\"; exec sleep 30", "stdin-fixture"])
        .arg(marker)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());
    command
}
