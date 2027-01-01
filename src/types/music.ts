export type MusicSourceMode = "system" | "local";

export type RepeatMode = "list" | "one" | "shuffle";

export type AmbientPresetId = "none" | "rain" | "brown" | "wind";

export interface SystemMediaSession {
  id: string;
  appName: string;
  title: string;
  artist: string;
  album: string;
  status: "playing" | "paused" | "stopped" | "unknown" | string;
  isCurrent: boolean;
  thumbnailDataUrl?: string | null;
  canPlay: boolean;
  canPause: boolean;
  canNext: boolean;
  canPrevious: boolean;
}

export interface SystemMediaState {
  supported: boolean;
  platform: string;
  needsPermission?: boolean;
  reason?: string | null;
  activeSessionId?: string | null;
  sessions: SystemMediaSession[];
}

export interface LocalTrack {
  id: string;
  path: string;
  fileName: string;
  title: string;
  artist: string;
  album: string;
  durationSecs: number;
  format: string;
  fileSize: number;
  coverDataUrl?: string | null;
  addedAt: number;
}
