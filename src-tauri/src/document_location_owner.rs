use std::process::Command;

pub(super) fn exited(name: &str) -> bool {
    let Some((pid, token)) = name
        .strip_prefix("owner-")
        .and_then(|value| value.split_once('-'))
    else {
        return false;
    };
    if uuid::Uuid::parse_str(token).is_err() {
        return false;
    }
    pid.parse::<u32>()
        .ok()
        .filter(|pid| *pid > 0)
        .is_some_and(process_exited)
}

#[cfg(unix)]
pub(super) fn process_exited(pid: u32) -> bool {
    let Ok(output) = Command::new("/bin/ps")
        .args(["-p", &pid.to_string(), "-o", "pid="])
        .output()
    else {
        return false;
    };
    output.status.code() == Some(1) && output.stdout.is_empty() && output.stderr.is_empty()
}

#[cfg(windows)]
pub(super) fn process_exited(pid: u32) -> bool {
    use std::os::windows::process::CommandExt;
    let Ok(output) = Command::new("tasklist")
        .creation_flags(0x08000000)
        .args(["/FO", "CSV", "/NH"])
        .output()
    else {
        return false;
    };
    let field = format!(",\"{pid}\",");
    let own_field = format!(",\"{}\",", std::process::id());
    let rows = String::from_utf8_lossy(&output.stdout);
    output.status.success()
        && output.stderr.is_empty()
        && rows.contains(&own_field)
        && !rows.contains(&field)
}

#[cfg(not(any(unix, windows)))]
pub(super) fn process_exited(_pid: u32) -> bool {
    false
}
