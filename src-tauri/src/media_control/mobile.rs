use super::SystemMediaState;

pub fn get_state() -> SystemMediaState {
    SystemMediaState {
        supported: false,
        platform: std::env::consts::OS.to_string(),
        reason: Some("移动端受系统沙盒权限限制，请使用软件内置本地曲库或专注白噪音模式。".to_string()),
        active_session_id: None,
        sessions: vec![],
    }
}
