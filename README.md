# InkTune 墨韵

一款基于 **Rust + Tauri v2 + React + TypeScript + Tailwind CSS** 构建的全平台电子书阅读与双模音乐伴读工具。

## 核心功能

### 1. 全能电子书阅读器
- **EPUB**：基于 `epubjs`，支持目录大纲、进度/位置记忆、翻页快捷键以及 4 套护眼主题实时注入。
- **PDF**：基于 `pdfjs-dist`，支持高清 Canvas 渲染、无级缩放/适应宽度、页码直达、大纲跳转，以及静夜模式柔光反色。
- **Markdown**：基于 `markdown-it` + `highlight.js` + `KaTeX`，支持代码语法高亮、数学公式和自动提取标题目录。
- **TXT**：由 **Rust 后端**实现编码自动识别（UTF-8 / UTF-16 / GB18030 / GBK 防乱码）与智能中英文正则分章，大文件长篇小说也可秒开。
- **阅读体验**：暖纸 / 羊皮 / 护眼绿 / 静夜 4 套主题、字号/字体/版心调节、书签管理、拖拽一键导入书籍与音频。

### 2. 双模式伴读音乐播放器（无需离开阅读窗口）
- **模式一：电脑正在播放（系统媒体控制）**
  - **Windows**：Rust 原生调用 WinRT SMTC（`GlobalSystemMediaTransportControlsSessionManager`），实时同步网易云音乐、QQ音乐、Spotify、浏览器等正在播放的曲目、歌手、封面，支持**多播放源会话一键切换**及播放/暂停/上下曲。
  - **Linux**：Rust 通过 `zbus` 接入 D-Bus `MPRIS2` 协议。
  - **macOS**：通过 AppleScript 同步并控制 Apple Music / Spotify。
- **模式二：软件本地曲库（内置播放器）**
  - 支持导入单个音频或递归扫描整个音乐文件夹（`MP3 / FLAC / WAV / OGG / M4A / AAC / OPUS`）。
  - Rust `lofty` 引擎自动解析歌手、专辑、时长与内嵌专辑封面。
  - **智能防串音**：在「电脑音乐」与「本地曲库」之间切换并播放时，自动暂停另一端。
- **伴读氛围音（零依赖实时合成）**
  - 内置 Web Audio 合成的「雨落窗棂」「书房暖噪」「林间微风」环境音，可独立开启或微调音量叠加。

## 下载安装包（全平台 Release）

前往 [GitHub Releases](https://github.com/Heavener1/inktune/releases) 直接下载各平台预编译安装包：
- **Windows (x64)**：`.exe`（NSIS 安装程序） / `.msi`
- **macOS (Apple Silicon & Intel)**：`_aarch64.dmg` / `_x64.dmg`
- **Linux (x64)**：`.AppImage` / `.deb` / `.rpm`
- **Android (ARM64)**：`_android_arm64.apk`

每次推送 `v*` 标签（例如 `git tag v0.1.0 && git push origin v0.1.0`）都会通过 [release.yml](.github/workflows/release.yml) 自动构建所有平台并发布到 GitHub Releases。

## 跨平台支持与开发指南

### 环境依赖
- **Node.js** 20+
- **Rust** 1.80+（`rustup`）
- **Windows**：Visual Studio 2022 Build Tools（C++ 桌面开发工作负载） + WebView2
- **macOS**：Xcode Command Line Tools
- **Linux**：`libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`

### 桌面端开发与打包

```bash
# 安装前端依赖
npm install

# 启动桌面端开发模式（热重载）
npm run tauri:dev

# 构建生产安装包
npm run tauri:build
```

### 移动端构建（Tauri v2 Android / iOS）

项目已按 Tauri v2 移动端规范初始化（`crate-type = ["staticlib", "cdylib", "rlib"]`、`#[cfg_attr(mobile, tauri::mobile_entry_point)]` 与响应式布局）：

```bash
# Android（需提前配置 ANDROID_HOME、NDK_HOME 及 Rust Android targets）
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
npm run tauri:android:init
npm run tauri:android:dev

# iOS（仅限 macOS + Xcode）
rustup target add aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim
npm run tauri:ios:init
npm run tauri:ios:dev
```

> 注：移动端受操作系统沙盒限制，无法读取或控制其他音乐 App，移动端将自动默认使用「软件本地曲库」与「伴读氛围音」模式。

## 技术栈
- **Shell / Native**: Rust + Tauri v2 (`tauri-plugin-dialog`, `tauri-plugin-fs`, `tauri-plugin-opener`)
- **Rust Crates**: `windows` (WinRT SMTC), `zbus` (Linux MPRIS2), `lofty`, `chardetng`, `encoding_rs`, `zip`, `regex`
- **Frontend**: React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + `lucide-react`
- **Format Engines**: `epubjs`, `pdfjs-dist`, `markdown-it`, `highlight.js`, `katex`
