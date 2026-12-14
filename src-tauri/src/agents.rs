use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::Deserialize;
use serde_json::{Value, json};

const EVENT: &str = "agents://inbox";
const MAX_INPUT: u64 = 8 * 1024 * 1024;
const DROPPED_FIELDS: [&str; 2] = ["tool_response", "transcript_path"];

pub fn data_dir() -> Option<PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(|root| PathBuf::from(root).join("Dyo"))
}

fn inbox_dir() -> Option<PathBuf> {
    data_dir().map(|root| root.join("inbox"))
}

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|elapsed| elapsed.as_millis() as u64)
        .unwrap_or_default()
}

pub fn write_atomically(path: &Path, contents: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let temporary = path.with_extension(format!("{}.tmp", std::process::id()));
    std::fs::write(&temporary, contents)?;
    std::fs::rename(&temporary, path)
}

fn read_input() -> Vec<u8> {
    let mut input = Vec::new();
    let _ = std::io::stdin().take(MAX_INPUT).read_to_end(&mut input);
    input
}

fn record_hook(agent: &str) {
    let Ok(Value::Object(mut payload)) = serde_json::from_slice(&read_input()) else {
        return;
    };
    for field in DROPPED_FIELDS {
        payload.remove(field);
    }

    let at = now_ms();
    let envelope = json!({
        "agent": agent,
        "at": at,
        "window": terminal::window(),
        "payload": payload,
    });
    if let Some(inbox) = inbox_dir() {
        let path = inbox.join(format!("{at}-{}.json", std::process::id()));
        let _ = write_atomically(&path, envelope.to_string().as_bytes());
    }
}

fn record_status(echo: bool) {
    let input = read_input();
    // A session reports no limits before its first answer; keep the last reading then.
    let payload = serde_json::from_slice::<Value>(&input)
        .ok()
        .filter(|payload| payload.get("rate_limits").is_some());
    if let (Some(payload), Some(root)) = (payload, data_dir()) {
        let envelope = json!({ "at": now_ms(), "payload": payload });
        let _ = write_atomically(
            &root.join("claude-status.json"),
            envelope.to_string().as_bytes(),
        );
    }
    if echo {
        let _ = std::io::stdout().write_all(&input);
    }
}

/// Handles the modes agents call from hooks and the status line. Returns false to start the app.
pub fn run_cli() -> bool {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    match arguments.first().map(String::as_str) {
        Some("hook") => {
            if let Some(agent) = arguments.get(1) {
                record_hook(agent);
            }
            true
        }
        Some("statusline") => {
            record_status(arguments.get(1).map(String::as_str) != Some("--quiet"));
            true
        }
        _ => false,
    }
}

fn pending() -> Vec<PathBuf> {
    let Some(entries) = inbox_dir().and_then(|inbox| std::fs::read_dir(inbox).ok()) else {
        return Vec::new();
    };
    let mut files: Vec<PathBuf> = entries
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| {
            path.extension()
                .is_some_and(|extension| extension == "json")
        })
        .collect();
    files.sort();
    files
}

#[tauri::command]
pub fn agent_events_drain() -> Vec<String> {
    pending()
        .into_iter()
        .filter_map(|path| {
            let contents = std::fs::read_to_string(&path).ok();
            let _ = std::fs::remove_file(path);
            contents
        })
        .collect()
}

#[tauri::command]
pub fn agent_focus(window: i64) -> bool {
    terminal::focus(window)
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ConfigTarget {
    ClaudeSettings,
    CodexHooks,
}

impl ConfigTarget {
    fn path(self) -> Result<PathBuf, String> {
        let home = std::env::var_os("USERPROFILE")
            .or_else(|| std::env::var_os("HOME"))
            .map(PathBuf::from)
            .ok_or("pasta do usuário não encontrada")?;

        Ok(match self {
            Self::ClaudeSettings => home.join(".claude").join("settings.json"),
            Self::CodexHooks => home.join(".codex").join("hooks.json"),
        })
    }
}

#[tauri::command]
pub fn agent_config_read(target: ConfigTarget) -> Result<Option<String>, String> {
    match std::fs::read_to_string(target.path()?) {
        Ok(contents) => Ok(Some(contents)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
pub fn agent_config_write(target: ConfigTarget, contents: String) -> Result<(), String> {
    let path = target.path()?;
    let backup = path.with_extension("json.dyo-backup");
    if path.exists() && !backup.exists() {
        std::fs::copy(&path, backup).map_err(|error| error.to_string())?;
    }
    write_atomically(&path, contents.as_bytes()).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn agent_executable() -> Result<String, String> {
    std::env::current_exe()
        .map(|path| path.to_string_lossy().replace('\\', "/"))
        .map_err(|error| error.to_string())
}

pub fn watch(app: tauri::AppHandle) {
    use tauri::Emitter;

    std::thread::spawn(move || {
        let mut announced = Vec::new();
        loop {
            let current = pending();
            if current != announced && (current.is_empty() || app.emit(EVENT, ()).is_ok()) {
                announced = current;
            }
            std::thread::sleep(Duration::from_millis(250));
        }
    });
}

#[cfg(windows)]
mod terminal {
    use std::collections::HashMap;

    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM};
    use windows::Win32::System::Console::GetConsoleWindow;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GW_OWNER, GetWindow, GetWindowTextLengthW, GetWindowThreadProcessId, IsIconic,
        IsWindow, IsWindowVisible, SW_RESTORE, SetForegroundWindow, ShowWindow,
    };
    use windows::core::BOOL;

    struct Process {
        parent: u32,
        name: String,
    }

    fn processes() -> HashMap<u32, Process> {
        let mut found = HashMap::new();
        let Ok(snapshot) = (unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) }) else {
            return found;
        };
        let mut entry = PROCESSENTRY32W {
            dwSize: size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        let mut next = unsafe { Process32FirstW(snapshot, &mut entry) };
        while next.is_ok() {
            let length = entry.szExeFile.iter().position(|unit| *unit == 0);
            found.insert(
                entry.th32ProcessID,
                Process {
                    parent: entry.th32ParentProcessID,
                    name: String::from_utf16_lossy(&entry.szExeFile[..length.unwrap_or(0)])
                        .to_ascii_lowercase(),
                },
            );
            next = unsafe { Process32NextW(snapshot, &mut entry) };
        }
        let _ = unsafe { CloseHandle(snapshot) };
        found
    }

    fn visible(hwnd: HWND) -> bool {
        unsafe {
            IsWindowVisible(hwnd).as_bool()
                && GetWindow(hwnd, GW_OWNER).is_err()
                && GetWindowTextLengthW(hwnd) > 0
        }
    }

    unsafe extern "system" fn collect(hwnd: HWND, parameter: LPARAM) -> BOOL {
        let windows = unsafe { &mut *(parameter.0 as *mut Vec<(u32, HWND)>) };
        if visible(hwnd) {
            let mut process = 0;
            unsafe { GetWindowThreadProcessId(hwnd, Some(&mut process)) };
            windows.push((process, hwnd));
        }
        true.into()
    }

    /// The window of the terminal or editor that started this process.
    pub fn window() -> Option<i64> {
        let console = unsafe { GetConsoleWindow() };
        if !console.is_invalid() && visible(console) {
            return Some(console.0 as i64);
        }

        let mut windows: Vec<(u32, HWND)> = Vec::new();
        let _ = unsafe {
            EnumWindows(
                Some(collect),
                LPARAM((&mut windows as *mut Vec<(u32, HWND)>) as isize),
            )
        };
        let processes = processes();
        let mut current = std::process::id();
        for _ in 0..12 {
            current = processes.get(&current)?.parent;
            if processes.get(&current)?.name == "explorer.exe" {
                return None;
            }
            if let Some((_, hwnd)) = windows.iter().find(|(process, _)| *process == current) {
                return Some(hwnd.0 as i64);
            }
        }
        None
    }

    pub fn focus(window: i64) -> bool {
        let hwnd = HWND(window as *mut std::ffi::c_void);
        unsafe {
            if !IsWindow(Some(hwnd)).as_bool() {
                return false;
            }
            if IsIconic(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            SetForegroundWindow(hwnd).as_bool()
        }
    }
}

#[cfg(not(windows))]
mod terminal {
    pub fn window() -> Option<i64> {
        None
    }

    pub fn focus(_window: i64) -> bool {
        false
    }
}
