use super::{friendly_app_name, SystemMediaSession, SystemMediaState};
use std::collections::HashMap;
use zbus::zvariant::OwnedValue;
use zbus::{Connection, Proxy};

const MPRIS_PREFIX: &str = "org.mpris.MediaPlayer2.";
const MPRIS_PATH: &str = "/org/mpris/MediaPlayer2";
const MPRIS_PLAYER_IFACE: &str = "org.mpris.MediaPlayer2.Player";

async fn list_mpris_buses(conn: &Connection) -> Result<Vec<String>, String> {
    let proxy = Proxy::new(
        conn,
        "org.freedesktop.DBus",
        "/org/freedesktop/DBus",
        "org.freedesktop.DBus",
    )
    .await
    .map_err(|e| format!("连接 D-Bus 失败: {}", e))?;

    let names: Vec<String> = proxy
        .call("ListNames", &())
        .await
        .map_err(|e| format!("列举 MPRIS 播放器失败: {}", e))?;

    Ok(names
        .into_iter()
        .filter(|n| n.starts_with(MPRIS_PREFIX))
        .collect())
}

fn value_as_string(v: &OwnedValue) -> String {
    if let Ok(s) = <&str>::try_from(v) {
        return s.to_string();
    }
    if let Ok(arr) = Vec::<String>::try_from(v.clone()) {
        return arr.join(", ");
    }
    String::new()
}

pub async fn get_state(preferred_session_id: Option<String>) -> Result<SystemMediaState, String> {
    let conn = match Connection::session().await {
        Ok(c) => c,
        Err(e) => {
            return Ok(SystemMediaState {
                supported: false,
                platform: "linux".to_string(),
                reason: Some(format!("未检测到桌面 D-Bus 会话: {}", e)),
                active_session_id: None,
                sessions: vec![],
            });
        }
    };

    let buses = list_mpris_buses(&conn).await.unwrap_or_default();
    let mut sessions = Vec::new();

    for bus in buses {
        let Ok(proxy) = Proxy::new(&conn, bus.as_str(), MPRIS_PATH, MPRIS_PLAYER_IFACE).await else {
            continue;
        };

        let status = proxy
            .get_property::<String>("PlaybackStatus")
            .await
            .map(|s| s.to_lowercase())
            .unwrap_or_else(|_| "unknown".to_string());

        let metadata: HashMap<String, OwnedValue> = proxy
            .get_property("Metadata")
            .await
            .unwrap_or_default();

        let title = metadata
            .get("xesam:title")
            .map(value_as_string)
            .unwrap_or_default();
        let artist = metadata
            .get("xesam:artist")
            .map(value_as_string)
            .unwrap_or_default();
        let album = metadata
            .get("xesam:album")
            .map(value_as_string)
            .unwrap_or_default();

        let short_id = bus.strip_prefix(MPRIS_PREFIX).unwrap_or(&bus);
        let is_current = status == "playing";

        sessions.push(SystemMediaSession {
            id: bus.clone(),
            app_name: friendly_app_name(short_id),
            title,
            artist,
            album,
            status,
            is_current,
            thumbnail_data_url: None,
            can_play: true,
            can_pause: true,
            can_next: true,
            can_previous: true,
        });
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
        platform: "linux".to_string(),
        reason: None,
        active_session_id,
        sessions,
    })
}

pub async fn control(action: &str, session_id: Option<String>) -> Result<bool, String> {
    let conn = Connection::session()
        .await
        .map_err(|e| format!("连接 D-Bus 失败: {}", e))?;

    let target_bus = if let Some(sid) = session_id {
        sid
    } else {
        let buses = list_mpris_buses(&conn).await?;
        let Some(first) = buses.into_iter().next() else {
            return Ok(false);
        };
        first
    };

    let proxy = Proxy::new(&conn, target_bus.as_str(), MPRIS_PATH, MPRIS_PLAYER_IFACE)
        .await
        .map_err(|e| format!("创建 MPRIS 代理失败: {}", e))?;

    let method = match action {
        "toggle" => "PlayPause",
        "play" => "Play",
        "pause" => "Pause",
        "next" => "Next",
        "previous" => "Previous",
        "stop" => "Stop",
        other => return Err(format!("不支持的控制动作: {}", other)),
    };

    proxy
        .call::<_, _, ()>(method, &())
        .await
        .map_err(|e| format!("执行 MPRIS 指令失败: {}", e))?;

    Ok(true)
}
