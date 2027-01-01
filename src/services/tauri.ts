import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import type { BookFormat, MarkdownBookContent, TxtBookData } from "../types/book";
import type { LocalTrack, SystemMediaState } from "../types/music";
import {
  controlAndroidSystemMedia,
  getAndroidSystemMediaState,
  isAndroidNativeBridge,
  resolveAndroidContentUri,
} from "./android";

export interface BookFileInfoDto {
  path: string;
  fileName: string;
  title: string;
  author: string;
  format: BookFormat;
  fileSize: number;
  coverDataUrl?: string | null;
  wordCountEstimate?: number | null;
}

export interface LocalTrackInfoDto {
  path: string;
  fileName: string;
  title: string;
  artist: string;
  album: string;
  durationSecs: number;
  format: string;
  fileSize: number;
  coverDataUrl?: string | null;
}

export function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)
  );
}

export function getAudioAssetUrl(filePath: string): string {
  if (!isTauriRuntime()) {
    return filePath;
  }
  return convertFileSrc(filePath);
}

export async function inspectBook(path: string): Promise<BookFileInfoDto> {
  return invoke<BookFileInfoDto>("inspect_book", { path });
}

export async function readBookBytes(path: string): Promise<ArrayBuffer> {
  return invoke<ArrayBuffer>("read_book_bytes", { path });
}

export async function loadMarkdownBook(path: string): Promise<MarkdownBookContent> {
  return invoke<MarkdownBookContent>("load_markdown_book", { path });
}

export async function loadTxtBook(path: string): Promise<TxtBookData> {
  return invoke<TxtBookData>("load_txt_book", { path });
}

export async function saveUploadedBytes(
  filename: string,
  category: "books" | "music",
  bytes: Uint8Array,
): Promise<string> {
  return invoke<string>("save_uploaded_bytes", {
    filename,
    category,
    bytes: Array.from(bytes),
  });
}

export async function inspectAudio(path: string): Promise<LocalTrackInfoDto> {
  return invoke<LocalTrackInfoDto>("inspect_audio", { path });
}

export async function scanAudioFolder(folderPath: string): Promise<LocalTrackInfoDto[]> {
  return invoke<LocalTrackInfoDto[]>("scan_audio_folder", { folderPath });
}

export async function readAudioBytes(path: string): Promise<ArrayBuffer> {
  return invoke<ArrayBuffer>("read_audio_bytes", { path });
}

export async function getSystemMediaState(
  preferredSessionId?: string | null,
): Promise<SystemMediaState> {
  if (isAndroidNativeBridge()) {
    const androidState = getAndroidSystemMediaState(preferredSessionId);
    if (androidState) return androidState;
  }
  if (!isTauriRuntime()) {
    return {
      supported: false,
      platform: "web-preview",
      reason: "当前处于浏览器预览模式；运行 Tauri 客户端后将实时接管设备正在播放的音乐（网易云 / QQ音乐 / Spotify / 浏览器等）。",
      activeSessionId: null,
      sessions: [],
    };
  }
  return invoke<SystemMediaState>("get_system_media_state", {
    preferredSessionId: preferredSessionId ?? null,
  });
}

export async function controlSystemMedia(
  action: "toggle" | "play" | "pause" | "next" | "previous" | "stop",
  sessionId?: string | null,
): Promise<boolean> {
  if (isAndroidNativeBridge()) {
    return controlAndroidSystemMedia(action, sessionId);
  }
  if (!isTauriRuntime()) return false;
  return invoke<boolean>("control_system_media", {
    action,
    sessionId: sessionId ?? null,
  });
}

export async function pickBookFiles(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    multiple: true,
    title: "导入电子书资源（EPUB / PDF / Markdown / TXT）",
    filters: [
      {
        name: "电子书资源",
        extensions: ["epub", "pdf", "md", "markdown", "txt"],
      },
    ],
  });
  if (!selected) return [];
  const rawPaths = Array.isArray(selected) ? selected : [selected];
  return rawPaths.map((p) => resolveAndroidContentUri(p, "books"));
}

export async function pickAudioFiles(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    multiple: true,
    title: "导入本地音乐到 InkTune 曲库",
    filters: [
      {
        name: "音频文件",
        extensions: ["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus", "webm"],
      },
    ],
  });
  if (!selected) return [];
  const rawPaths = Array.isArray(selected) ? selected : [selected];
  return rawPaths.map((p) => resolveAndroidContentUri(p, "music"));
}

export async function pickAudioFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { open } = await import("@tauri-apps/plugin-dialog");
  const selected = await open({
    directory: true,
    multiple: false,
    title: "选择要扫描导入的本地音乐文件夹",
  });
  if (!selected || Array.isArray(selected)) return null;
  return selected;
}

export function trackDtoToLocalTrack(dto: LocalTrackInfoDto): LocalTrack {
  return {
    id: `track_${btoa(unescape(encodeURIComponent(dto.path))).slice(0, 24)}_${dto.fileSize}`,
    path: dto.path,
    fileName: dto.fileName,
    title: dto.title,
    artist: dto.artist,
    album: dto.album,
    durationSecs: dto.durationSecs,
    format: dto.format,
    fileSize: dto.fileSize,
    coverDataUrl: dto.coverDataUrl ?? null,
    addedAt: Date.now(),
  };
}
