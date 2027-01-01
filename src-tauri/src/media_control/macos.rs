use super::{friendly_app_name, SystemMediaSession, SystemMediaState};
use std::process::Command;

fn run_osascript(script: &str) -> Option<String> {
    let output = Command::new("osascript")
        .arg("-e")
        .arg(script)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

fn inspect_mac_player(app: &str) -> Option<SystemMediaSession> {
    let script = format!(
        r#"
if application "{app}" is running then
    tell application "{app}"
        set st to player state as string
        if st is not "stopped" then
            set trName to name of current track
            set trArtist to artist of current track
            set trAlbum to album of current track
            return st & "|||" & trName & "|||" & trArtist & "|||" & trAlbum
        else
            return "stopped|||||||||"
        end if
    end tell
end if
return ""
"#,
        app = app
    );

    let out = run_osascript(&script)?;
    if out.is_empty() {
        return None;
    }
    let parts: Vec<&str> = out.split("|||").collect();
    let raw_status = parts.first().copied().unwrap_or("unknown").to_lowercase();
    let status = if raw_status.contains("play") {
        "playing"
    } else if raw_status.contains("pause") {
        "paused"
    } else if raw_status.contains("stop") {
        "stopped"
    } else {
        "unknown"
    }
    .to_string();

    Some(SystemMediaSession {
        id: app.to_string(),
        app_name: friendly_app_name(app),
        title: parts.get(1).copied().unwrap_or("").to_string(),
        artist: parts.get(2).copied().unwrap_or("").to_string(),
        album: parts.get(3).copied().unwrap_or("").to_string(),
        is_current: status == "playing",
        status,
        thumbnail_data_url: None,
        can_play: true,
        can_pause: true,
        can_next: true,
        can_previous: true,
    })
}

pub fn get_state(preferred_session_id: Option<String>) -> Result<SystemMediaState, String> {
    let mut sessions = Vec::new();
    for app in ["Music", "Spotify"] {
        if let Some(session) = inspect_mac_player(app) {
            sessions.push(session);
        }
    }

    let active_session_id = preferred_session_id
        .filter(|pid| sessions.iter().any(|s| &s.id == pid))
        .or_else(|| {
            sessions
                .iter()
                .find(|s| s.status == "playing")
                .map(|s| s.id.clone())
        })
        .or_else(|| sessions.first().map(|s| s.id.clone()));

    Ok(SystemMediaState {
        supported: true,
        platform: "macos".to_string(),
        reason: None,
        active_session_id,
        sessions,
    })
}

pub fn control(action: &str, session_id: Option<String>) -> Result<bool, String> {
    let app = session_id.unwrap_or_else(|| "Music".to_string());
    let cmd = match action {
        "toggle" => "playpause",
        "play" => "play",
        "pause" => "pause",
        "next" => "next track",
        "previous" => "previous track",
        "stop" => "stop",
        other => return Err(format!("不支持的控制动作: {}", other)),
    };
    let script = format!(r#"tell application "{}" to {}"#, app, cmd);
    Ok(run_osascript(&script).is_some())
}
