use std::cell::RefCell;
use std::collections::HashMap;
use std::process::{Child, ExitStatus};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

type SharedChild = Arc<Mutex<Child>>;
type StreamRegistry = HashMap<StreamOwner, Arc<ActiveStream>>;

#[derive(Clone, Debug, Eq, Hash, PartialEq)]
pub(crate) struct StreamOwner {
    window_label: String,
    conversation_id: String,
    event_name: String,
}

impl StreamOwner {
    pub(crate) fn new(window: &str, conversation: &str, event: &str) -> Result<Self, String> {
        if ![window, conversation]
            .iter()
            .all(|token| valid_owner_token(token))
            || !valid_agent_event(event)
        {
            return Err("Invalid AI agent stream id".into());
        }
        Ok(Self {
            window_label: window.into(),
            conversation_id: conversation.into(),
            event_name: event.into(),
        })
    }

    pub(crate) fn window_label(&self) -> &str {
        &self.window_label
    }
    pub(crate) fn event_name(&self) -> &str {
        &self.event_name
    }
}

fn valid_owner_token(token: &str) -> bool {
    !token.is_empty()
        && token.len() <= 256
        && token.trim() == token
        && !token.chars().any(char::is_control)
}

fn valid_agent_event(event: &str) -> bool {
    event.len() <= 256
        && event
            .strip_prefix("ai-agent-stream-")
            .is_some_and(|suffix| {
                !suffix.is_empty()
                    && suffix.chars().all(|character| {
                        character.is_ascii_alphanumeric() || matches!(character, '-' | '_')
                    })
            })
}

struct ActiveStream {
    owner: StreamOwner,
    child: Mutex<Option<SharedChild>>,
    cancelled: AtomicBool,
}

impl ActiveStream {
    fn new(owner: StreamOwner) -> Self {
        Self {
            owner,
            child: Mutex::new(None),
            cancelled: AtomicBool::new(false),
        }
    }

    fn attach(&self, child: &SharedChild) -> Result<(), String> {
        let mut slot = self.child.lock().map_err(|_| registry_error())?;
        if self.cancelled.load(Ordering::SeqCst) || slot.is_some() {
            return Err("Invalid AI agent stream id".into());
        }
        *slot = Some(child.clone());
        Ok(())
    }

    fn detach(&self, child: &SharedChild) {
        if let Ok(mut slot) = self.child.lock() {
            if slot
                .as_ref()
                .is_some_and(|current| Arc::ptr_eq(current, child))
            {
                slot.take();
            }
        }
    }

    fn cancel(&self) -> Result<bool, String> {
        let first_cancellation = !self.cancelled.swap(true, Ordering::SeqCst);
        let child = self.child.lock().map_err(|_| registry_error())?.clone();
        match child {
            Some(child) => stop_child(&child),
            None => Ok(first_cancellation),
        }
    }
}

thread_local! {
    static CURRENT_STREAM: RefCell<Option<Arc<ActiveStream>>> = const { RefCell::new(None) };
}

static ACTIVE_STREAMS: OnceLock<Mutex<StreamRegistry>> = OnceLock::new();

pub(crate) struct RegisteredAiAgentChild {
    stream: Option<Arc<ActiveStream>>,
    child: SharedChild,
}

pub(crate) struct StreamReservation {
    stream: Arc<ActiveStream>,
}

impl StreamReservation {
    pub(crate) fn new(owner: StreamOwner) -> Result<Self, String> {
        let stream = Arc::new(ActiveStream::new(owner));
        reserve_stream(&stream)?;
        Ok(Self { stream })
    }

    pub(crate) fn window_label(&self) -> &str {
        self.stream.owner.window_label()
    }

    fn enter(&self) -> Result<StreamScopeGuard, String> {
        if self.stream.cancelled.load(Ordering::SeqCst) {
            return Err("Invalid AI agent stream id".into());
        }
        let previous = CURRENT_STREAM.with(|cell| cell.replace(Some(self.stream.clone())));
        Ok(StreamScopeGuard { previous })
    }
}

struct StreamScopeGuard {
    previous: Option<Arc<ActiveStream>>,
}

impl Drop for StreamScopeGuard {
    fn drop(&mut self) {
        CURRENT_STREAM.with(|cell| {
            cell.replace(self.previous.take());
        });
    }
}

impl Drop for StreamReservation {
    fn drop(&mut self) {
        if let Err(error) = self.stream.cancel() {
            eprintln!("AI stream cleanup failed: {error}");
        }
        if let Ok(mut streams) = active_streams().lock() {
            if streams
                .get(&self.stream.owner)
                .is_some_and(|current| Arc::ptr_eq(current, &self.stream))
            {
                streams.remove(&self.stream.owner);
            }
        }
    }
}

impl Drop for RegisteredAiAgentChild {
    fn drop(&mut self) {
        if let Err(error) = stop_child(&self.child).and_then(|_| wait_child(&self.child)) {
            eprintln!("AI process cleanup failed: {error}");
        }
        if let Some(stream) = &self.stream {
            stream.detach(&self.child);
        }
    }
}

impl RegisteredAiAgentChild {
    pub(crate) fn wait(&self) -> Result<ExitStatus, String> {
        wait_child(&self.child)
    }
}

#[cfg(test)]
pub(crate) fn with_stream_owner<T>(
    owner: StreamOwner,
    run: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    with_stream_reservation(StreamReservation::new(owner)?, run)
}

pub(crate) fn with_stream_reservation<T>(
    reservation: StreamReservation,
    run: impl FnOnce() -> Result<T, String>,
) -> Result<T, String> {
    let guard = reservation.enter()?;
    let result = run();
    drop(guard);
    drop(reservation);
    result
}

fn reserve_stream(stream: &Arc<ActiveStream>) -> Result<(), String> {
    let mut streams = active_streams().lock().map_err(|_| registry_error())?;
    if streams.contains_key(&stream.owner) {
        return Err("Invalid AI agent stream id".into());
    }
    streams.insert(stream.owner.clone(), stream.clone());
    Ok(())
}

pub(crate) fn register_current_stream_child(
    child: Child,
) -> Result<RegisteredAiAgentChild, String> {
    let stream = CURRENT_STREAM.with(|cell| cell.borrow().clone());
    let registered = RegisteredAiAgentChild {
        stream,
        child: Arc::new(Mutex::new(child)),
    };
    if let Some(stream) = &registered.stream {
        stream.attach(&registered.child)?;
    }
    Ok(registered)
}

pub(crate) fn abort_stream(owner: &StreamOwner) -> Result<bool, String> {
    let stream = active_streams()
        .lock()
        .map_err(|_| registry_error())?
        .get(owner)
        .cloned();
    match stream {
        Some(stream) => stream.cancel(),
        None => Ok(false),
    }
}

pub(crate) fn abort_window_streams(window_label: &str) -> Result<usize, String> {
    cancel_matching_streams(Some(window_label))
}

fn cancel_matching_streams(window_label: Option<&str>) -> Result<usize, String> {
    let streams: Vec<_> = active_streams()
        .lock()
        .map_err(|_| registry_error())?
        .values()
        .filter(|stream| {
            window_label.is_none() || window_label == Some(stream.owner.window_label())
        })
        .cloned()
        .collect();
    streams.iter().try_fold(0, |count, stream| {
        stream
            .cancel()
            .map(|cancelled| count + usize::from(cancelled))
    })
}

#[cfg(desktop)]
pub(crate) fn handle_run_event(event: &tauri::RunEvent) {
    let result = match event {
        tauri::RunEvent::WindowEvent {
            label,
            event: tauri::WindowEvent::Destroyed,
            ..
        } => abort_window_streams(label),
        tauri::RunEvent::Exit => cancel_matching_streams(None),
        _ => Ok(0),
    };
    if let Err(error) = result {
        eprintln!("AI lifecycle cleanup failed: {error}");
    }
}

fn stop_child(child: &SharedChild) -> Result<bool, String> {
    let mut process = child.lock().map_err(|_| process_error())?;
    if process
        .try_wait()
        .map_err(|error| format!("Failed to inspect AI agent process: {error}"))?
        .is_some()
    {
        return Ok(false);
    }
    process
        .kill()
        .map_err(|error| format!("Failed to stop AI agent process: {error}"))?;
    Ok(true)
}

fn wait_child(child: &SharedChild) -> Result<ExitStatus, String> {
    loop {
        let status = child
            .lock()
            .map_err(|_| process_error())?
            .try_wait()
            .map_err(|error| format!("Wait failed: {error}"))?;
        if let Some(status) = status {
            return Ok(status);
        }
        std::thread::sleep(Duration::from_millis(10));
    }
}

fn active_streams() -> &'static Mutex<StreamRegistry> {
    ACTIVE_STREAMS.get_or_init(|| Mutex::new(HashMap::new()))
}
fn registry_error() -> String {
    "AI agent process registry lock was poisoned".into()
}
fn process_error() -> String {
    "AI agent process lock was poisoned".into()
}

#[cfg(test)]
#[path = "ai_agent_processes/ownership_tests.rs"]
mod ownership_tests;
