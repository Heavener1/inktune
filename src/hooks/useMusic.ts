import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AmbientPresetId,
  LocalTrack,
  MusicSourceMode,
  RepeatMode,
  SystemMediaSession,
  SystemMediaState,
} from "../types/music";
import {
  controlSystemMedia,
  getAudioAssetUrl,
  getSystemMediaState,
  inspectAudio,
  isTauriRuntime,
  pickAudioFiles,
  pickAudioFolder,
  readAudioBytes,
  saveUploadedBytes,
  scanAudioFolder,
  trackDtoToLocalTrack,
} from "../services/tauri";
import {
  loadLocalTracks,
  loadMusicPrefs,
  saveLocalTracks,
  saveMusicPrefs,
} from "../services/storage";
import { ambientEngine } from "../utils/ambientNoise";
import { openAndroidNotificationAccess } from "../services/android";

const browserAudioUrlCache = new Map<string, string>();

export function useMusic() {
  const initialPrefs = useMemo(() => loadMusicPrefs(), []);

  const [mode, setMode] = useState<MusicSourceMode>(initialPrefs.mode);
  const [tracks, setTracks] = useState<LocalTrack[]>(() => loadLocalTracks());
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(
    initialPrefs.lastTrackId,
  );
  const [localPlaying, setLocalPlaying] = useState(false);
  const [localCurrentTime, setLocalCurrentTime] = useState(0);
  const [localDuration, setLocalDuration] = useState(0);
  const [volume, setVolume] = useState(initialPrefs.volume);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(initialPrefs.repeatMode);

  // System media state (Windows SMTC / Linux MPRIS / macOS AppleScript)
  const [preferredSessionId, setPreferredSessionId] = useState<string | null>(
    initialPrefs.preferredSessionId,
  );
  const [systemState, setSystemState] = useState<SystemMediaState>({
    supported: isTauriRuntime(),
    platform: isTauriRuntime() ? "desktop" : "web-preview",
    reason: null,
    activeSessionId: null,
    sessions: [],
  });
  const [systemRefreshing, setSystemRefreshing] = useState(false);

  // Built-in procedural ambient soundscape
  const [ambientPreset, setAmbientPreset] = useState<AmbientPresetId>("none");
  const [ambientVolume, setAmbientVolume] = useState(0.28);

  const [musicNotice, setMusicNotice] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const showNotice = useCallback((msg: string) => {
    setMusicNotice(msg);
    setTimeout(() => {
      setMusicNotice((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Persist tracks & preferences
  useEffect(() => {
    saveLocalTracks(tracks);
  }, [tracks]);

  useEffect(() => {
    saveMusicPrefs({
      mode,
      volume,
      repeatMode,
      lastTrackId: currentTrackId,
      preferredSessionId,
    });
  }, [mode, volume, repeatMode, currentTrackId, preferredSessionId]);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? tracks[0] ?? null,
    [tracks, currentTrackId],
  );

  const activeSystemSession: SystemMediaSession | null = useMemo(() => {
    if (systemState.sessions.length === 0) return null;
    if (preferredSessionId) {
      const found = systemState.sessions.find((s) => s.id === preferredSessionId);
      if (found) return found;
    }
    if (systemState.activeSessionId) {
      const found = systemState.sessions.find(
        (s) => s.id === systemState.activeSessionId,
      );
      if (found) return found;
    }
    return systemState.sessions[0] ?? null;
  }, [systemState, preferredSessionId]);

  // Poll OS system media state
  const refreshSystemMedia = useCallback(async () => {
    try {
      setSystemRefreshing(true);
      const st = await getSystemMediaState(preferredSessionId);
      setSystemState(st);
      if (!st.supported && mode === "system" && isTauriRuntime() && st.platform !== "android") {
        // On platforms where system media control isn't permitted (e.g. iOS), default to local mode
        setMode("local");
      }
    } catch {
      // Keep last known state silently
    } finally {
      setSystemRefreshing(false);
    }
  }, [preferredSessionId, mode]);

  useEffect(() => {
    void refreshSystemMedia();
    const onNativeEvent = () => {
      void refreshSystemMedia();
    };
    window.addEventListener("inktune-android-ready", onNativeEvent);
    window.addEventListener("inktune-android-resume", onNativeEvent);

    let timer: number | undefined;
    if (isTauriRuntime()) {
      timer = window.setInterval(() => {
        if (!document.hidden) {
          void refreshSystemMedia();
        }
      }, 2200);
    }
    return () => {
      window.removeEventListener("inktune-android-ready", onNativeEvent);
      window.removeEventListener("inktune-android-resume", onNativeEvent);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [refreshSystemMedia]);

  const openSystemMediaPermission = useCallback(() => {
    const ok = openAndroidNotificationAccess();
    if (ok) {
      showNotice("请在系统列表中找到「InkTune」并开启通知使用权，返回后自动生效");
    }
  }, [showNotice]);

  // Initialize hidden HTMLAudioElement once
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audio.volume = volume;
    audioRef.current = audio;

    const onTimeUpdate = () => setLocalCurrentTime(audio.currentTime || 0);
    const onLoadedMeta = () => setLocalDuration(audio.duration || 0);
    const onPlay = () => setLocalPlaying(true);
    const onPause = () => setLocalPlaying(false);

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMeta);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);

    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMeta);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const loadAndPlayTrack = useCallback(
    async (track: LocalTrack, autoPlay: boolean) => {
      const audio = audioRef.current;
      if (!audio) return;

      // Smart handoff: if OS media is currently playing, pause it so the two sources never clash
      if (autoPlay && activeSystemSession?.status === "playing") {
        void controlSystemMedia("pause", activeSystemSession.id);
      }

      setCurrentTrackId(track.id);
      setLocalCurrentTime(0);
      setLocalDuration(track.durationSecs || 0);

      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }

      let srcUrl = browserAudioUrlCache.get(track.path);
      if (!srcUrl) {
        srcUrl = getAudioAssetUrl(track.path);
      }

      audio.src = srcUrl;
      audio.load();

      if (autoPlay) {
        try {
          await audio.play();
        } catch {
          // Fallback: stream bytes directly via Rust IPC -> Blob URL (handles edge-case filenames)
          if (isTauriRuntime()) {
            try {
              const buf = await readAudioBytes(track.path);
              const blob = new Blob([buf]);
              const url = URL.createObjectURL(blob);
              blobUrlRef.current = url;
              audio.src = url;
              await audio.play();
            } catch (err) {
              showNotice(`音频播放失败：${String(err)}`);
            }
          }
        }
      }
    },
    [activeSystemSession, showNotice],
  );

  const playNextLocal = useCallback(() => {
    if (tracks.length === 0) return;
    if (repeatMode === "one" && currentTrack) {
      void loadAndPlayTrack(currentTrack, true);
      return;
    }
    if (repeatMode === "shuffle" && tracks.length > 1) {
      const candidates = tracks.filter((t) => t.id !== currentTrack?.id);
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (next) void loadAndPlayTrack(next, true);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrack?.id);
    const next = tracks[(idx + 1) % tracks.length];
    if (next) void loadAndPlayTrack(next, true);
  }, [tracks, currentTrack, repeatMode, loadAndPlayTrack]);

  const playPrevLocal = useCallback(() => {
    if (tracks.length === 0) return;
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrack?.id);
    const prev = tracks[(idx - 1 + tracks.length) % tracks.length];
    if (prev) void loadAndPlayTrack(prev, true);
  }, [tracks, currentTrack, loadAndPlayTrack]);

  // Wire up track-ended auto-advance
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => playNextLocal();
    audio.addEventListener("ended", onEnded);
    return () => audio.removeEventListener("ended", onEnded);
  }, [playNextLocal]);

  const toggleLocalPlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (!audio.src) {
      await loadAndPlayTrack(currentTrack, true);
      return;
    }
    if (audio.paused) {
      if (activeSystemSession?.status === "playing") {
        void controlSystemMedia("pause", activeSystemSession.id);
      }
      try {
        await audio.play();
      } catch {
        await loadAndPlayTrack(currentTrack, true);
      }
    } else {
      audio.pause();
    }
  }, [currentTrack, loadAndPlayTrack, activeSystemSession]);

  const seekLocal = useCallback((secs: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = secs;
    setLocalCurrentTime(secs);
  }, []);

  const selectLocalTrack = useCallback(
    (track: LocalTrack) => {
      setMode("local");
      void loadAndPlayTrack(track, true);
    },
    [loadAndPlayTrack],
  );

  const removeLocalTrack = useCallback(
    (trackId: string) => {
      setTracks((prev) => prev.filter((t) => t.id !== trackId));
      if (currentTrackId === trackId) {
        audioRef.current?.pause();
        setCurrentTrackId(null);
      }
    },
    [currentTrackId],
  );

  const importAudioPaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      let added = 0;
      for (const p of paths) {
        try {
          const dto = await inspectAudio(p);
          const track = trackDtoToLocalTrack(dto);
          setTracks((prev) => {
            if (prev.some((t) => t.path === track.path)) return prev;
            added += 1;
            return [...prev, track];
          });
        } catch {
          // skip unreadable
        }
      }
      if (added > 0) {
        setMode("local");
        showNotice(`已导入 ${added} 首音乐到本地曲库`);
      }
    },
    [showNotice],
  );

  const importLocalAudioFiles = useCallback(async () => {
    if (!isTauriRuntime()) {
      showNotice("浏览器预览模式请通过「添加本地音频」文件选择器导入");
      return;
    }
    const paths = await pickAudioFiles();
    await importAudioPaths(paths);
  }, [importAudioPaths, showNotice]);

  const importLocalAudioFolder = useCallback(async () => {
    if (!isTauriRuntime()) return;
    const folder = await pickAudioFolder();
    if (!folder) return;
    try {
      const list = await scanAudioFolder(folder);
      const newTracks = list.map(trackDtoToLocalTrack);
      let added = 0;
      setTracks((prev) => {
        const existing = new Set(prev.map((t) => t.path));
        const fresh = newTracks.filter((t) => !existing.has(t.path));
        added = fresh.length;
        return [...prev, ...fresh];
      });
      showNotice(
        added > 0 ? `已扫描并导入 ${added} 首音乐` : "文件夹中暂无新增音乐",
      );
    } catch (err) {
      showNotice(`扫描目录失败：${String(err)}`);
    }
  }, [showNotice]);

  const importBrowserAudioFiles = useCallback(
    async (files: FileList | File[]) => {
      const arr = Array.from(files);
      if (arr.length === 0) return;
      let added = 0;
      for (const file of arr) {
        if (isTauriRuntime()) {
          const buf = new Uint8Array(await file.arrayBuffer());
          const savedPath = await saveUploadedBytes(file.name, "music", buf);
          const dto = await inspectAudio(savedPath);
          const track = trackDtoToLocalTrack(dto);
          setTracks((prev) => [...prev.filter((t) => t.path !== track.path), track]);
          added += 1;
        } else {
          const key = `__browser_audio__/${Date.now()}_${file.name}`;
          const objUrl = URL.createObjectURL(file);
          browserAudioUrlCache.set(key, objUrl);
          const stem = file.name.replace(/\.[^.]+$/, "");
          const ext = file.name.split(".").pop()?.toUpperCase() ?? "AUDIO";
          const track: LocalTrack = {
            id: `track_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            path: key,
            fileName: file.name,
            title: stem,
            artist: "本地导入",
            album: "本地曲库",
            durationSecs: 0,
            format: ext,
            fileSize: file.size,
            addedAt: Date.now(),
          };
          setTracks((prev) => [...prev, track]);
          added += 1;
        }
      }
      if (added > 0) {
        setMode("local");
        showNotice(`已导入 ${added} 首音乐`);
      }
    },
    [showNotice],
  );

  // System media controls with smart local audio pause
  const sendSystemAction = useCallback(
    async (
      action: "toggle" | "play" | "pause" | "next" | "previous",
      overrideSessionId?: string,
    ) => {
      const sid = overrideSessionId ?? activeSystemSession?.id ?? null;
      if (
        (action === "play" ||
          (action === "toggle" && activeSystemSession?.status !== "playing")) &&
        localPlaying
      ) {
        audioRef.current?.pause();
      }
      await controlSystemMedia(action, sid);
      setTimeout(() => {
        void refreshSystemMedia();
      }, 280);
    },
    [activeSystemSession, localPlaying, refreshSystemMedia],
  );

  const selectSystemSession = useCallback(
    (sessionId: string) => {
      setPreferredSessionId(sessionId);
      setMode("system");
      setTimeout(() => {
        void refreshSystemMedia();
      }, 150);
    },
    [refreshSystemMedia],
  );

  // Ambient focus soundscape
  const selectAmbientPreset = useCallback((preset: AmbientPresetId) => {
    setAmbientPreset(preset);
    ambientEngine.start(preset);
  }, []);

  const updateAmbientVolume = useCallback((val: number) => {
    setAmbientVolume(val);
    ambientEngine.setVolume(val);
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) =>
      prev === "list" ? "one" : prev === "one" ? "shuffle" : "list",
    );
  }, []);

  return {
    mode,
    setMode,
    // Local library
    tracks,
    currentTrack,
    localPlaying,
    localCurrentTime,
    localDuration,
    volume,
    setVolume,
    repeatMode,
    cycleRepeatMode,
    toggleLocalPlay,
    playNextLocal,
    playPrevLocal,
    seekLocal,
    selectLocalTrack,
    removeLocalTrack,
    importAudioPaths,
    importLocalAudioFiles,
    importLocalAudioFolder,
    importBrowserAudioFiles,
    // System media
    systemState,
    activeSystemSession,
    systemRefreshing,
    refreshSystemMedia,
    openSystemMediaPermission,
    sendSystemAction,
    selectSystemSession,
    // Ambient soundscape
    ambientPreset,
    ambientVolume,
    selectAmbientPreset,
    updateAmbientVolume,
    musicNotice,
  };
}
