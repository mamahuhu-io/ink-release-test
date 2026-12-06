use std::collections::HashMap;
use std::io;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};

mod process;

#[derive(Default)]
struct TaskState {
    cancelled: Arc<AtomicBool>,
    merging: bool,
}

#[derive(Default)]
struct State {
    closing: bool,
    next_id: u64,
    tasks: HashMap<u64, TaskState>,
}

#[derive(Default)]
pub(crate) struct SyncRuntime {
    state: Mutex<State>,
    idle: Condvar,
}

pub(crate) struct SyncTask {
    runtime: Arc<SyncRuntime>,
    id: u64,
    cancelled: Arc<AtomicBool>,
    started: Instant,
}

pub(crate) fn runtime() -> &'static Arc<SyncRuntime> {
    static RUNTIME: OnceLock<Arc<SyncRuntime>> = OnceLock::new();
    RUNTIME.get_or_init(|| Arc::new(SyncRuntime::default()))
}

pub(crate) fn network_timeout() -> Duration {
    let seconds = std::env::var("INK_GIT_NETWORK_TIMEOUT_SECONDS")
        .ok()
        .and_then(|value| value.parse::<u64>().ok())
        .filter(|seconds| (1..=3600).contains(seconds))
        .unwrap_or(120);
    Duration::from_secs(seconds)
}

fn cancelled_error() -> io::Error {
    io::Error::new(
        io::ErrorKind::Interrupted,
        "Git synchronization cancelled for application exit",
    )
}

impl SyncRuntime {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
    }

    pub(crate) fn start(self: &Arc<Self>) -> io::Result<SyncTask> {
        let mut state = self.lock();
        if state.closing {
            return Err(cancelled_error());
        }
        state.next_id += 1;
        let id = state.next_id;
        let task = TaskState::default();
        let cancelled = task.cancelled.clone();
        state.tasks.insert(id, task);
        log::debug!("Git sync task {id} started");
        Ok(SyncTask {
            runtime: self.clone(),
            id,
            cancelled,
            started: Instant::now(),
        })
    }

    pub(crate) fn begin_shutdown(&self) {
        let mut state = self.lock();
        state.closing = true;
        for task in state.tasks.values().filter(|task| !task.merging) {
            task.cancelled.store(true, Ordering::Release);
        }
    }

    pub(crate) fn resume(&self) {
        self.lock().closing = false;
    }

    pub(crate) fn wait_idle(&self, timeout: Duration) -> bool {
        let (state, _) = self
            .idle
            .wait_timeout_while(self.lock(), timeout, |state| !state.tasks.is_empty())
            .unwrap_or_else(|poison| poison.into_inner());
        state.tasks.is_empty()
    }
}

impl SyncTask {
    pub(crate) fn begin_merge(&self) -> io::Result<()> {
        let mut state = self.runtime.lock();
        if state.closing || self.cancelled.load(Ordering::Acquire) {
            return Err(cancelled_error());
        }
        let task = state.tasks.get_mut(&self.id).ok_or_else(cancelled_error)?;
        task.merging = true;
        log::debug!("Git sync task {} entering merge", self.id);
        Ok(())
    }

    pub(crate) fn network_output(
        &self,
        command: std::process::Command,
        timeout: Duration,
    ) -> io::Result<std::process::Output> {
        log::debug!("Git sync task {} entering network phase", self.id);
        process::output(command, &self.cancelled, timeout)
    }
}

impl Drop for SyncTask {
    fn drop(&mut self) {
        self.runtime.lock().tasks.remove(&self.id);
        self.runtime.idle.notify_all();
        log::debug!(
            "Git sync task {} finished after {:?}",
            self.id,
            self.started.elapsed()
        );
    }
}

#[cfg(test)]
mod tests;
