use serde::{Deserialize, Serialize};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    source_app_id: String,
    title: String,
    artist: String,
    album: String,
    status: &'static str,
    position_ms: i64,
    duration_ms: i64,
    can_play: bool,
    can_pause: bool,
    can_next: bool,
    can_previous: bool,
    artwork: Option<String>,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Control {
    Play,
    Pause,
    Next,
    Previous,
}

#[tauri::command]
pub async fn media_snapshot() -> Option<Snapshot> {
    tauri::async_runtime::spawn_blocking(bridge::snapshot)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
pub async fn media_control(action: Control) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || bridge::control(action))
        .await
        .map_err(|error| error.to_string())?
}

pub use bridge::watch;

#[cfg(windows)]
mod bridge {
    use std::sync::mpsc::{Sender, channel};

    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;
    use tauri::{AppHandle, Emitter};
    use windows::Foundation::TypedEventHandler;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session,
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionMediaProperties as MediaProperties,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    };
    use windows::Storage::Streams::DataReader;
    use windows::core::Result;

    use super::{Control, Snapshot};

    const EVENT: &str = "media://snapshot";

    fn manager() -> Result<Manager> {
        Manager::RequestAsync()?.join()
    }

    fn artwork(properties: &MediaProperties) -> Result<String> {
        let stream = properties.Thumbnail()?.OpenReadAsync()?.join()?;
        let size = stream.Size()? as u32;
        let reader = DataReader::CreateDataReader(&stream)?;
        reader.LoadAsync(size)?.join()?;
        let mut bytes = vec![0; size as usize];
        reader.ReadBytes(&mut bytes)?;

        Ok(format!(
            "data:{};base64,{}",
            stream.ContentType()?.to_string_lossy(),
            STANDARD.encode(bytes)
        ))
    }

    fn read(session: &Session) -> Result<Snapshot> {
        let properties = session.TryGetMediaPropertiesAsync()?.join()?;
        let playback = session.GetPlaybackInfo()?;
        let controls = playback.Controls()?;
        let timeline = session.GetTimelineProperties()?;
        let start = timeline.StartTime()?.duration;

        Ok(Snapshot {
            source_app_id: session.SourceAppUserModelId()?.to_string_lossy(),
            title: properties.Title()?.to_string_lossy(),
            artist: properties.Artist()?.to_string_lossy(),
            album: properties.AlbumTitle()?.to_string_lossy(),
            status: match playback.PlaybackStatus()? {
                Status::Playing => "playing",
                Status::Paused => "paused",
                Status::Stopped => "stopped",
                _ => "other",
            },
            position_ms: (timeline.Position()?.duration - start) / 10_000,
            duration_ms: (timeline.EndTime()?.duration - start) / 10_000,
            can_play: controls.IsPlayEnabled()?,
            can_pause: controls.IsPauseEnabled()?,
            can_next: controls.IsNextEnabled()?,
            can_previous: controls.IsPreviousEnabled()?,
            artwork: artwork(&properties).ok(),
        })
    }

    fn current(manager: &Manager) -> Option<Snapshot> {
        manager
            .GetCurrentSession()
            .ok()
            .and_then(|session| read(&session).ok())
    }

    pub fn snapshot() -> Option<Snapshot> {
        current(&manager().ok()?)
    }

    pub fn control(action: Control) -> std::result::Result<(), String> {
        let send = || -> Result<bool> {
            let session = manager()?.GetCurrentSession()?;
            let operation = match action {
                Control::Play => session.TryPlayAsync()?,
                Control::Pause => session.TryPauseAsync()?,
                Control::Next => session.TrySkipNextAsync()?,
                Control::Previous => session.TrySkipPreviousAsync()?,
            };

            operation.join()
        };

        match send() {
            Ok(true) => Ok(()),
            Ok(false) => Err("a sessão de mídia recusou o comando".into()),
            Err(error) => Err(error.message()),
        }
    }

    enum Change {
        CurrentSession,
        Content,
    }

    struct Watched {
        session: Session,
        media: Option<i64>,
        playback: Option<i64>,
        timeline: Option<i64>,
    }

    impl Watched {
        fn new(session: Session, changes: &Sender<Change>) -> Self {
            macro_rules! subscribe {
                ($event:ident) => {{
                    let changes = changes.clone();
                    session
                        .$event(&TypedEventHandler::new(move |_, _| {
                            let _ = changes.send(Change::Content);
                            Ok(())
                        }))
                        .ok()
                }};
            }

            let media = subscribe!(MediaPropertiesChanged);
            let playback = subscribe!(PlaybackInfoChanged);
            let timeline = subscribe!(TimelinePropertiesChanged);

            Self {
                session,
                media,
                playback,
                timeline,
            }
        }
    }

    impl Drop for Watched {
        fn drop(&mut self) {
            if let Some(token) = self.media {
                let _ = self.session.RemoveMediaPropertiesChanged(token);
            }
            if let Some(token) = self.playback {
                let _ = self.session.RemovePlaybackInfoChanged(token);
            }
            if let Some(token) = self.timeline {
                let _ = self.session.RemoveTimelinePropertiesChanged(token);
            }
        }
    }

    fn follow(app: &AppHandle) -> Result<()> {
        let manager = manager()?;
        let (changes, received) = channel();
        let on_current = changes.clone();
        manager.CurrentSessionChanged(&TypedEventHandler::new(move |_, _| {
            let _ = on_current.send(Change::CurrentSession);
            Ok(())
        }))?;

        let watch_current = || {
            manager
                .GetCurrentSession()
                .ok()
                .map(|session| Watched::new(session, &changes))
        };
        let mut watched = watch_current();

        loop {
            let _ = app.emit(EVENT, current(&manager));

            let Ok(first) = received.recv() else {
                return Ok(());
            };
            let burst: Vec<Change> = std::iter::once(first).chain(received.try_iter()).collect();

            if burst
                .iter()
                .any(|change| matches!(change, Change::CurrentSession))
            {
                drop(watched.take());
                watched = watch_current();
            }
        }
    }

    pub fn watch(app: AppHandle) {
        std::thread::spawn(move || {
            if let Err(error) = follow(&app) {
                eprintln!("Sem acesso à sessão de mídia do Windows: {error}");
            }
        });
    }
}

#[cfg(not(windows))]
mod bridge {
    use super::{Control, Snapshot};

    pub fn snapshot() -> Option<Snapshot> {
        None
    }

    pub fn control(_action: Control) -> Result<(), String> {
        Err("sessão de mídia indisponível neste sistema".into())
    }

    pub fn watch(_app: tauri::AppHandle) {}
}
