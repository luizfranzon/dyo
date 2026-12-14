#[cfg(windows)]
#[derive(Clone, Copy, serde::Deserialize)]
pub struct WindowBounds {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

#[cfg(windows)]
#[tauri::command]
pub fn island_set_bounds(
    window: tauri::WebviewWindow,
    x: i32,
    y: i32,
    width: i32,
    height: i32,
    viewport: Option<WindowBounds>,
) -> Result<bool, String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{CreateRectRgn, DeleteObject, SetWindowRgn};

    let handle = HWND(window.hwnd().map_err(|error| error.to_string())?.0);
    let visible = WindowBounds {
        x,
        y,
        width,
        height,
    };
    let Some(viewport) = viewport else {
        set_window_position(handle, visible)?;
        return Ok(false);
    };

    // Leave the WebView's origin and viewport intact. Windows clips painting and
    // pointer input to the smaller region when the visible island shrinks.
    let left = x - viewport.x;
    let top = y - viewport.y;
    let region = unsafe { CreateRectRgn(left, top, left + width, top + height) };
    if region.is_invalid() {
        return Err("Falha ao criar a região da janela da Island".into());
    }

    if let Err(error) = set_window_position(handle, viewport) {
        unsafe {
            let _ = DeleteObject(region.into());
        }
        return Err(error);
    }
    if unsafe { SetWindowRgn(handle, Some(region), true) } == 0 {
        unsafe {
            let _ = DeleteObject(region.into());
        }
        return Err("Falha ao limitar a região da janela da Island".into());
    }

    Ok(true)
}

#[cfg(windows)]
fn set_window_position(
    handle: windows::Win32::Foundation::HWND,
    bounds: WindowBounds,
) -> Result<(), String> {
    use windows::Win32::Foundation::RECT;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowRect, SWP_NOACTIVATE, SWP_NOZORDER, SetWindowPos,
    };

    let mut current = RECT::default();
    unsafe { GetWindowRect(handle, &mut current) }.map_err(|error| error.message())?;
    if current.left == bounds.x
        && current.top == bounds.y
        && current.right - current.left == bounds.width
        && current.bottom - current.top == bounds.height
    {
        return Ok(());
    }

    unsafe {
        SetWindowPos(
            handle,
            None,
            bounds.x,
            bounds.y,
            bounds.width,
            bounds.height,
            SWP_NOZORDER | SWP_NOACTIVATE,
        )
    }
    .map_err(|error| error.message())
}

#[cfg(not(windows))]
#[tauri::command]
pub fn island_set_bounds(
    window: tauri::WebviewWindow,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
) -> Result<bool, String> {
    window
        .set_size(tauri::PhysicalSize::new(width, height))
        .and_then(|()| window.set_position(tauri::PhysicalPosition::new(x, y)))
        .map(|()| false)
        .map_err(|error| error.to_string())
}
