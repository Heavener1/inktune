use super::{friendly_app_name, SystemMediaSession, SystemMediaState};
use base64::Engine;
use windows::core::Interface;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession, GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::{DataReader, IInputStream, IRandomAccessStreamReference};

fn read_thumbnail(thumb_ref: &IRandomAccessStreamReference) -> Option<String> {
    let stream = thumb_ref.OpenReadAsync().ok()?.get().ok()?;
    let size = stream.Size().ok()? as usize;
    if size == 0 || size > 2 * 1024 * 1024 {
        return None;
    }
    let content_type = stream
        .ContentType()
        .ok()
        .map(|s| s.to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "image/png".to_string());
    let input_stream: IInputStream = stream.cast().ok()?;
    let reader = DataReader::CreateDataReader(&input_stream).ok()?;
    reader.LoadAsync(size as u32).ok()?.get().ok()?;
    let mut buf = vec![0u8; size];
    reader.ReadBytes(&mut buf).ok()?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&buf);
    Some(format!("data:{};base64,{}", content_type, b64))
}

fn map_playback_status(status: GlobalSystemMediaTransportControlsSessionPlaybackStatus) -> String {
    match status {
        GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing => "playing".to_string(),
        GlobalSystemMediaTransportControlsSessionPlaybackStatus::Paused => "paused".to_string(),
        GlobalSystemMediaTransportControlsSessionPlaybackStatus::Stopped
        | GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed => "stopped".to_string(),
        _ => "unknown".to_string(),
    }
}

fn inspect_session(
    session: &GlobalSystemMediaTransportControlsSession,
    current_id: Option<&str>,
    include_thumbnail: bool,
) -> Option<SystemMediaSession> {
    let id = session.SourceAppUserModelId().ok()?.to_string();
    let is_current = current_id.map(|cid| cid == id).unwrap_or(false);

    let (status, can_play, can_pause, can_next, can_previous) =
        if let Ok(info) = session.GetPlaybackInfo() {
            let st = info
                .PlaybackStatus()
                .map(map_playback_status)
                .unwrap_or_else(|_| "unknown".to_string());
            let (cp, cpa, cn, cpr) = if let Ok(ctrl) = info.Controls() {
                (
                    ctrl.IsPlayEnabled().unwrap_or(true),
                    ctrl.IsPauseEnabled().unwrap_or(true),
                    ctrl.IsNextEnabled().unwrap_or(true),
                    ctrl.IsPreviousEnabled().unwrap_or(true),
                )
            } else {
                (true, true, true, true)
            };
            (st, cp, cpa, cn, cpr)
        } else {
            ("unknown".to_string(), true, true, true, true)
        };

    let (title, artist, album, thumbnail_data_url) =
        if let Ok(op) = session.TryGetMediaPropertiesAsync() {
            if let Ok(props) = op.get() {
                let title = props.Title().map(|s| s.to_string()).unwrap_or_default();
                let artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
                let album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();
                let thumb = if include_thumbnail {
                    props.Thumbnail().ok().and_then(|t| read_thumbnail(&t))
                } else {
                    None
                };
                (title, artist, album, thumb)
            } else {
                (String::new(), String::new(), String::new(), None)
            }
        } else {
            (String::new(), String::new(), String::new(), None)
        };

    Some(SystemMediaSession {
        app_name: friendly_app_name(&id),
        id,
        title,
        artist,
        album,
        status,
        is_current,
        thumbnail_data_url,
        can_play,
        can_pause,
        can_next,
        can_previous,
    })
}

pub fn get_state(preferred_session_id: Option<String>) -> Result<SystemMediaState, String> {
    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .map_err(|e| format!("无法连接 Windows SMTC 服务: {}", e))?
        .get()
        .map_err(|e| format!("获取 Windows 媒体会话管理器失败: {}", e))?;

    let current_id = manager
        .GetCurrentSession()
        .ok()
        .and_then(|s| s.SourceAppUserModelId().ok())
        .map(|s| s.to_string());

    let target_thumb_id = preferred_session_id.clone().or_else(|| current_id.clone());

    let mut sessions = Vec::new();
    if let Ok(list) = manager.GetSessions() {
        let count = list.Size().unwrap_or(0);
        for i in 0..count {
            if let Ok(session) = list.GetAt(i) {
                let sid = session
                    .SourceAppUserModelId()
                    .ok()
                    .map(|s| s.to_string())
                    .unwrap_or_default();
                let want_thumb = target_thumb_id
                    .as_deref()
                    .map(|t| t == sid)
                    .unwrap_or(i == 0);
                if let Some(info) = inspect_session(&session, current_id.as_deref(), want_thumb) {
                    sessions.push(info);
                }
            }
        }
    }

    let active_session_id = preferred_session_id
        .filter(|pid| sessions.iter().any(|s| &s.id == pid))
        .or_else(|| current_id.filter(|cid| sessions.iter().any(|s| &s.id == cid)))
        .or_else(|| sessions.first().map(|s| s.id.clone()));

    Ok(SystemMediaState {
        supported: true,
        platform: "windows".to_string(),
        reason: None,
        active_session_id,
        sessions,
    })
}

pub fn control(action: &str, session_id: Option<String>) -> Result<bool, String> {
    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .map_err(|e| format!("无法连接 Windows SMTC: {}", e))?
        .get()
        .map_err(|e| format!("获取 SMTC 管理器失败: {}", e))?;

    let target: Option<GlobalSystemMediaTransportControlsSession> = if let Some(ref sid) = session_id {
        let mut matched = None;
        if let Ok(list) = manager.GetSessions() {
            let count = list.Size().unwrap_or(0);
            for i in 0..count {
                if let Ok(s) = list.GetAt(i) {
                    if s.SourceAppUserModelId()
                        .ok()
                        .map(|h| h.to_string() == *sid)
                        .unwrap_or(false)
                    {
                        matched = Some(s);
                        break;
                    }
                }
            }
        }
        matched.or_else(|| manager.GetCurrentSession().ok())
    } else {
        manager.GetCurrentSession().ok()
    };

    let Some(session) = target else {
        return Ok(false);
    };

    let result = match action {
        "toggle" => session.TryTogglePlayPauseAsync().and_then(|op| op.get()),
        "play" => session.TryPlayAsync().and_then(|op| op.get()),
        "pause" => session.TryPauseAsync().and_then(|op| op.get()),
        "next" => session.TrySkipNextAsync().and_then(|op| op.get()),
        "previous" => session.TrySkipPreviousAsync().and_then(|op| op.get()),
        "stop" => session.TryStopAsync().and_then(|op| op.get()),
        other => return Err(format!("不支持的系统媒体控制指令: {}", other)),
    };

    result.map_err(|e| format!("执行系统媒体控制失败: {}", e))
}
