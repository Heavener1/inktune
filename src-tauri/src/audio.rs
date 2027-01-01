use base64::Engine;
use lofty::file::{AudioFile, TaggedFileExt};
use lofty::probe::Probe;
use lofty::tag::Accessor;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalTrackInfo {
    pub path: String,
    pub file_name: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_secs: f64,
    pub format: String,
    pub file_size: u64,
    pub cover_data_url: Option<String>,
}

const AUDIO_EXTENSIONS: &[&str] = &["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus", "webm"];

fn is_audio_file(path: &Path) -> bool {
    path.extension()
        .map(|ext| {
            let lower = ext.to_string_lossy().to_lowercase();
            AUDIO_EXTENSIONS.contains(&lower.as_str())
        })
        .unwrap_or(false)
}

#[tauri::command]
pub fn inspect_audio(path: String) -> Result<LocalTrackInfo, String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err(format!("音频文件不存在: {}", path));
    }
    let meta = fs::metadata(p).map_err(|e| format!("无法读取音频文件信息: {}", e))?;
    let file_name = p
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "未知曲目".to_string());
    let stem = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| file_name.clone());
    let format = p
        .extension()
        .map(|s| s.to_string_lossy().to_uppercase())
        .unwrap_or_else(|| "AUDIO".to_string());

    let mut title = stem;
    let mut artist = "未知艺术家".to_string();
    let mut album = "本地曲库".to_string();
    let mut duration_secs = 0.0;
    let mut cover_data_url = None;

    if let Ok(probe) = Probe::open(p) {
        if let Ok(tagged) = probe.read() {
            duration_secs = tagged.properties().duration().as_secs_f64();
            if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
                if let Some(t) = tag.title() {
                    let s = t.trim();
                    if !s.is_empty() {
                        title = s.to_string();
                    }
                }
                if let Some(a) = tag.artist() {
                    let s = a.trim();
                    if !s.is_empty() {
                        artist = s.to_string();
                    }
                }
                if let Some(al) = tag.album() {
                    let s = al.trim();
                    if !s.is_empty() {
                        album = s.to_string();
                    }
                }
                if let Some(pic) = tag.pictures().first() {
                    let data = pic.data();
                    if !data.is_empty() && data.len() <= 1_500_000 {
                        let mime = pic
                            .mime_type()
                            .map(|m| m.as_str())
                            .unwrap_or("image/jpeg");
                        let b64 = base64::engine::general_purpose::STANDARD.encode(data);
                        cover_data_url = Some(format!("data:{};base64,{}", mime, b64));
                    }
                }
            }
        }
    }

    Ok(LocalTrackInfo {
        path,
        file_name,
        title,
        artist,
        album,
        duration_secs,
        format,
        file_size: meta.len(),
        cover_data_url,
    })
}

fn collect_audio_recursive(dir: &Path, depth: usize, out: &mut Vec<LocalTrackInfo>) {
    if depth == 0 || out.len() >= 300 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if out.len() >= 300 {
            break;
        }
        let path = entry.path();
        if path.is_dir() {
            collect_audio_recursive(&path, depth - 1, out);
        } else if is_audio_file(&path) {
            if let Ok(info) = inspect_audio(path.to_string_lossy().to_string()) {
                out.push(info);
            }
        }
    }
}

#[tauri::command]
pub fn scan_audio_folder(folder_path: String) -> Result<Vec<LocalTrackInfo>, String> {
    let p = Path::new(&folder_path);
    if !p.exists() || !p.is_dir() {
        return Err(format!("无效的音乐目录: {}", folder_path));
    }
    let mut results = Vec::new();
    collect_audio_recursive(p, 3, &mut results);
    results.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
    Ok(results)
}

#[tauri::command]
pub fn read_audio_bytes(path: String) -> Result<tauri::ipc::Response, String> {
    let bytes = fs::read(&path).map_err(|e| format!("读取音频失败: {}", e))?;
    Ok(tauri::ipc::Response::new(bytes))
}
