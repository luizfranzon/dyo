use std::io::{BufRead, BufReader, Write};
use std::process::{Child, Command, Stdio};
use std::sync::mpsc::channel;
use std::time::Duration;

use serde_json::{Value, json};

use crate::agents::data_dir;

const TIMEOUT: Duration = Duration::from_secs(20);

#[tauri::command]
pub fn claude_status() -> Option<String> {
    std::fs::read_to_string(data_dir()?.join("claude-status.json")).ok()
}

/// `codex` is a `.cmd` shim when installed with npm, so it goes through the shell.
fn codex(arguments: &[&str]) -> Command {
    #[cfg(windows)]
    {
        let mut command = Command::new("cmd");
        command.args(["/C", "codex"]).args(arguments);
        command
    }
    #[cfg(not(windows))]
    {
        let mut command = Command::new("codex");
        command.args(arguments);
        command
    }
}

fn hidden(command: &mut Command) -> &mut Command {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

fn ask(child: &mut Child) -> Result<String, String> {
    let mut input = child.stdin.take().ok_or("sem stdin")?;
    let output = child.stdout.take().ok_or("sem stdout")?;
    let (lines, received) = channel();
    std::thread::spawn(move || {
        for line in BufReader::new(output).lines().map_while(Result::ok) {
            if lines.send(line).is_err() {
                return;
            }
        }
    });

    let mut send = |message: Value| {
        writeln!(input, "{message}").map_err(|error| format!("codex indisponível: {error}"))
    };
    let receive = |id: u64| loop {
        let line = received
            .recv_timeout(TIMEOUT)
            .map_err(|_| String::from("codex não respondeu"))?;
        let answers = serde_json::from_str::<Value>(&line)
            .is_ok_and(|message| message["id"].as_u64() == Some(id));
        if answers {
            return Ok::<_, String>(line);
        }
    };

    send(json!({
        "id": 1,
        "method": "initialize",
        "params": { "clientInfo": { "name": "dyo", "title": "Dyo", "version": env!("CARGO_PKG_VERSION") } },
    }))?;
    receive(1)?;
    send(json!({ "method": "initialized" }))?;
    send(json!({ "id": 2, "method": "account/rateLimits/read" }))?;
    receive(2)
}

fn read_rate_limits() -> Result<String, String> {
    let mut command = codex(&["app-server"]);
    let mut child = hidden(&mut command)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|error| format!("codex indisponível: {error}"))?;
    let answer = ask(&mut child);
    let _ = child.kill();
    let _ = child.wait();
    answer
}

#[tauri::command]
pub async fn codex_rate_limits() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(read_rate_limits)
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn codex_login() -> Result<(), String> {
    codex(&["login"])
        .spawn()
        .map(drop)
        .map_err(|error| error.to_string())
}
