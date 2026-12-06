use objc2::runtime::{AnyObject, Imp, Sel};
use objc2::{msg_send, sel, MainThreadMarker};
use objc2_app_kit::NSApplication;
use std::sync::OnceLock;
use tauri::Manager;

static APP: OnceLock<tauri::AppHandle> = OnceLock::new();

// Tao's delegate currently exposes applicationWillTerminate, but not
// applicationShouldTerminate. Dock Quit / Cmd+Q otherwise bypass ExitRequested.
pub(super) fn install(app: &tauri::AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let marker = MainThreadMarker::new().ok_or("Exit delegate must install on the main thread")?;
    let native = NSApplication::sharedApplication(marker);
    // SAFETY: NSApplication owns its delegate throughout the application lifetime.
    let delegate: *mut AnyObject = unsafe { msg_send![&native, delegate] };
    let delegate = unsafe { delegate.as_ref() }.ok_or("Missing native application delegate")?;
    let selector = sel!(applicationShouldTerminate:);
    let class = delegate.class();
    if class.instance_method(selector).is_some() {
        return Err("Native termination delegate already installed; refusing to replace it".into());
    }
    APP.set(app.clone())
        .map_err(|_| "Exit delegate already initialized")?;
    // SAFETY: this callback matches NSUInteger(id, SEL, id), encoded Q@:@ on
    // supported 64-bit macOS targets. Adding the missing selector preserves all
    // existing Tao delegate methods, including applicationWillTerminate.
    let implementation: Imp = unsafe {
        std::mem::transmute(
            should_terminate
                as unsafe extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> usize,
        )
    };
    let installed = unsafe {
        objc2::ffi::class_addMethod(
            (class as *const objc2::runtime::AnyClass).cast_mut(),
            selector,
            implementation,
            c"Q@:@".as_ptr(),
        )
    };
    if !installed.as_bool() {
        return Err("Failed to install native termination delegate".into());
    }
    Ok(())
}

unsafe extern "C-unwind" fn should_terminate(
    _this: *mut AnyObject,
    _selector: Sel,
    _sender: *mut AnyObject,
) -> usize {
    let Some(app) = APP.get() else {
        return 0;
    }; // NSTerminateCancel
    if app
        .state::<super::DocumentExitState>()
        .approved
        .load(std::sync::atomic::Ordering::Acquire)
    {
        return 1; // NSTerminateNow: saves and process cleanup already completed
    }
    log::info!("Native macOS quit routed through document exit coordinator");
    app.exit(0); // Queue Tauri ExitRequested; do not block AppKit while renderers save.
    0
}
