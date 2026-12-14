#[derive(PartialEq, serde::Serialize)]
struct Point {
    x: i32,
    y: i32,
}

#[derive(PartialEq, serde::Serialize)]
struct DesktopWindow {
    monitor: Point,
    bounds: Bounds,
    captioned: bool,
    maximized: bool,
}

#[derive(PartialEq, serde::Serialize)]
struct Bounds {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

#[derive(Default, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopSnapshot {
    windows: Vec<DesktopWindow>,
    exclusive_monitor: Option<Point>,
    pointer: Option<Point>,
    pointer_restricted: bool,
}

#[tauri::command]
pub fn desktop_snapshot(window: tauri::WebviewWindow) -> DesktopSnapshot {
    #[cfg(windows)]
    if let Ok(hwnd) = window.hwnd() {
        return win32::snapshot(windows::Win32::Foundation::HWND(hwnd.0));
    }

    let _ = window;
    DesktopSnapshot::default()
}

#[cfg(windows)]
pub fn watch(app: tauri::AppHandle) {
    use std::time::Duration;
    use tauri::{Emitter, Manager};

    std::thread::spawn(move || {
        let mut previous = None;
        while let Some(window) = app.get_webview_window("island") {
            let current = desktop_snapshot(window);
            if previous.as_ref() != Some(&current)
                && app.emit("desktop://snapshot", &current).is_ok()
            {
                previous = Some(current);
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    });
}

#[cfg(not(windows))]
pub fn watch(_app: tauri::AppHandle) {}

#[cfg(windows)]
mod win32 {
    use super::{Bounds, DesktopSnapshot, DesktopWindow, Point};
    use std::ffi::c_void;
    use std::mem::size_of;
    use windows::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows::Win32::Graphics::Dwm::{
        DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute,
    };
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MONITOR_DEFAULTTONULL, MONITORINFO, MonitorFromWindow,
    };
    use windows::Win32::UI::Shell::{QUNS_RUNNING_D3D_FULL_SCREEN, SHQueryUserNotificationState};
    use windows::Win32::UI::WindowsAndMessaging::{
        CURSOR_SHOWING, CURSORINFO, EnumWindows, GUITHREADINFO, GWL_EXSTYLE, GWL_STYLE,
        GetClassNameW, GetClipCursor, GetCursorInfo, GetForegroundWindow, GetGUIThreadInfo,
        GetShellWindow, GetSystemMetrics, GetWindowLongW, GetWindowRect, IsIconic, IsWindowVisible,
        IsZoomed, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN,
        WS_CAPTION, WS_EX_APPWINDOW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
    };
    use windows::core::BOOL;

    struct WindowList {
        island: HWND,
        shell: HWND,
        windows: Vec<DesktopWindow>,
    }

    pub(super) fn snapshot(island: HWND) -> DesktopSnapshot {
        let foreground = unsafe { GetForegroundWindow() };
        let mut list = WindowList {
            island,
            shell: unsafe { GetShellWindow() },
            windows: Vec::new(),
        };
        unsafe {
            let _ = EnumWindows(
                Some(collect_window),
                LPARAM((&mut list as *mut WindowList) as isize),
            );
        }

        let mut cursor = CURSORINFO {
            cbSize: size_of::<CURSORINFO>() as u32,
            ..Default::default()
        };
        let pointer = unsafe { GetCursorInfo(&mut cursor) }.ok().map(|()| Point {
            x: cursor.ptScreenPos.x,
            y: cursor.ptScreenPos.y,
        });
        let hidden = pointer.is_some() && cursor.flags != CURSOR_SHOWING;

        let mut thread = GUITHREADINFO {
            cbSize: size_of::<GUITHREADINFO>() as u32,
            ..Default::default()
        };
        let captured =
            unsafe { GetGUIThreadInfo(0, &mut thread) }.is_ok() && !thread.hwndCapture.is_invalid();

        DesktopSnapshot {
            windows: list.windows,
            exclusive_monitor: if foreground != island
                && unsafe { SHQueryUserNotificationState() } == Ok(QUNS_RUNNING_D3D_FULL_SCREEN)
            {
                window_monitor(foreground)
            } else {
                None
            },
            pointer,
            pointer_restricted: hidden
                || (!foreground.is_invalid()
                    && foreground != island
                    && (captured || cursor_clipped())),
        }
    }

    fn window_monitor(hwnd: HWND) -> Option<Point> {
        if hwnd.is_invalid() {
            return None;
        }
        let mut monitor = MONITORINFO {
            cbSize: size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        unsafe { GetMonitorInfoW(MonitorFromWindow(hwnd, MONITOR_DEFAULTTONULL), &mut monitor) }
            .as_bool()
            .then_some(Point {
                x: monitor.rcMonitor.left,
                y: monitor.rcMonitor.top,
            })
    }

    fn cursor_clipped() -> bool {
        let mut clip = RECT::default();
        unsafe {
            if GetClipCursor(&mut clip).is_err() {
                return false;
            }
            let x = GetSystemMetrics(SM_XVIRTUALSCREEN);
            let y = GetSystemMetrics(SM_YVIRTUALSCREEN);
            clip.left > x
                || clip.top > y
                || clip.right < x + GetSystemMetrics(SM_CXVIRTUALSCREEN)
                || clip.bottom < y + GetSystemMetrics(SM_CYVIRTUALSCREEN)
        }
    }

    unsafe extern "system" fn collect_window(hwnd: HWND, parameter: LPARAM) -> BOOL {
        let list = unsafe { &mut *(parameter.0 as *mut WindowList) };
        if hwnd != list.island
            && hwnd != list.shell
            && let Some(window) = describe_window(hwnd)
        {
            list.windows.push(window);
        }
        true.into()
    }

    fn describe_window(hwnd: HWND) -> Option<DesktopWindow> {
        unsafe {
            if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
                return None;
            }
            let extended_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if extended_style & WS_EX_TRANSPARENT.0 != 0 {
                return None;
            }
            if extended_style & WS_EX_APPWINDOW.0 == 0
                && extended_style & (WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) != 0
            {
                return None;
            }

            let mut class = [0u16; 64];
            let length = GetClassNameW(hwnd, &mut class) as usize;
            if matches!(
                String::from_utf16_lossy(&class[..length]).as_str(),
                "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
            ) {
                return None;
            }

            let mut cloaked = 0u32;
            let _ = DwmGetWindowAttribute(
                hwnd,
                DWMWA_CLOAKED,
                (&mut cloaked as *mut u32).cast::<c_void>(),
                size_of::<u32>() as u32,
            );
            if cloaked != 0 {
                return None;
            }

            let mut rect = RECT::default();
            if DwmGetWindowAttribute(
                hwnd,
                DWMWA_EXTENDED_FRAME_BOUNDS,
                (&mut rect as *mut RECT).cast::<c_void>(),
                size_of::<RECT>() as u32,
            )
            .is_err()
            {
                GetWindowRect(hwnd, &mut rect).ok()?;
            }
            if rect.right <= rect.left || rect.bottom <= rect.top {
                return None;
            }

            Some(DesktopWindow {
                monitor: window_monitor(hwnd)?,
                bounds: Bounds {
                    x: rect.left,
                    y: rect.top,
                    width: rect.right - rect.left,
                    height: rect.bottom - rect.top,
                },
                captioned: GetWindowLongW(hwnd, GWL_STYLE) as u32 & WS_CAPTION.0 == WS_CAPTION.0,
                maximized: IsZoomed(hwnd).as_bool(),
            })
        }
    }
}
