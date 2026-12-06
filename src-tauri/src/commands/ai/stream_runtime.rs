pub(super) type StreamEmitter<Event> = Box<dyn Fn(Event) + Send>;

pub(super) struct DesktopStreamScope {
    event_name: String,
    owner: Option<crate::ai_agent_processes::StreamOwner>,
}

impl DesktopStreamScope {
    pub(super) fn shared(event_name: impl Into<String>) -> Self {
        Self {
            event_name: event_name.into(),
            owner: None,
        }
    }

    pub(super) fn cancellable(owner: crate::ai_agent_processes::StreamOwner) -> Self {
        Self {
            event_name: owner.event_name().into(),
            owner: Some(owner),
        }
    }
}

fn desktop_stream_emitter<Event: serde::Serialize + Send + 'static>(
    app_handle: tauri::AppHandle,
    event_name: String,
    target: Option<tauri::EventTarget>,
) -> StreamEmitter<Event> {
    use tauri::Emitter;
    Box::new(move |event| match &target {
        Some(target) => {
            let _ = app_handle.emit_to(target.clone(), event_name.as_str(), &event);
        }
        None => {
            let _ = app_handle.emit(event_name.as_str(), &event);
        }
    })
}

pub(super) async fn run_desktop_stream<Event, Request, Runner>(
    app_handle: tauri::AppHandle,
    scope: DesktopStreamScope,
    request: Request,
    runner: Runner,
) -> Result<String, String>
where
    Event: serde::Serialize + Send + 'static,
    Request: Send + 'static,
    Runner: FnOnce(Request, StreamEmitter<Event>) -> Result<String, String> + Send + 'static,
{
    use tauri::Manager;
    let DesktopStreamScope { event_name, owner } = scope;
    let reservation = owner
        .map(crate::ai_agent_processes::StreamReservation::new)
        .transpose()?;
    if reservation.as_ref().is_some_and(|reservation| {
        app_handle
            .get_webview_window(reservation.window_label())
            .is_none()
    }) {
        return Err("Invalid AI agent stream id".into());
    }
    let target = reservation
        .as_ref()
        .map(|reservation| tauri::EventTarget::webview_window(reservation.window_label()));
    tokio::task::spawn_blocking(move || {
        let run = || {
            runner(
                request,
                desktop_stream_emitter(app_handle, event_name, target),
            )
        };
        match reservation {
            Some(reservation) => {
                crate::ai_agent_processes::with_stream_reservation(reservation, run)
            }
            None => run(),
        }
    })
    .await
    .map_err(|e| format!("Task failed: {e}"))?
}
