mod agents;
mod audio;
mod desktop;
mod media;
mod usage;
mod window;

pub use agents::run_cli;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            agents::agent_events_drain,
            agents::agent_focus,
            agents::agent_config_read,
            agents::agent_config_write,
            agents::agent_executable,
            usage::claude_status,
            usage::codex_rate_limits,
            usage::codex_login,
            media::media_snapshot,
            media::media_control,
            audio::audio_sessions,
            audio::audio_set_volume,
            audio::audio_set_muted,
            desktop::desktop_snapshot,
            window::island_set_bounds
        ])
        .on_window_event(|_window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
            }
        })
        .setup(|app| {
            media::watch(app.handle().clone());
            audio::watch(app.handle().clone());
            desktop::watch(app.handle().clone());
            agents::watch(app.handle().clone());
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Dyo");
}
