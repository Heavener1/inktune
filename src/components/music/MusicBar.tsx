import {
  ChevronUp,
  Disc3,
  Laptop,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Wind,
} from "lucide-react";
import type {
  AmbientPresetId,
  LocalTrack,
  MusicSourceMode,
  SystemMediaSession,
  SystemMediaState,
} from "../../types/music";
import { formatDuration } from "../../utils/themes";

interface MusicBarProps {
  mode: MusicSourceMode;
  onChangeMode: (mode: MusicSourceMode) => void;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  // System media
  systemState: SystemMediaState;
  activeSystemSession: SystemMediaSession | null;
  onSystemAction: (action: "toggle" | "next" | "previous") => void;
  // Local library
  currentTrack: LocalTrack | null;
  localPlaying: boolean;
  localCurrentTime: number;
  localDuration: number;
  onToggleLocalPlay: () => void;
  onPrevLocal: () => void;
  onNextLocal: () => void;
  // Ambient
  ambientPreset: AmbientPresetId;
  darkSurface?: boolean;
}

export function MusicBar({
  mode,
  onChangeMode,
  drawerOpen,
  onToggleDrawer,
  systemState,
  activeSystemSession,
  onSystemAction,
  currentTrack,
  localPlaying,
  localCurrentTime,
  localDuration,
  onToggleLocalPlay,
  onPrevLocal,
  onNextLocal,
  ambientPreset,
  darkSurface = false,
}: MusicBarProps) {
  const isSystem = mode === "system";
  const isAndroid = systemState.platform === "android";
  const isPlaying = isSystem
    ? activeSystemSession?.status === "playing"
    : localPlaying;

  const title = isSystem
    ? activeSystemSession?.title ||
      (systemState.sessions.length === 0
        ? isAndroid
          ? "暂未检测到手机正在播放音频"
          : "暂未检测到电脑正在播放音乐"
        : activeSystemSession?.appName || "系统媒体")
    : currentTrack?.title || "本地曲库为空 · 点此导入音乐";

  const subtitle = isSystem
    ? activeSystemSession
      ? `${activeSystemSession.appName}${
          activeSystemSession.artist ? ` · ${activeSystemSession.artist}` : ""
        }`
      : systemState.supported
        ? isAndroid
          ? "点此开启通知使用权或播放其他音乐 App"
          : "打开网易云 / QQ音乐 / Spotify 后自动同步"
        : "点击切换到软件本地曲库"
    : currentTrack
      ? `${currentTrack.artist} · ${formatDuration(localCurrentTime)} / ${formatDuration(
          localDuration || currentTrack.durationSecs,
        )}`
      : "支持 MP3 / FLAC / WAV / OGG / M4A 与伴读白噪音";

  const cover = isSystem
    ? activeSystemSession?.thumbnailDataUrl
    : currentTrack?.coverDataUrl;

  return (
    <div
      className={`fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-xl transition-colors ${
        darkSurface
          ? "border-[#2D313D] bg-[#181B22]/92 text-[#E5E7EC]"
          : "border-[#E3D9C6] bg-[#FFFDF8]/92 text-[#231D17]"
      }`}
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
    >
      <div className="mx-auto flex h-16 max-w-screen-2xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-5">
        {/* Left: Track artwork + title */}
        <button
          type="button"
          onClick={onToggleDrawer}
          className="flex min-w-0 flex-1 items-center gap-3 text-left transition hover:opacity-90"
        >
          <div
            className={`relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl shadow-sm ${
              darkSurface ? "bg-[#262B36]" : "bg-[#EFE7D8]"
            }`}
          >
            {cover ? (
              <img src={cover} alt={title} className="h-full w-full object-cover" />
            ) : isSystem ? (
              <Laptop className="h-4 w-4 text-[#C26D3A]" />
            ) : (
              <Disc3
                className={`h-5 w-5 text-[#C26D3A] ${
                  localPlaying ? "animate-spin" : ""
                }`}
                style={{ animationDuration: "6s" }}
              />
            )}
            {isPlaying && (
              <span className="absolute bottom-1 right-1 flex h-2.5 items-end gap-[1.5px] rounded bg-black/60 px-1 py-0.5">
                <span className="eq-bar-1 h-2 w-[2px] rounded-full bg-amber-400" />
                <span className="eq-bar-2 h-2 w-[2px] rounded-full bg-amber-400" />
                <span className="eq-bar-3 h-2 w-[2px] rounded-full bg-amber-400" />
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-semibold sm:text-sm">{title}</p>
              {ambientPreset !== "none" && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-600/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                  <Wind className="h-2.5 w-2.5" />
                  氛围音
                </span>
              )}
            </div>
            <p
              className={`truncate text-[11px] ${
                darkSurface ? "text-[#9097A6]" : "text-[#7A7065]"
              }`}
            >
              {subtitle}
            </p>
          </div>
        </button>

        {/* Center: Mode Quick Switcher (Device Media <-> Local App Music) */}
        <div
          className={`hidden shrink-0 items-center rounded-xl p-1 text-[11px] font-semibold md:flex ${
            darkSurface ? "bg-[#232731]" : "bg-[#F1E9DC]"
          }`}
        >
          <button
            type="button"
            onClick={() => onChangeMode("system")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition ${
              isSystem
                ? "bg-[#C26D3A] text-white shadow-sm"
                : "opacity-70 hover:opacity-100"
            }`}
            title={isAndroid ? "控制手机正在播放的音乐软件" : "快速切换并控制电脑正在播放的音乐软件"}
          >
            <Laptop className="h-3.5 w-3.5" />
            <span>{isAndroid ? "手机音频" : "电脑音乐"}</span>
            {systemState.sessions.length > 0 && !systemState.needsPermission && (
              <span className="rounded-full bg-black/15 px-1.5 text-[10px]">
                {systemState.sessions.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onChangeMode("local")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 transition ${
              !isSystem
                ? "bg-[#C26D3A] text-white shadow-sm"
                : "opacity-70 hover:opacity-100"
            }`}
            title="播放保存在 InkTune 内的本地曲库"
          >
            <Music className="h-3.5 w-3.5" />
            <span>本地曲库</span>
          </button>
        </div>

        {/* Mobile Compact 1-Tap Mode Switcher */}
        <button
          type="button"
          onClick={() => onChangeMode(isSystem ? "local" : "system")}
          className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold md:hidden ${
            darkSurface
              ? "bg-[#262B36] text-amber-300"
              : "bg-[#F1E9DC] text-[#A45225]"
          }`}
          title="点击在系统音频与本地曲库间切换"
        >
          {isSystem ? (
            <>
              <Laptop className="h-3 w-3" />
              <span>{isAndroid ? "手机" : "电脑"}</span>
            </>
          ) : (
            <>
              <Music className="h-3 w-3" />
              <span>本地</span>
            </>
          )}
        </button>

        {/* Right: Transport Controls + Expand Drawer */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={() =>
              isSystem ? onSystemAction("previous") : onPrevLocal()
            }
            disabled={isSystem ? !activeSystemSession : !currentTrack}
            className="rounded-full p-2 transition hover:bg-black/8 disabled:opacity-30"
            title="上一首"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (isSystem) {
                if (activeSystemSession) {
                  onSystemAction("toggle");
                } else {
                  onToggleDrawer();
                }
              } else if (currentTrack) {
                onToggleLocalPlay();
              } else {
                onToggleDrawer();
              }
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C26D3A] text-white shadow-sm transition hover:bg-[#A95A2B]"
            title={isPlaying ? "暂停" : "播放"}
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => (isSystem ? onSystemAction("next") : onNextLocal())}
            disabled={isSystem ? !activeSystemSession : !currentTrack}
            className="rounded-full p-2 transition hover:bg-black/8 disabled:opacity-30"
            title="下一首"
          >
            <SkipForward className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleDrawer}
            className={`ml-1 inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              darkSurface
                ? "border-[#323745] hover:bg-white/10"
                : "border-[#DFD5C3] hover:bg-black/5"
            }`}
            title="展开音乐与氛围音面板"
          >
            <ChevronUp
              className={`h-4 w-4 transition-transform ${
                drawerOpen ? "rotate-180" : ""
              }`}
            />
            <span className="hidden sm:inline">曲库</span>
          </button>
        </div>
      </div>
    </div>
  );
}
