use serde::{Deserialize, Serialize};

#[cfg(target_os = "windows")]
mod windows;

#[cfg(target_os = "linux")]
mod linux;

#[cfg(target_os = "macos")]
mod macos;

#[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
mod mobile;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemMediaSession {
    pub id: String,
    pub app_name: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub status: String, // "playing" | "paused" | "stopped" | "unknown"
    pub is_current: bool,
    pub thumbnail_data_url: Option<String>,
    pub can_play: bool,
    pub can_pause: bool,
    pub can_next: bool,
    pub can_previous: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemMediaState {
    pub supported: bool,
    pub platform: String,
    pub reason: Option<String>,
    pub active_session_id: Option<String>,
    pub sessions: Vec<SystemMediaSession>,
}

#[allow(dead_code)]
pub fn friendly_app_name(raw_id: &str) -> String {
    let lower = raw_id.to_lowercase();
    if lower.contains("cloudmusic") || lower.contains("netease") {
        "网易云音乐".to_string()
    } else if lower.contains("qqmusic") {
        "QQ 音乐".to_string()
    } else if lower.contains("kugou") {
        "酷狗音乐".to_string()
    } else if lower.contains("kuwo") {
        "酷我音乐".to_string()
    } else if lower.contains("spotify") {
        "Spotify".to_string()
    } else if lower.contains("applemusic") || lower == "music" {
        "Apple Music".to_string()
    } else if lower.contains("yesplaymusic") {
        "YesPlayMusic".to_string()
    } else if lower.contains("lx-music") {
        "洛雪音乐".to_string()
    } else if lower.contains("foobar") {
        "foobar2000".to_string()
    } else if lower.contains("potplayer") {
        "PotPlayer".to_string()
    } else if lower.contains("vlc") {
        "VLC".to_string()
    } else if lower.contains("zunemusic") || lower.contains("mediaplayer") {
        "Windows 媒体播放器".to_string()
    } else if lower.contains("msedge") || lower.contains("edge") {
        "Edge 浏览器".to_string()
    } else if lower.contains("chrome") || lower.contains("chromium") {
        "Chrome 浏览器".to_string()
    } else if lower.contains("firefox") {
        "Firefox 浏览器".to_string()
    } else if lower.contains("bilibili") {
        "哔哩哔哩".to_string()
    } else {
        let stripped = raw_id
            .rsplit(['\\', '/', '!'])
            .next()
            .unwrap_or(raw_id)
            .trim_end_matches(".exe")
            .trim_end_matches(".EXE");
        if stripped.is_empty() {
            raw_id.to_string()
        } else {
            stripped.to_string()
        }
    }
}

#[tauri::command]
pub async fn get_system_media_state(
    preferred_session_id: Option<String>,
) -> Result<SystemMediaState, String> {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(move || windows::get_state(preferred_session_id))
            .await
            .map_err(|e| format!("SMTC 线程异常: {}", e))?
    }
    #[cfg(target_os = "linux")]
    {
        linux::get_state(preferred_session_id).await
    }
    #[cfg(target_os = "macos")]
    {
        tauri::async_runtime::spawn_blocking(move || macos::get_state(preferred_session_id))
            .await
            .map_err(|e| format!("macOS 媒体线程异常: {}", e))?
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
    {
        let _ = preferred_session_id;
        Ok(mobile::get_state())
    }
}

#[tauri::command]
pub async fn control_system_media(
    action: String,
    session_id: Option<String>,
) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(move || windows::control(&action, session_id))
            .await
            .map_err(|e| format!("SMTC 控制线程异常: {}", e))?
    }
    #[cfg(target_os = "linux")]
    {
        linux::control(&action, session_id).await
    }
    #[cfg(target_os = "macos")]
    {
        tauri::async_runtime::spawn_blocking(move || macos::control(&action, session_id))
            .await
            .map_err(|e| format!("macOS 媒体控制线程异常: {}", e))?
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
    {
        let _ = (action, session_id);
        Ok(false)
    }
}
