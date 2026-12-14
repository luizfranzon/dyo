use serde::Serialize;

#[derive(Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    app: String,
    name: String,
    volume: f32,
    muted: bool,
}

#[tauri::command]
pub async fn audio_sessions() -> Result<Vec<Session>, String> {
    tauri::async_runtime::spawn_blocking(bridge::sessions)
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn audio_set_volume(app: String, volume: f32) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || bridge::set_volume(&app, volume))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn audio_set_muted(app: String, muted: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || bridge::set_muted(&app, muted))
        .await
        .map_err(|error| error.to_string())?
}

pub use bridge::watch;

#[cfg(windows)]
mod bridge {
    use std::path::Path;
    use std::time::Duration;

    use tauri::{AppHandle, Emitter};
    use windows::Win32::Foundation::{CloseHandle, S_OK};
    use windows::Win32::Media::Audio::{
        AudioSessionStateExpired, IAudioSessionControl2, IAudioSessionManager2,
        IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, eMultimedia, eRender,
    };
    use windows::Win32::Storage::FileSystem::{
        GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
    };
    use windows::Win32::System::Com::{
        CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
        QueryFullProcessImageNameW,
    };
    use windows::core::{HSTRING, Interface, PWSTR, Result, w};

    use super::Session;

    const EVENT: &str = "audio://sessions";
    const POLL: Duration = Duration::from_millis(1000);

    struct Live {
        app: String,
        name: String,
        volume: ISimpleAudioVolume,
    }

    fn com() {
        let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    }

    fn image_path(pid: u32) -> Option<String> {
        unsafe {
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
            let mut buffer = [0u16; 1024];
            let mut size = buffer.len() as u32;
            let read = QueryFullProcessImageNameW(
                process,
                PROCESS_NAME_WIN32,
                PWSTR(buffer.as_mut_ptr()),
                &mut size,
            );
            let _ = CloseHandle(process);
            read.ok()?;

            Some(String::from_utf16_lossy(&buffer[..size as usize]))
        }
    }

    fn description(path: &str) -> Option<String> {
        unsafe {
            let file = HSTRING::from(path);
            let size = GetFileVersionInfoSizeW(&file, None);
            if size == 0 {
                return None;
            }

            let mut data = vec![0u8; size as usize];
            GetFileVersionInfoW(&file, None, size, data.as_mut_ptr().cast()).ok()?;

            let mut pointer = std::ptr::null_mut();
            let mut length = 0u32;
            if !VerQueryValueW(
                data.as_ptr().cast(),
                w!("\\VarFileInfo\\Translation"),
                &mut pointer,
                &mut length,
            )
            .as_bool()
                || length < 4
            {
                return None;
            }

            let translation = std::slice::from_raw_parts(pointer as *const u16, 2);
            let key = HSTRING::from(format!(
                "\\StringFileInfo\\{:04x}{:04x}\\FileDescription",
                translation[0], translation[1]
            ));
            if !VerQueryValueW(data.as_ptr().cast(), &key, &mut pointer, &mut length).as_bool()
                || length == 0
            {
                return None;
            }

            let text = std::slice::from_raw_parts(pointer as *const u16, length as usize);
            let text = String::from_utf16_lossy(text)
                .trim_end_matches('\0')
                .trim()
                .to_owned();

            (!text.is_empty()).then_some(text)
        }
    }

    fn identify(pid: u32) -> Option<(String, String)> {
        let path = image_path(pid)?;
        let file = Path::new(&path);
        let app = file.file_name()?.to_string_lossy().to_lowercase();
        let name = description(&path).unwrap_or_else(|| {
            file.file_stem()
                .map_or(app.clone(), |stem| stem.to_string_lossy().into())
        });

        Some((app, name))
    }

    fn live() -> Result<Vec<Live>> {
        com();
        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
            let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
            let manager: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None)?;
            let sessions = manager.GetSessionEnumerator()?;
            let mut found = Vec::new();

            for index in 0..sessions.GetCount()? {
                let Ok(control) = sessions.GetSession(index) else {
                    continue;
                };
                let Ok(control) = control.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                if control.IsSystemSoundsSession() == S_OK
                    || control
                        .GetState()
                        .is_ok_and(|state| state == AudioSessionStateExpired)
                {
                    continue;
                }
                let Some((app, name)) = control.GetProcessId().ok().and_then(identify) else {
                    continue;
                };
                let Ok(volume) = control.cast::<ISimpleAudioVolume>() else {
                    continue;
                };

                found.push(Live { app, name, volume });
            }

            Ok(found)
        }
    }

    fn read() -> Result<Vec<Session>> {
        live()?
            .into_iter()
            .map(|session| unsafe {
                Ok(Session {
                    volume: session.volume.GetMasterVolume()?,
                    muted: session.volume.GetMute()?.as_bool(),
                    app: session.app,
                    name: session.name,
                })
            })
            .collect()
    }

    pub fn sessions() -> std::result::Result<Vec<Session>, String> {
        read().map_err(|error| error.message())
    }

    fn apply(
        app: &str,
        change: impl Fn(&ISimpleAudioVolume) -> Result<()>,
    ) -> std::result::Result<(), String> {
        let matching: Vec<Live> = live()
            .map_err(|error| error.message())?
            .into_iter()
            .filter(|session| session.app == app)
            .collect();
        if matching.is_empty() {
            return Err(format!("nenhuma sessão de áudio de {app}"));
        }

        matching
            .iter()
            .try_for_each(|session| change(&session.volume))
            .map_err(|error| error.message())
    }

    pub fn set_volume(app: &str, volume: f32) -> std::result::Result<(), String> {
        let level = volume.clamp(0.0, 1.0);
        apply(app, |session| unsafe {
            session.SetMasterVolume(level, std::ptr::null())
        })
    }

    pub fn set_muted(app: &str, muted: bool) -> std::result::Result<(), String> {
        apply(app, |session| unsafe {
            session.SetMute(muted, std::ptr::null())
        })
    }

    pub fn watch(app: AppHandle) {
        std::thread::spawn(move || {
            com();
            let mut last: Option<Vec<Session>> = None;

            loop {
                if let Ok(sessions) = read()
                    && last.as_ref() != Some(&sessions)
                {
                    let _ = app.emit(EVENT, &sessions);
                    last = Some(sessions);
                }
                std::thread::sleep(POLL);
            }
        });
    }
}

#[cfg(not(windows))]
mod bridge {
    use super::Session;

    pub fn sessions() -> Result<Vec<Session>, String> {
        Err("sessões de áudio indisponíveis neste sistema".into())
    }

    pub fn set_volume(_app: &str, _volume: f32) -> Result<(), String> {
        Err("sessões de áudio indisponíveis neste sistema".into())
    }

    pub fn set_muted(_app: &str, _muted: bool) -> Result<(), String> {
        Err("sessões de áudio indisponíveis neste sistema".into())
    }

    pub fn watch(_app: tauri::AppHandle) {}
}
