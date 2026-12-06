use std::io::{self, Read, Seek};
use std::process::{Child, Command, Output, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

pub(super) fn output(
    mut command: Command,
    cancelled: &AtomicBool,
    timeout: Duration,
) -> io::Result<Output> {
    if cancelled.load(Ordering::Acquire) {
        return Err(super::cancelled_error());
    }
    let capture = OutputCapture::attach(&mut command)?;
    isolate(&mut command);
    let mut child = command.spawn()?;
    let status = wait(&mut child, cancelled, timeout)?;
    capture.finish(status)
}

struct OutputCapture {
    stdout: std::fs::File,
    stderr: std::fs::File,
}

impl OutputCapture {
    fn attach(command: &mut Command) -> io::Result<Self> {
        // File-backed capture cannot deadlock on inherited or full pipes.
        let stdout = tempfile::tempfile()?;
        let stderr = tempfile::tempfile()?;
        command
            .stdout(Stdio::from(stdout.try_clone()?))
            .stderr(Stdio::from(stderr.try_clone()?));
        Ok(Self { stdout, stderr })
    }

    fn finish(mut self, status: std::process::ExitStatus) -> io::Result<Output> {
        self.stdout.rewind()?;
        self.stderr.rewind()?;
        let mut output = Output {
            status,
            stdout: Vec::new(),
            stderr: Vec::new(),
        };
        self.stdout.read_to_end(&mut output.stdout)?;
        self.stderr.read_to_end(&mut output.stderr)?;
        Ok(output)
    }
}

fn wait(
    child: &mut Child,
    cancelled: &AtomicBool,
    timeout: Duration,
) -> io::Result<std::process::ExitStatus> {
    let started = Instant::now();
    loop {
        if cancelled.load(Ordering::Acquire) || started.elapsed() >= timeout {
            stop_before_return(child);
            return Err(if cancelled.load(Ordering::Acquire) {
                super::cancelled_error()
            } else {
                io::Error::new(io::ErrorKind::TimedOut, "Git network operation timed out")
            });
        }
        match child.try_wait() {
            Ok(Some(status)) => return Ok(status),
            Ok(None) => {}
            Err(error) => {
                stop_before_return(child);
                return Err(error);
            }
        }
        std::thread::sleep(Duration::from_millis(20));
    }
}

fn stop_before_return(child: &mut Child) {
    while let Err(error) = terminate_tree(child) {
        // Fail closed: the task remains registered until its process tree is stopped.
        log::warn!("Git process cleanup failed; retaining task for retry: {error}");
        std::thread::sleep(Duration::from_secs(1));
    }
}

fn isolate(command: &mut Command) {
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        command.process_group(0);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000200); // CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
    }
}

fn terminate_tree(child: &mut Child) -> io::Result<()> {
    #[cfg(unix)]
    {
        // Keep the group leader unreaped until both signals have been sent, preventing PID reuse.
        signal_group("-TERM", child.id())?;
        std::thread::sleep(Duration::from_millis(200));
        signal_group("-KILL", child.id())?;
    }
    #[cfg(windows)]
    {
        let status = crate::hidden_command("taskkill")
            .args(["/PID", &child.id().to_string(), "/T", "/F"])
            .status()?;
        if !status.success() {
            return Err(io::Error::other("Failed to stop Git process tree"));
        }
    }
    child.wait()?;
    Ok(())
}

#[cfg(unix)]
fn signal_group(signal: &str, group: u32) -> io::Result<()> {
    let group = i32::try_from(group).map_err(|_| io::Error::other("Invalid Git process group"))?;
    let output = Command::new("/bin/kill")
        .args([signal, "--", &format!("-{group}")])
        .output()?;
    if output.status.success() || group_is_inactive(group)? {
        return Ok(());
    }
    Err(io::Error::new(
        io::ErrorKind::PermissionDenied,
        "Failed to stop owned Git process group",
    ))
}

#[cfg(unix)]
fn group_is_inactive(group: i32) -> io::Result<bool> {
    // macOS can return EPERM for a group containing only unreaped zombies after TERM.
    // Do not treat a genuine permission failure against a live process as successful cleanup.
    let output = Command::new("/bin/ps")
        .args(["-axo", "pgid=,stat="])
        .output()?;
    if !output.status.success() {
        return Err(io::Error::other("Cannot verify Git process group cleanup"));
    }
    Ok(
        !String::from_utf8_lossy(&output.stdout).lines().any(|line| {
            let mut fields = line.split_whitespace();
            let matches = fields.next().and_then(|id| id.parse::<i32>().ok()) == Some(group);
            matches && fields.next().is_some_and(|state| !state.starts_with('Z'))
        }),
    )
}
