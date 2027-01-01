import { useRef } from "react";
import {
  CloudRain,
  Disc3,
  FolderPlus,
  Laptop,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  Waves,
  Wind,
  X,
} from "lucide-react";
import type {
  AmbientPresetId,
  LocalTrack,
  MusicSourceMode,
  RepeatMode,
  SystemMediaSession,
  SystemMediaState,
} from "../../types/music";
import { isTauriRuntime } from "../../services/tauri";
import { formatDuration } from "../../utils/themes";

interface MusicDrawerProps {
  open: boolean;
  onClose: () => void;
  mode: MusicSourceMode;
  onChangeMode: (mode: MusicSourceMode) => void;
  // System media
  systemState: SystemMediaState;
  activeSystemSession: SystemMediaSession | null;
  systemRefreshing: boolean;
  onRefreshSystem: () => void;
  onOpenSystemMediaPermission: () => void;
  onSelectSystemSession: (id: string) => void;
  onSystemAction: (
    action: "toggle" | "play" | "pause" | "next" | "previous",
    sessionId?: string,
  ) => void;
  // Local library
  tracks: LocalTrack[];
  currentTrack: LocalTrack | null;
  localPlaying: boolean;
  localCurrentTime: number;
  localDuration: number;
  volume: number;
  repeatMode: RepeatMode;
  onChangeVolume: (v: number) => void;
  onCycleRepeatMode: () => void;
  onToggleLocalPlay: () => void;
  onPrevLocal: () => void;
  onNextLocal: () => void;
  onSeekLocal: (secs: number) => void;
  onSelectTrack: (track: LocalTrack) => void;
  onRemoveTrack: (id: string) => void;
  onImportAudioFiles: () => void;
  onImportAudioFolder: () => void;
  onImportBrowserAudio: (files: FileList | File[]) => void;
  // Ambient soundscape
  ambientPreset: AmbientPresetId;
  ambientVolume: number;
  onSelectAmbient: (preset: AmbientPresetId) => void;
  onChangeAmbientVolume: (v: number) => void;
  darkSurface?: boolean;
}

const AMBIENT_OPTIONS: {
  id: AmbientPresetId;
  label: string;
  desc: string;
  icon: typeof CloudRain;
}[] = [
  { id: "rain", label: "雨落窗棂", desc: "柔和细雨", icon: CloudRain },
  { id: "brown", label: "书房暖噪", desc: "低频专注", icon: Waves },
  { id: "wind", label: "林间微风", desc: "舒缓呼吸", icon: Wind },
];

export function MusicDrawer({
  open,
  onClose,
  mode,
  onChangeMode,
  systemState,
  activeSystemSession,
  systemRefreshing,
  onRefreshSystem,
  onOpenSystemMediaPermission,
  onSelectSystemSession,
  onSystemAction,
  tracks,
  currentTrack,
  localPlaying,
  localCurrentTime,
  localDuration,
  volume,
  repeatMode,
  onChangeVolume,
  onCycleRepeatMode,
  onToggleLocalPlay,
  onPrevLocal,
  onNextLocal,
  onSeekLocal,
  onSelectTrack,
  onRemoveTrack,
  onImportAudioFiles,
  onImportAudioFolder,
  onImportBrowserAudio,
  ambientPreset,
  ambientVolume,
  onSelectAmbient,
  onChangeAmbientVolume,
  darkSurface = false,
}: MusicDrawerProps) {
  const browserAudioRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const panelCls = darkSurface
    ? "border-[#2F3442] bg-[#181B22] text-[#E6E8EE]"
    : "border-[#E3D9C6] bg-[#FFFDF8] text-[#231D17]";
  const mutedCls = darkSurface ? "text-[#8E95A5]" : "text-[#7A7065]";
  const cardCls = darkSurface
    ? "border-[#2C313E] bg-[#20242E]"
    : "border-[#E9E0CF] bg-[#F7F2E8]";

  const effectiveDuration = localDuration || currentTrack?.durationSecs || 0;
  const isAndroid = systemState.platform === "android";

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <input
        ref={browserAudioRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.flac,.wav,.ogg,.m4a,.aac,.opus"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportBrowserAudio(e.target.files);
            e.target.value = "";
          }
        }}
      />

      <section
        className={`fixed bottom-16 left-0 right-0 z-50 mx-auto flex max-h-[78vh] max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-b-0 shadow-2xl ${panelCls}`}
      >
        {/* Header with Mode Tabs */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 ${
            darkSurface ? "border-[#2B303D]" : "border-[#EAE1D0]"
          }`}
        >
          <div
            className={`flex items-center rounded-xl p-1 text-xs font-semibold ${
              darkSurface ? "bg-[#232732]" : "bg-[#EFE7D9]"
            }`}
          >
            <button
              type="button"
              onClick={() => onChangeMode("system")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition ${
                mode === "system"
                  ? "bg-[#C26D3A] text-white shadow-sm"
                  : "opacity-75 hover:opacity-100"
              }`}
            >
              <Laptop className="h-3.5 w-3.5" />
              <span>{isAndroid ? "手机正在播放" : "电脑正在播放"}</span>
              {systemState.sessions.length > 0 && !systemState.needsPermission && (
                <span className="rounded-full bg-black/20 px-1.5 text-[10px]">
                  {systemState.sessions.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onChangeMode("local")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition ${
                mode === "local"
                  ? "bg-[#C26D3A] text-white shadow-sm"
                  : "opacity-75 hover:opacity-100"
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              <span>软件本地曲库 ({tracks.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 opacity-70 transition hover:bg-black/10 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {mode === "system" ? (
            <div className="space-y-5">
              {/* Android Notification Access Permission Card */}
              {systemState.needsPermission && (
                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
                      开启「通知使用权」解锁完整手机音乐接管
                    </p>
                    <p className={`mt-1 text-[11px] leading-relaxed ${mutedCls}`}>
                      {systemState.reason ||
                        "授权后可实时显示网易云 / QQ音乐 / 汽水音乐 / Spotify / B站等的歌名与封面，并自由切换当前控制的音频 App。"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenSystemMediaPermission}
                    className="shrink-0 rounded-xl bg-[#C26D3A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#A8592B]"
                  >
                    一键前往开启
                  </button>
                </div>
              )}

              {/* System Media Hero Card */}
              <div className={`rounded-2xl border p-5 ${cardCls}`}>
                <div className="mb-3 flex items-center justify-between">
                  <span className={`text-xs font-medium ${mutedCls}`}>
                    系统级媒体接管 · 平台：{systemState.platform}
                  </span>
                  <button
                    type="button"
                    onClick={onRefreshSystem}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs opacity-75 transition hover:bg-black/8 hover:opacity-100"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        systemRefreshing ? "animate-spin" : ""
                      }`}
                    />
                    刷新会话
                  </button>
                </div>

                {!systemState.supported ? (
                  <div className="py-6 text-center">
                    <p className="text-sm font-semibold">当前运行环境未启用系统媒体接管</p>
                    <p className={`mx-auto mt-2 max-w-md text-xs leading-relaxed ${mutedCls}`}>
                      {systemState.reason ||
                        "当前平台暂不支持读取其他音乐 App，请切换到「软件本地曲库」或开启下方伴读氛围音。"}
                    </p>
                    <button
                      type="button"
                      onClick={() => onChangeMode("local")}
                      className="mt-4 rounded-xl bg-[#C26D3A] px-4 py-2 text-xs font-semibold text-white"
                    >
                      切换到软件本地曲库
                    </button>
                  </div>
                ) : activeSystemSession ? (
                  <div className="flex flex-col items-center gap-5 sm:flex-row">
                    <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-black/15 shadow-md">
                      {activeSystemSession.thumbnailDataUrl ? (
                        <img
                          src={activeSystemSession.thumbnailDataUrl}
                          alt={activeSystemSession.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Laptop className="h-10 w-10 text-[#C26D3A]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 text-center sm:text-left">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C26D3A]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#C26D3A]">
                        {activeSystemSession.appName}
                        <span>·</span>
                        <span>
                          {activeSystemSession.status === "playing"
                            ? "正在播放"
                            : activeSystemSession.status === "paused"
                              ? "已暂停"
                              : "待机"}
                        </span>
                      </span>
                      <h3 className="mt-2 truncate text-lg font-bold">
                        {activeSystemSession.title || "未知曲目"}
                      </h3>
                      <p className={`mt-0.5 truncate text-xs ${mutedCls}`}>
                        {[activeSystemSession.artist, activeSystemSession.album]
                          .filter(Boolean)
                          .join(" — ") || "未提供歌手信息"}
                      </p>

                      <div className="mt-4 flex items-center justify-center gap-3 sm:justify-start">
                        <button
                          type="button"
                          onClick={() => onSystemAction("previous")}
                          className="rounded-full border border-current/15 p-2.5 transition hover:bg-black/8"
                          title="上一首"
                        >
                          <SkipBack className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSystemAction("toggle")}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#C26D3A] text-white shadow transition hover:bg-[#A8592B]"
                          title={
                            activeSystemSession.status === "playing"
                              ? "暂停"
                              : "播放"
                          }
                        >
                          {activeSystemSession.status === "playing" ? (
                            <Pause className="h-5 w-5" />
                          ) : (
                            <Play className="h-5 w-5 translate-x-[1px]" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSystemAction("next")}
                          className="rounded-full border border-current/15 p-2.5 transition hover:bg-black/8"
                          title="下一首"
                        >
                          <SkipForward className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-8 text-center">
                    <Laptop className="mx-auto h-9 w-9 text-[#C26D3A] opacity-80" />
                    <p className="mt-3 text-sm font-semibold">
                      当前未检测到活跃的系统音乐会话
                    </p>
                    <p className={`mt-1.5 text-xs ${mutedCls}`}>
                      在电脑上打开网易云音乐、QQ音乐、Spotify、Apple Music 或浏览器播客/音乐后，这里会自动出现并支持直接切歌控制。
                    </p>
                  </div>
                )}
              </div>

              {/* Multi-app Session Switcher */}
              {systemState.sessions.length > 0 && !systemState.needsPermission && (
                <div>
                  <p className={`mb-2 text-xs font-semibold ${mutedCls}`}>
                    快速切换{isAndroid ? "手机" : "电脑"}音频源（共检测到 {systemState.sessions.length} 个会话）
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {systemState.sessions.map((s) => {
                      const selected = s.id === activeSystemSession?.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onSelectSystemSession(s.id)}
                          className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                            selected
                              ? "border-[#C26D3A] bg-[#C26D3A]/10"
                              : `${cardCls} hover:border-[#C26D3A]/45`
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold">{s.appName}</span>
                              {s.status === "playing" && (
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                              )}
                            </div>
                            <p className={`mt-0.5 truncate text-xs ${mutedCls}`}>
                              {s.title || "无曲目标题"}
                              {s.artist ? ` · ${s.artist}` : ""}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] font-medium text-[#C26D3A]">
                            {selected ? "控制中" : "切换"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Local Now Playing & Transport */}
              <div className={`rounded-2xl border p-4 ${cardCls}`}>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/15">
                    {currentTrack?.coverDataUrl ? (
                      <img
                        src={currentTrack.coverDataUrl}
                        alt={currentTrack.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Disc3
                        className={`h-8 w-8 text-[#C26D3A] ${
                          localPlaying ? "animate-spin" : ""
                        }`}
                        style={{ animationDuration: "6s" }}
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold">
                      {currentTrack?.title || "尚未选择曲目"}
                    </h3>
                    <p className={`mt-0.5 truncate text-xs ${mutedCls}`}>
                      {currentTrack
                        ? `${currentTrack.artist} · ${currentTrack.album} · ${currentTrack.format}`
                        : "导入你喜欢的纯音乐、歌单或轻音乐，离线随时伴读"}
                    </p>

                    {/* Seekbar */}
                    <div className="mt-3 flex items-center gap-2 text-[11px]">
                      <span className={mutedCls}>
                        {formatDuration(localCurrentTime)}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={effectiveDuration || 1}
                        step={0.5}
                        value={Math.min(localCurrentTime, effectiveDuration || 1)}
                        disabled={!currentTrack}
                        onChange={(e) => onSeekLocal(Number(e.target.value))}
                        className="h-1.5 flex-1 cursor-pointer accent-[#C26D3A]"
                      />
                      <span className={mutedCls}>
                        {formatDuration(effectiveDuration)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-current/10 pt-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onCycleRepeatMode}
                      className="rounded-lg p-2 opacity-75 hover:bg-black/8 hover:opacity-100"
                      title={
                        repeatMode === "list"
                          ? "列表循环"
                          : repeatMode === "one"
                            ? "单曲循环"
                            : "随机播放"
                      }
                    >
                      {repeatMode === "one" ? (
                        <Repeat1 className="h-4 w-4 text-[#C26D3A]" />
                      ) : repeatMode === "shuffle" ? (
                        <Shuffle className="h-4 w-4 text-[#C26D3A]" />
                      ) : (
                        <Repeat className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onPrevLocal}
                      disabled={!currentTrack}
                      className="rounded-full p-2 hover:bg-black/8 disabled:opacity-35"
                    >
                      <SkipBack className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onToggleLocalPlay}
                      disabled={!currentTrack}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C26D3A] text-white shadow disabled:opacity-40"
                    >
                      {localPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-[1px]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onNextLocal}
                      disabled={!currentTrack}
                      className="rounded-full p-2 hover:bg-black/8 disabled:opacity-35"
                    >
                      <SkipForward className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Volume */}
                  <div className="flex items-center gap-2">
                    <Volume2 className={`h-4 w-4 ${mutedCls}`} />
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={volume}
                      onChange={(e) => onChangeVolume(Number(e.target.value))}
                      className="h-1.5 w-24 cursor-pointer accent-[#C26D3A]"
                    />
                  </div>
                </div>
              </div>

              {/* Import & Track Queue */}
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs font-semibold ${mutedCls}`}>
                    保存在软件中的本地曲库（{tracks.length} 首）
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        isTauriRuntime()
                          ? onImportAudioFiles()
                          : browserAudioRef.current?.click()
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-[#241E18] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#3A3128]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      导入音频
                    </button>
                    {isTauriRuntime() && (
                      <button
                        type="button"
                        onClick={onImportAudioFolder}
                        className="inline-flex items-center gap-1 rounded-xl border border-current/15 px-3 py-1.5 text-xs font-medium transition hover:bg-black/8"
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        导入文件夹
                      </button>
                    )}
                  </div>
                </div>

                {tracks.length === 0 ? (
                  <div
                    className={`rounded-2xl border border-dashed p-7 text-center text-xs ${mutedCls}`}
                  >
                    还没有导入本地音乐。点击上方「导入音频」或「导入文件夹」，即可把你的 MP3 / FLAC / WAV / OGG / M4A 歌曲收藏进 InkTune。
                  </div>
                ) : (
                  <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {tracks.map((track) => {
                      const active = track.id === currentTrack?.id;
                      return (
                        <li
                          key={track.id}
                          className={`group flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition ${
                            active
                              ? "border-[#C26D3A] bg-[#C26D3A]/12"
                              : `${cardCls} hover:border-[#C26D3A]/40`
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectTrack(track)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                          >
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black/10">
                              {track.coverDataUrl ? (
                                <img
                                  src={track.coverDataUrl}
                                  alt={track.title}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <Music className="h-3.5 w-3.5 text-[#C26D3A]" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold">
                                {track.title}
                              </p>
                              <p className={`truncate text-[11px] ${mutedCls}`}>
                                {track.artist} · {track.format}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-2">
                            <span className={`text-[11px] ${mutedCls}`}>
                              {formatDuration(track.durationSecs)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onRemoveTrack(track.id)}
                              className="rounded-lg p-1 opacity-0 transition hover:bg-rose-500/15 hover:text-rose-500 group-hover:opacity-100"
                              title="从列表移除"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Procedural Ambient Reading Soundscapes */}
          <div
            className={`mt-5 rounded-2xl border p-4 ${cardCls}`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold">伴读专注氛围音（内置实时合成）</p>
                <p className={`text-[11px] ${mutedCls}`}>
                  可独立开启或叠加在轻音乐下，营造安静沉浸的阅读氛围
                </p>
              </div>
              {ambientPreset !== "none" && (
                <div className="flex items-center gap-2">
                  <Volume2 className={`h-3.5 w-3.5 ${mutedCls}`} />
                  <input
                    type="range"
                    min={0.02}
                    max={0.8}
                    step={0.02}
                    value={ambientVolume}
                    onChange={(e) => onChangeAmbientVolume(Number(e.target.value))}
                    className="h-1.5 w-24 cursor-pointer accent-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => onSelectAmbient("none")}
                    className="rounded-lg border border-current/15 px-2 py-0.5 text-[11px] hover:bg-black/8"
                  >
                    关闭
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {AMBIENT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = ambientPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onSelectAmbient(active ? "none" : opt.id)
                    }
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                      active
                        ? "border-emerald-600 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300"
                        : "border-current/10 hover:border-current/25"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{opt.label}</p>
                      <p className={`truncate text-[10px] ${mutedCls}`}>
                        {opt.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
