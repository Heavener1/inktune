import type { SystemMediaState } from "../types/music";

interface InkTuneAndroidBridge {
  setSystemBarTheme: (isDark: boolean, bgHex: string) => void;
  hasNotificationAccess: () => boolean;
  openNotificationAccessSettings: () => boolean;
  getSystemMediaState: (preferredSessionId: string) => string;
  controlSystemMedia: (action: string, sessionId: string) => boolean;
  importContentUri: (uriStr: string, category: string) => string;
}

declare global {
  interface Window {
    InkTuneAndroid?: InkTuneAndroidBridge;
    __inktuneHandleAndroidBack?: () => boolean;
  }
}

export function isAndroidNativeBridge(): boolean {
  return typeof window !== "undefined" && typeof window.InkTuneAndroid !== "undefined";
}

export function getAndroidSystemMediaState(
  preferredSessionId?: string | null,
): SystemMediaState | null {
  if (!isAndroidNativeBridge()) return null;
  try {
    const raw = window.InkTuneAndroid!.getSystemMediaState(preferredSessionId ?? "");
    return JSON.parse(raw) as SystemMediaState;
  } catch {
    return null;
  }
}

export function controlAndroidSystemMedia(
  action: "toggle" | "play" | "pause" | "next" | "previous" | "stop",
  sessionId?: string | null,
): boolean {
  if (!isAndroidNativeBridge()) return false;
  try {
    return window.InkTuneAndroid!.controlSystemMedia(action, sessionId ?? "");
  } catch {
    return false;
  }
}

export function openAndroidNotificationAccess(): boolean {
  if (!isAndroidNativeBridge()) return false;
  try {
    return window.InkTuneAndroid!.openNotificationAccessSettings();
  } catch {
    return false;
  }
}

export function syncAndroidSystemBars(isDark: boolean, bgHex: string): void {
  if (!isAndroidNativeBridge()) return;
  try {
    window.InkTuneAndroid!.setSystemBarTheme(isDark, bgHex);
  } catch {
    // ignore
  }
}

export function resolveAndroidContentUri(
  uriOrPath: string,
  category: "books" | "music",
): string {
  if (!uriOrPath.startsWith("content://") || !isAndroidNativeBridge()) {
    return uriOrPath;
  }
  try {
    const raw = window.InkTuneAndroid!.importContentUri(uriOrPath, category);
    const parsed = JSON.parse(raw) as { ok?: boolean; path?: string; error?: string };
    if (parsed.ok && parsed.path) {
      return parsed.path;
    }
    throw new Error(parsed.error || "无法导入所选文件");
  } catch (err) {
    throw err instanceof Error ? err : new Error(String(err));
  }
}
