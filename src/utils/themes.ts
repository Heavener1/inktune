import type { BookFormat, ReaderSettings, ReadingThemeId } from "../types/book";

export interface ReadingThemeSpec {
  id: ReadingThemeId;
  name: string;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  isDark: boolean;
}

export const READING_THEMES: Record<ReadingThemeId, ReadingThemeSpec> = {
  paper: {
    id: "paper",
    name: "暖纸",
    bg: "#FAF6EE",
    surface: "#F3EDE1",
    text: "#2A241E",
    muted: "#7A7065",
    border: "#E6DEC9",
    accent: "#B85D2C",
    isDark: false,
  },
  sepia: {
    id: "sepia",
    name: "羊皮",
    bg: "#F1E6D0",
    surface: "#E7D9BC",
    text: "#382B1E",
    muted: "#7B6853",
    border: "#D8C6A5",
    accent: "#A64E21",
    isDark: false,
  },
  sage: {
    id: "sage",
    name: "护眼绿",
    bg: "#E7EFE4",
    surface: "#DCE7D8",
    text: "#213024",
    muted: "#5B6F5F",
    border: "#CBDAC7",
    accent: "#3B7A57",
    isDark: false,
  },
  midnight: {
    id: "midnight",
    name: "静夜",
    bg: "#15171C",
    surface: "#1E2129",
    text: "#D7DAE0",
    muted: "#8B91A0",
    border: "#2D313D",
    accent: "#E08B55",
    isDark: true,
  },
};

export function resolveFontFamily(family: ReaderSettings["fontFamily"]): string {
  switch (family) {
    case "serif":
      return '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, serif';
    case "mono":
      return '"JetBrains Mono", "Cascadia Code", "Fira Code", Consolas, monospace';
    default:
      return '"PingFang SC", "Microsoft YaHei UI", "Noto Sans SC", system-ui, sans-serif';
  }
}

export function resolveContentMaxWidth(width: ReaderSettings["contentWidth"]): string {
  switch (width) {
    case "narrow":
      return "660px";
    case "wide":
      return "980px";
    default:
      return "780px";
  }
}

const COVER_PALETTES = [
  { bg: "from-[#3A4D39] to-[#263527]", accent: "#DCE7D8" },
  { bg: "from-[#7D4F35] to-[#523220]", accent: "#F8E8DC" },
  { bg: "from-[#354B63] to-[#1F2E3E]", accent: "#DCE7F5" },
  { bg: "from-[#5D4157] to-[#3B2637]", accent: "#F1E3EE" },
  { bg: "from-[#7B6239] to-[#4E3D21]", accent: "#F7EFE0" },
  { bg: "from-[#2F5254] to-[#1C3335]", accent: "#DDF0F0" },
];

export function getBookCoverPalette(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return COVER_PALETTES[hash % COVER_PALETTES.length];
}

export function formatBadgeStyle(format: BookFormat): { label: string; cls: string } {
  switch (format) {
    case "epub":
      return { label: "EPUB", cls: "bg-amber-600/90 text-amber-50" };
    case "pdf":
      return { label: "PDF", cls: "bg-rose-700/90 text-rose-50" };
    case "md":
      return { label: "MD", cls: "bg-emerald-700/90 text-emerald-50" };
    case "txt":
      return { label: "TXT", cls: "bg-slate-700/90 text-slate-50" };
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
