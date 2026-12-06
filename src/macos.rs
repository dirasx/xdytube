use crate::ui::app::{Route, navigate_in_current_tab, restore_window};
use crate::ui::pages::settings::Section;
use gpui_kit::*;
use objc2::rc::Retained;
use objc2_app_kit::{NSRunningApplication, NSView, NSWindow, NSWindowButton, NSWindowStyleMask, NSWorkspace, NSWorkspaceOpenConfiguration};
use objc2_foundation::{NSArray, NSBundle, NSError, NSString, NSURL};
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::ffi::OsString;
use std::path::Path;

pub(crate) mod media_keys;

/// Open a separate browser instance through Launch Services. A direct spawn
/// makes macOS attribute some of Chrome's own App Management checks to xdytube.
/// Call from a worker so the main thread can run the AppKit launch.
pub(crate) fn launch_browser_instance(bundle: &Path, args: Vec<String>) -> anyhow::Result<Retained<NSRunningApplication>> {
    let bundle = bundle.to_str().ok_or_else(|| anyhow::anyhow!("Browser application path is not UTF-8"))?.to_owned();
    let (reply, launch) = std::sync::mpsc::sync_channel(1);
    dispatch2::DispatchQueue::main().exec_async(move || {
        let url = NSURL::fileURLWithPath(&NSString::from_str(&bundle));
        let config = NSWorkspaceOpenConfiguration::configuration();
        config.setCreatesNewApplicationInstance(true);
        let args = args.iter().map(|arg| NSString::from_str(arg)).collect::<Vec<_>>();
        config.setArguments(&NSArray::from_retained_slice(&args));
        let completion = block2::RcBlock::new(move |app: *mut NSRunningApplication, error: *mut NSError| {
            // SAFETY: AppKit supplies live objects for this callback and either pointer can be null.
            let result = unsafe { Retained::retain(app) }.ok_or_else(|| {
                unsafe { error.as_ref() }.map_or_else(
                    || "Could not open the browser".into(),
                    |error| error.localizedDescription().to_string(),
                )
            });
            if let Err(std::sync::mpsc::TrySendError::Disconnected(Ok(app))) = reply.try_send(result) {
                // The worker timed out before AppKit finished opening this new instance.
                app.forceTerminate();
            }
        });
        NSWorkspace::sharedWorkspace().openApplicationAtURL_configuration_completionHandler(&url, &config, Some(&completion));
    });
    launch.recv_timeout(std::time::Duration::from_secs(20))
        .map_err(|error| anyhow::anyhow!("Could not start the browser: {error}"))?
        .map_err(anyhow::Error::msg)
}

pub fn default_web_browser() -> Option<(String, String)> {
    let url = NSURL::URLWithString(&NSString::from_str("https://example.com/"))?;
    let app = NSWorkspace::sharedWorkspace().URLForApplicationToOpenURL(&url)?;
    let identifier = NSBundle::bundleWithURL(&app)?.bundleIdentifier()?.to_string();
    let name = app.URLByDeletingPathExtension()?.lastPathComponent()?.to_string();
    Some((name, identifier))
}

pub fn homebrew_prefix() -> &'static Path {
    Path::new("/opt/homebrew")
}

/// Finder launches do not inherit the shell's Homebrew paths.
pub fn path_with_homebrew() -> Option<OsString> {
    let path = std::env::var_os("PATH").unwrap_or_default();
    let mut paths: Vec<_> = std::env::split_paths(&path).filter(|dir| !dir.as_os_str().is_empty()).collect();
    let bin = homebrew_prefix().join("bin");
    if paths.contains(&bin) || !bin.is_dir() {
        return None;
    }
    paths.push(bin);
    std::env::join_paths(paths).ok()
}

pub fn native_window(window: &Window) -> Option<Retained<NSWindow>> {
    let handle = HasWindowHandle::window_handle(window).ok()?;
    let RawWindowHandle::AppKit(handle) = handle.as_raw() else { return None };
    // SAFETY: GPUI's live AppKit window handle points to its NSView on the main thread.
    let view = unsafe { handle.ns_view.cast::<NSView>().as_ref() };
    view.window()
}

pub fn configure_pip_window(window: &Window) {
    if let Some(window) = native_window(window) {
        // GPUI omits the resize style for titlebar-less macOS windows.
        window.setStyleMask(window.styleMask() | NSWindowStyleMask::Resizable);
        if let Some(zoom) = window.standardWindowButton(NSWindowButton::ZoomButton) {
            zoom.setHidden(true);
        }
        window.setHidesOnDeactivate(false);
    }
}

actions!(streamtube, [About, Settings, Quit]);

pub fn init_menu(main_window: AnyWindowHandle, cx: &mut App) {
    cx.on_action(move |_: &About, cx| {
        open_settings(main_window, Route::Settings(Section::About), cx)
    });
    cx.on_action(move |_: &Settings, cx| open_settings(main_window, Route::settings(), cx));
    cx.on_action(move |_: &Quit, cx| {
        let _ = main_window.update(cx, |_, window, cx| {
            crate::save_window_bounds(window);
            crate::player::controller::player(cx).update(cx, |p, _| p.save_progress(true));
        });
        cx.quit();
    });
    cx.bind_keys([
        KeyBinding::new("cmd-,", Settings, None),
        KeyBinding::new("cmd-q", Quit, None),
    ]);
    cx.set_menus([Menu::new("xdytube").items([
        MenuItem::action("About", About),
        MenuItem::separator(),
        MenuItem::action("Settings", Settings),
        MenuItem::separator(),
        MenuItem::action("Quit xdytube", Quit),
    ])]);
}

fn open_settings(main_window: AnyWindowHandle, route: Route, cx: &mut App) {
    // A menu action can be dispatched while its originating window is being updated.
    cx.defer(move |cx| {
        let _ = main_window.update(cx, |_, window, cx| {
            restore_window(window);
            window.activate_window();
            navigate_in_current_tab(route, window, cx);
        });
    });
}

#[cfg(test)]
mod tests {
    use super::{About, Settings, init_menu};
    use gpui::{AsKeystroke, Empty, Keystroke, OwnedMenuItem, TestAppContext};

    #[gpui::test]
    fn stream_tube_menu_registers_about_and_settings(cx: &mut TestAppContext) {
        let main_window = cx.add_window(|_, _| Empty);
        cx.update(|cx| init_menu(main_window.into(), cx));

        let menus = cx.read(|cx| cx.get_menus().expect("application menus"));
        let menu = menus
            .iter()
            .find(|menu| menu.name == "xdytube")
            .expect("xdytube menu");
        assert!(menu.items.iter().any(|item| matches!(item,
            OwnedMenuItem::Action { name, action, disabled: false, .. }
            if name == "About" && action.as_any().is::<About>()
        )));
        assert!(menu.items.iter().any(|item| matches!(item,
            OwnedMenuItem::Action { name, action, disabled: false, .. }
            if name == "Settings" && action.as_any().is::<Settings>()
        )));

        main_window
            .update(cx, |_, window, _| {
                let bindings = window.bindings_for_action(&Settings);
                let [binding] = bindings.as_slice() else {
                    panic!("expected one Settings binding")
                };
                let [shortcut] = binding.keystrokes() else {
                    panic!("expected a single keystroke")
                };
                assert_eq!(shortcut.as_keystroke(), &Keystroke::parse("cmd-,").unwrap());
            })
            .unwrap();
    }
}
