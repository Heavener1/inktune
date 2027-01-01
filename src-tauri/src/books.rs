use base64::Engine;
use chardetng::EncodingDetector;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookFileInfo {
    pub path: String,
    pub file_name: String,
    pub title: String,
    pub author: String,
    pub format: String,
    pub file_size: u64,
    pub cover_data_url: Option<String>,
    pub word_count_estimate: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TxtChapter {
    pub index: usize,
    pub title: String,
    pub content: String,
    pub char_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TxtBookData {
    pub encoding: String,
    pub total_chars: usize,
    pub chapters: Vec<TxtChapter>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarkdownBookContent {
    pub raw: String,
    pub encoding: String,
    pub word_count: usize,
}

/// Smartly decode text bytes (handles UTF-8/UTF-16 BOM, UTF-8, GB18030/GBK, Big5, etc.)
pub fn decode_smart_text(bytes: &[u8]) -> (String, String) {
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        let (cow, _, _) = encoding_rs::UTF_8.decode(&bytes[3..]);
        return (cow.into_owned(), "UTF-8 (BOM)".to_string());
    }
    if bytes.starts_with(&[0xFF, 0xFE]) {
        let (cow, _, _) = encoding_rs::UTF_16LE.decode(&bytes[2..]);
        return (cow.into_owned(), "UTF-16LE".to_string());
    }
    if bytes.starts_with(&[0xFE, 0xFF]) {
        let (cow, _, _) = encoding_rs::UTF_16BE.decode(&bytes[2..]);
        return (cow.into_owned(), "UTF-16BE".to_string());
    }
    if let Ok(utf8) = std::str::from_utf8(bytes) {
        return (utf8.to_string(), "UTF-8".to_string());
    }

    let sample_len = bytes.len().min(128 * 1024);
    let mut detector = EncodingDetector::new();
    detector.feed(&bytes[..sample_len], sample_len == bytes.len());
    let detected = detector.guess(None, true);

    // For Chinese TXT novels that chardetng occasionally guesses as Windows-1252,
    // verify whether GB18030 decodes with fewer replacement characters.
    let (decoded, _, had_errors) = detected.decode(bytes);
    if !had_errors {
        return (decoded.into_owned(), detected.name().to_string());
    }

    let (gb_decoded, _, gb_errors) = encoding_rs::GB18030.decode(bytes);
    if !gb_errors {
        return (gb_decoded.into_owned(), "GB18030".to_string());
    }

    (decoded.into_owned(), detected.name().to_string())
}

fn extract_xml_tag(xml: &str, tag_local: &str) -> Option<String> {
    let pattern = format!(
        r"(?is)<(?:[a-z0-9_-]+:)?{}\b[^>]*>(.*?)</(?:[a-z0-9_-]+:)?{}>",
        regex::escape(tag_local),
        regex::escape(tag_local)
    );
    let re = Regex::new(&pattern).ok()?;
    let caps = re.captures(xml)?;
    let raw = caps.get(1)?.as_str().trim();
    if raw.is_empty() {
        return None;
    }
    let cleaned = raw
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'");
    let tag_strip = Regex::new(r"<[^>]+>").ok()?;
    let plain = tag_strip.replace_all(&cleaned, "").trim().to_string();
    if plain.is_empty() { None } else { Some(plain) }
}

fn inspect_epub_metadata(path: &Path) -> (Option<String>, Option<String>, Option<String>) {
    let file = match fs::File::open(path) {
        Ok(f) => f,
        Err(_) => return (None, None, None),
    };
    let mut archive = match zip::ZipArchive::new(file) {
        Ok(a) => a,
        Err(_) => return (None, None, None),
    };

    // Locate OPF path via META-INF/container.xml
    let mut opf_path = None;
    if let Ok(mut container) = archive.by_name("META-INF/container.xml") {
        let mut xml = String::new();
        if container.read_to_string(&mut xml).is_ok() {
            if let Ok(re) = Regex::new(r#"full-path\s*=\s*["']([^"']+)["']"#) {
                if let Some(cap) = re.captures(&xml) {
                    opf_path = Some(cap[1].to_string());
                }
            }
        }
    }

    // Fallback: search for first .opf entry
    if opf_path.is_none() {
        for i in 0..archive.len() {
            if let Ok(entry) = archive.by_index(i) {
                if entry.name().to_lowercase().ends_with(".opf") {
                    opf_path = Some(entry.name().to_string());
                    break;
                }
            }
        }
    }

    let Some(opf_rel) = opf_path else {
        return (None, None, None);
    };

    let mut opf_xml = String::new();
    if let Ok(mut opf_file) = archive.by_name(&opf_rel) {
        let _ = opf_file.read_to_string(&mut opf_xml);
    }

    let title = extract_xml_tag(&opf_xml, "title");
    let author = extract_xml_tag(&opf_xml, "creator");

    // Attempt to extract cover image from archive
    let opf_dir = Path::new(&opf_rel)
        .parent()
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_default();

    let mut cover_href: Option<String> = None;

    // EPUB 3: properties="cover-image"
    if let Ok(re) = Regex::new(r#"(?is)<item\b[^>]*properties=["'][^"']*cover-image[^"']*["'][^>]*href=["']([^"']+)["']"#) {
        if let Some(c) = re.captures(&opf_xml) {
            cover_href = Some(c[1].to_string());
        }
    }
    if cover_href.is_none() {
        if let Ok(re) = Regex::new(r#"(?is)<item\b[^>]*href=["']([^"']+)["'][^>]*properties=["'][^"']*cover-image[^"']*["']"#) {
            if let Some(c) = re.captures(&opf_xml) {
                cover_href = Some(c[1].to_string());
            }
        }
    }

    // EPUB 2: <meta name="cover" content="cover-id"/>
    if cover_href.is_none() {
        if let Ok(meta_re) = Regex::new(r#"(?is)<meta\b[^>]*name=["']cover["'][^>]*content=["']([^"']+)["']"#) {
            if let Some(mc) = meta_re.captures(&opf_xml) {
                let cover_id = regex::escape(&mc[1]);
                let p1 = format!(r#"(?is)<item\b[^>]*id=["']{}["'][^>]*href=["']([^"']+)["']"#, cover_id);
                let p2 = format!(r#"(?is)<item\b[^>]*href=["']([^"']+)["'][^>]*id=["']{}["']"#, cover_id);
                if let Some(c) = Regex::new(&p1).ok().and_then(|r| r.captures(&opf_xml)) {
                    cover_href = Some(c[1].to_string());
                } else if let Some(c) = Regex::new(&p2).ok().and_then(|r| r.captures(&opf_xml)) {
                    cover_href = Some(c[1].to_string());
                }
            }
        }
    }

    // Resolve zip path for cover
    let mut cover_entry_name = cover_href.map(|href| {
        if opf_dir.is_empty() {
            href
        } else {
            format!("{}/{}", opf_dir.trim_end_matches('/'), href.trim_start_matches('/'))
        }
    });

    // Fallback: look for image with "cover" in its name
    if cover_entry_name.is_none() {
        for i in 0..archive.len() {
            if let Ok(entry) = archive.by_index(i) {
                let lower = entry.name().to_lowercase();
                if lower.contains("cover")
                    && (lower.ends_with(".jpg")
                        || lower.ends_with(".jpeg")
                        || lower.ends_with(".png")
                        || lower.ends_with(".webp"))
                {
                    cover_entry_name = Some(entry.name().to_string());
                    break;
                }
            }
        }
    }

    let cover_data_url = cover_entry_name.and_then(|name| {
        let mut entry = archive.by_name(&name).ok()?;
        if entry.size() == 0 || entry.size() > 2 * 1024 * 1024 {
            return None;
        }
        let mut buf = Vec::with_capacity(entry.size() as usize);
        entry.read_to_end(&mut buf).ok()?;
        let lower = name.to_lowercase();
        let mime = if lower.ends_with(".png") {
            "image/png"
        } else if lower.ends_with(".webp") {
            "image/webp"
        } else {
            "image/jpeg"
        };
        let b64 = base64::engine::general_purpose::STANDARD.encode(&buf);
        Some(format!("data:{};base64,{}", mime, b64))
    });

    (title, author, cover_data_url)
}

#[tauri::command]
pub fn inspect_book(path: String) -> Result<BookFileInfo, String> {
    let p = Path::new(&path);
    if !p.exists() {
        return Err(format!("文件不存在: {}", path));
    }
    let meta = fs::metadata(p).map_err(|e| format!("无法读取文件信息: {}", e))?;
    let file_name = p
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "未命名书籍".to_string());
    let stem = p
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| file_name.clone());
    let ext = p
        .extension()
        .map(|s| s.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    let format = match ext.as_str() {
        "epub" => "epub",
        "pdf" => "pdf",
        "md" | "markdown" => "md",
        "txt" => "txt",
        other => return Err(format!("暂不支持的文件格式: .{}", other)),
    }
    .to_string();

    let mut title = stem;
    let mut author = String::new();
    let mut cover_data_url = None;
    let mut word_count_estimate = None;

    match format.as_str() {
        "epub" => {
            let (t, a, c) = inspect_epub_metadata(p);
            if let Some(t) = t {
                title = t;
            }
            if let Some(a) = a {
                author = a;
            }
            cover_data_url = c;
        }
        "md" => {
            if let Ok(bytes) = fs::read(p) {
                let (text, _) = decode_smart_text(&bytes);
                word_count_estimate = Some(text.chars().filter(|c| !c.is_whitespace()).count());
                for line in text.lines().take(30) {
                    let trimmed = line.trim();
                    if let Some(h1) = trimmed.strip_prefix("# ") {
                        let cleaned = h1.trim();
                        if !cleaned.is_empty() {
                            title = cleaned.to_string();
                            break;
                        }
                    }
                }
            }
        }
        "txt" => {
            // Fast estimate without loading giant files twice
            if meta.len() <= 20 * 1024 * 1024 {
                if let Ok(bytes) = fs::read(p) {
                    let (text, _) = decode_smart_text(&bytes);
                    word_count_estimate = Some(text.chars().filter(|c| !c.is_whitespace()).count());
                }
            } else {
                word_count_estimate = Some((meta.len() / 3) as usize);
            }
        }
        _ => {}
    }

    Ok(BookFileInfo {
        path,
        file_name,
        title,
        author,
        format,
        file_size: meta.len(),
        cover_data_url,
        word_count_estimate,
    })
}

#[tauri::command]
pub fn read_book_bytes(path: String) -> Result<tauri::ipc::Response, String> {
    let bytes = fs::read(&path).map_err(|e| format!("读取文件失败: {}", e))?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
pub fn load_markdown_book(path: String) -> Result<MarkdownBookContent, String> {
    let bytes = fs::read(&path).map_err(|e| format!("读取 Markdown 失败: {}", e))?;
    let (raw, encoding) = decode_smart_text(&bytes);
    let word_count = raw.chars().filter(|c| !c.is_whitespace()).count();
    Ok(MarkdownBookContent {
        raw,
        encoding,
        word_count,
    })
}

fn split_txt_into_chapters(text: &str) -> Vec<TxtChapter> {
    // Normalize CRLF -> LF
    let normalized = text.replace("\r\n", "\n").replace('\r', "\n");
    let chapter_re = Regex::new(
        r"^(?:第[零一二三四五六七八九十百千万两〇0-9]{1,9}[章回节卷集部篇话](?:[\s：:、.—\-].*)?|(?:序[章言幕]?|楔子|引子|前言|后记|尾声|番外)(?:[\s：:、.\-].*)?|(?i:chapter|part|book|prologue|epilogue)\s+[0-9ivxlcdm]+(?:[\s：:.\-].*)?)$",
    )
    .expect("valid chapter regex");

    let mut raw_chapters: Vec<(String, String)> = Vec::new();
    let mut current_title = "序言 / 开篇".to_string();
    let mut current_lines: Vec<&str> = Vec::new();

    for line in normalized.lines() {
        let trimmed = line.trim();
        let char_len = trimmed.chars().count();
        if char_len > 0 && char_len <= 48 && chapter_re.is_match(trimmed) {
            let content = current_lines.join("\n").trim().to_string();
            if !content.is_empty() || !raw_chapters.is_empty() {
                if !content.is_empty() {
                    raw_chapters.push((current_title, content));
                }
            }
            current_title = trimmed.to_string();
            current_lines.clear();
        } else {
            current_lines.push(line);
        }
    }

    let tail = current_lines.join("\n").trim().to_string();
    if !tail.is_empty() {
        raw_chapters.push((current_title, tail));
    }

    // If no headings matched (or only 1 giant block > 12000 chars), chunk cleanly by paragraphs
    if raw_chapters.len() <= 1 {
        let full_text = if raw_chapters.len() == 1 {
            raw_chapters.remove(0).1
        } else {
            normalized.trim().to_string()
        };

        let total_chars = full_text.chars().count();
        if total_chars <= 12_000 {
            return vec![TxtChapter {
                index: 0,
                title: "正文".to_string(),
                char_count: total_chars,
                content: full_text,
            }];
        }

        let mut chunks = Vec::new();
        let mut buf = String::new();
        let mut buf_chars = 0usize;
        let chunk_target = 10_000usize;

        for para in full_text.split('\n') {
            let p_len = para.chars().count();
            if buf_chars + p_len > chunk_target && buf_chars > 2_000 {
                let idx = chunks.len();
                let content = buf.trim().to_string();
                let c_count = content.chars().count();
                chunks.push(TxtChapter {
                    index: idx,
                    title: format!("第 {} 节", idx + 1),
                    content,
                    char_count: c_count,
                });
                buf.clear();
                buf_chars = 0;
            }
            buf.push_str(para);
            buf.push('\n');
            buf_chars += p_len + 1;
        }
        if !buf.trim().is_empty() {
            let idx = chunks.len();
            let content = buf.trim().to_string();
            let c_count = content.chars().count();
            chunks.push(TxtChapter {
                index: idx,
                title: format!("第 {} 节", idx + 1),
                content,
                char_count: c_count,
            });
        }
        return chunks;
    }

    raw_chapters
        .into_iter()
        .enumerate()
        .map(|(index, (title, content))| {
            let char_count = content.chars().count();
            TxtChapter {
                index,
                title,
                content,
                char_count,
            }
        })
        .collect()
}

#[tauri::command]
pub fn load_txt_book(path: String) -> Result<TxtBookData, String> {
    let bytes = fs::read(&path).map_err(|e| format!("读取 TXT 文件失败: {}", e))?;
    let (decoded, encoding) = decode_smart_text(&bytes);
    let total_chars = decoded.chars().count();
    let chapters = split_txt_into_chapters(&decoded);
    Ok(TxtBookData {
        encoding,
        total_chars,
        chapters,
    })
}

#[tauri::command]
pub fn save_uploaded_bytes(
    app: AppHandle,
    filename: String,
    category: String,
    bytes: Vec<u8>,
) -> Result<String, String> {
    let base_dir: PathBuf = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("无法获取应用数据目录: {}", e))?;
    let safe_cat = match category.as_str() {
        "books" | "music" => category.as_str(),
        _ => "files",
    };
    let target_dir = base_dir.join(safe_cat);
    fs::create_dir_all(&target_dir).map_err(|e| format!("创建目录失败: {}", e))?;

    let safe_name = Path::new(&filename)
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "imported_file".to_string());

    let mut target = target_dir.join(&safe_name);
    if target.exists() {
        let stem = Path::new(&safe_name)
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "file".to_string());
        let ext = Path::new(&safe_name)
            .extension()
            .map(|s| format!(".{}", s.to_string_lossy()))
            .unwrap_or_default();
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        target = target_dir.join(format!("{}_{}{}", stem, ts, ext));
    }

    fs::write(&target, bytes).map_err(|e| format!("写入文件失败: {}", e))?;
    Ok(target.to_string_lossy().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_utf8_and_gb18030_cleanly() {
        let utf8_bytes = "第一章 墨韵初启\n你好世界".as_bytes();
        let (decoded, enc) = decode_smart_text(utf8_bytes);
        assert_eq!(enc, "UTF-8");
        assert!(decoded.contains("墨韵初启"));

        let (gb_bytes, _, _) = encoding_rs::GB18030.encode("第一章 风起青萍之末\n测试中文编码识别。");
        let (decoded_gb, _) = decode_smart_text(&gb_bytes);
        assert!(decoded_gb.contains("风起青萍之末"));
    }

    #[test]
    fn splits_chinese_chapters_accurately() {
        let sample = "序章 缘起\n这是一段序言。\n\n第一章 初见\n正文第一段。\n第二段。\n\n第二章 远行\n踏上旅途。";
        let chapters = split_txt_into_chapters(sample);
        assert_eq!(chapters.len(), 3);
        assert_eq!(chapters[0].title, "序章 缘起");
        assert_eq!(chapters[1].title, "第一章 初见");
        assert_eq!(chapters[2].title, "第二章 远行");
    }
}

