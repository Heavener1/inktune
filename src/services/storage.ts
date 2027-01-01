import type { BookBookmark, BookItem, ReaderSettings } from "../types/book";
import type { LocalTrack } from "../types/music";

const KEYS = {
  BOOKS: "inktune_books_v1",
  BOOKMARKS: "inktune_bookmarks_v1",
  SETTINGS: "inktune_reader_settings_v1",
  TRACKS: "inktune_local_tracks_v1",
  MUSIC_PREFS: "inktune_music_prefs_v1",
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: "paper",
  fontSize: 18,
  lineHeight: 1.85,
  fontFamily: "serif",
  contentWidth: "medium",
  paragraphIndent: true,
  pdfInvertInDark: true,
};

export const BUILTIN_DEMO_BOOK_ID = "builtin-inktune-welcome-guide";

export const BUILTIN_DEMO_MARKDOWN = `# 欢迎使用 InkTune 墨韵

> 一款基于 **Rust + Tauri v2** 构建的全平台电子书阅读与双模音乐伴读工作台。

## 核心特性一览

### 1. 全能格式阅读支持
InkTune 为不同阅读场景匹配了专属渲染引擎：

- **EPUB 电子书**：内置完整目录大纲、字体与行距调节、4 套护眼主题实时注入与阅读位置记忆。
- **PDF 文档**：高清矢量 Canvas 渲染、无级缩放、页码直达、大纲跳转，夜间模式自动柔光反色。
- **Markdown 笔记**：支持代码语法高亮、KaTeX 数学公式渲染以及自动标题目录提取。
- **TXT 长篇小说**：由 **Rust 后端**自动识别 UTF-8 / GB18030 / GBK / UTF-16 编码（告别乱码），并自动正则提取章节目录。

### 2. 双模式音乐播放器（无需切出阅读窗口）
点击底部音乐栏即可一键切换两种听歌来源：

1. **电脑正在播放（系统媒体控制）**
   - 自动读取电脑上正在运行的音乐软件（如网易云音乐、QQ音乐、Spotify、Apple Music、浏览器等）。
   - 支持**多播放器会话快速切换**、查看实时专辑封面，一键播放 / 暂停 / 切歌。
2. **软件本地曲库（Built-in Local Player）**
   - 支持单个或按文件夹批量导入本地 \`MP3 / FLAC / WAV / OGG / M4A / OPUS\`，自动解析歌手与封面标签。
   - 当你在「电脑音乐」与「本地曲库」之间切换并播放时，系统会自动帮你静音或暂停另一端，互不串音。
3. **专注伴读氛围音（零依赖实时合成）**
   - 展开音乐抽屉即可随时开启「雨落窗棂」「书房暖噪」「林间微风」环境音，安静陪伴阅读。

---

## 技术示例预览（Markdown 渲染检验）

下面是 Rust 端处理智能编码检测的核心思路示例：

\`\`\`rust
pub fn decode_smart_text(bytes: &[u8]) -> (String, String) {
    if let Ok(utf8) = std::str::from_utf8(bytes) {
        return (utf8.to_string(), "UTF-8".to_string());
    }
    let (gb_decoded, _, _) = encoding_rs::GB18030.decode(bytes);
    (gb_decoded.into_owned(), "GB18030".to_string())
}
\`\`\`

行内公式渲染支持：$E = mc^2$，以及块级公式：

$$
\\int_0^\\infty e^{-x^2} \\, dx = \\frac{\\sqrt{\\pi}}{2}
$$

## 快捷操作提示

- 点击左上角 **「导入书籍」** 或直接把本地的 \`.epub\` / \`.pdf\` / \`.md\` / \`.txt\` 文件**拖进窗口**即可加入书架。
- 阅读界面支持键盘 \`←\` / \`→\` 快速翻页或切换章节，点击右上角 **「Aa」** 调整纸张主题与字号。
- 点击底部音乐栏右侧的展开按钮，可切换「电脑正在播放」与「本地曲库」完整面板。

祝你在 InkTune 墨韵拥有一段安静惬意的阅读时光。
`;

export function createBuiltinDemoBook(): BookItem {
  return {
    id: BUILTIN_DEMO_BOOK_ID,
    path: "__builtin__/welcome.md",
    fileName: "InkTune 使用指南.md",
    title: "InkTune 墨韵使用指南",
    author: "InkTune",
    format: "md",
    fileSize: BUILTIN_DEMO_MARKDOWN.length,
    wordCountEstimate: 620,
    addedAt: Date.now(),
    progress: 0,
    isBuiltInDemo: true,
  };
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadBooks(): BookItem[] {
  const list = safeParse<BookItem[]>(localStorage.getItem(KEYS.BOOKS), []);
  if (list.length === 0) {
    return [createBuiltinDemoBook()];
  }
  return list;
}

export function saveBooks(books: BookItem[]): void {
  try {
    localStorage.setItem(KEYS.BOOKS, JSON.stringify(books));
  } catch {
    // Strip large base64 covers if storage quota is exceeded
    const compact = books.map((b) => ({ ...b, coverDataUrl: null }));
    try {
      localStorage.setItem(KEYS.BOOKS, JSON.stringify(compact));
    } catch {
      // Ignore quota failure
    }
  }
}

export function loadBookmarks(): BookBookmark[] {
  return safeParse<BookBookmark[]>(localStorage.getItem(KEYS.BOOKMARKS), []);
}

export function saveBookmarks(bookmarks: BookBookmark[]): void {
  try {
    localStorage.setItem(KEYS.BOOKMARKS, JSON.stringify(bookmarks));
  } catch {
    // ignore
  }
}

export function loadReaderSettings(): ReaderSettings {
  return {
    ...DEFAULT_READER_SETTINGS,
    ...safeParse<Partial<ReaderSettings>>(localStorage.getItem(KEYS.SETTINGS), {}),
  };
}

export function saveReaderSettings(settings: ReaderSettings): void {
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadLocalTracks(): LocalTrack[] {
  return safeParse<LocalTrack[]>(localStorage.getItem(KEYS.TRACKS), []);
}

export function saveLocalTracks(tracks: LocalTrack[]): void {
  try {
    localStorage.setItem(KEYS.TRACKS, JSON.stringify(tracks));
  } catch {
    const compact = tracks.map((t) => ({ ...t, coverDataUrl: null }));
    try {
      localStorage.setItem(KEYS.TRACKS, JSON.stringify(compact));
    } catch {
      // ignore
    }
  }
}

export interface PersistedMusicPrefs {
  mode: "system" | "local";
  volume: number;
  repeatMode: "list" | "one" | "shuffle";
  lastTrackId: string | null;
  preferredSessionId: string | null;
}

export function loadMusicPrefs(): PersistedMusicPrefs {
  return {
    mode: "system",
    volume: 0.75,
    repeatMode: "list",
    lastTrackId: null,
    preferredSessionId: null,
    ...safeParse<Partial<PersistedMusicPrefs>>(
      localStorage.getItem(KEYS.MUSIC_PREFS),
      {},
    ),
  };
}

export function saveMusicPrefs(prefs: PersistedMusicPrefs): void {
  try {
    localStorage.setItem(KEYS.MUSIC_PREFS, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}
