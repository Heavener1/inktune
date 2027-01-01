mod audio;
mod books;
mod media_control;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            books::inspect_book,
            books::read_book_bytes,
            books::load_markdown_book,
            books::load_txt_book,
            books::save_uploaded_bytes,
            audio::inspect_audio,
            audio::scan_audio_folder,
            audio::read_audio_bytes,
            media_control::get_system_media_state,
            media_control::control_system_media,
        ])
        .run(tauri::generate_context!())
        .expect("error while running InkTune");
}
