import { useEffect, useRef, useState } from "react";
import ePub, { type Book as EpubBook, type NavItem, type Rendition } from "epubjs";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { BookItem, ReaderSettings, TocEntry } from "../../types/book";
import { isTauriRuntime, readBookBytes } from "../../services/tauri";
import { getBrowserCachedFile } from "../../hooks/useBooks";
import { READING_THEMES, resolveFontFamily } from "../../utils/themes";

interface EpubReaderProps {
  book: BookItem;
  settings: ReaderSettings;
  jumpTarget: { token: number; target: string | number } | null;
  onTocReady: (entries: TocEntry[]) => void;
  onProgressChange: (patch: { progress: number; lastLocation: string }) => void;
  onLocationInfoChange: (label: string, location: string) => void;
}

function flattenNav(items: NavItem[], level = 0, out: TocEntry[] = []): TocEntry[] {
  for (const item of items) {
    out.push({
      id: item.id || `epub-toc-${out.length}`,
      label: item.label.trim() || "未命名章节",
      level,
      target: item.href,
    });
    if (item.subitems && item.subitems.length > 0) {
      flattenNav(item.subitems, Math.min(level + 1, 2), out);
    }
  }
  return out;
}

export function EpubReader({
  book,
  settings,
  jumpTarget,
  onTocReady,
  onProgressChange,
  onLocationInfoChange,
}: EpubReaderProps) {
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const epubBookRef = useRef<EpubBook | null>(null);
  const renditionRef = useRef<Rendition | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chapterLabel, setChapterLabel] = useState("");
  const [percentage, setPercentage] = useState(book.progress ?? 0);

  const theme = READING_THEMES[settings.theme];

  const applyThemeToRendition = (rendition: Rendition, cur: ReaderSettings) => {
    const t = READING_THEMES[cur.theme];
    rendition.themes.default({
      body: {
        background: `${t.bg} !important`,
        color: `${t.text} !important`,
        "font-family": `${resolveFontFamily(cur.fontFamily)} !important`,
        "line-height": `${cur.lineHeight} !important`,
        padding: "16px 24px !important",
      },
      "p, div, span, li": {
        color: `${t.text} !important`,
        "line-height": `${cur.lineHeight} !important`,
      },
      "a, a:visited": {
        color: `${t.accent} !important`,
      },
      img: {
        "max-width": "100% !important",
        height: "auto !important",
      },
    });
    rendition.themes.fontSize(`${cur.fontSize}px`);
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function initEpub() {
      try {
        let buffer: ArrayBuffer;
        if (isTauriRuntime()) {
          buffer = await readBookBytes(book.path);
        } else {
          const cached = getBrowserCachedFile(book.path);
          if (!cached) throw new Error("未找到本地 EPUB 缓存，请重新导入");
          buffer = await cached.arrayBuffer();
        }
        if (cancelled || !viewerRef.current) return;

        viewerRef.current.innerHTML = "";
        const epubBook = ePub(buffer);
        epubBookRef.current = epubBook;

        const rendition = epubBook.renderTo(viewerRef.current, {
          width: "100%",
          height: "100%",
          spread: "none",
          flow: "paginated",
        });
        renditionRef.current = rendition;

        applyThemeToRendition(rendition, settings);

        const nav = await epubBook.loaded.navigation;
        if (!cancelled) {
          onTocReady(flattenNav(nav?.toc ?? []));
        }

        rendition.on("relocated", (location: { start?: { cfi?: string; href?: string; percentage?: number } }) => {
          const cfi = location?.start?.cfi ?? "";
          const href = location?.start?.href ?? "";
          const pct =
            typeof location?.start?.percentage === "number"
              ? Math.round(location.start.percentage * 100)
              : percentage;

          const matchedNav = nav?.toc?.find(
            (n) => href && n.href.split("#")[0] === href.split("#")[0],
          );
          const label = matchedNav?.label?.trim() || `${book.title} (${pct}%)`;
          setChapterLabel(label);
          setPercentage(pct);

          if (cfi) {
            onProgressChange({ progress: pct, lastLocation: cfi });
            onLocationInfoChange(label, cfi);
          }
        });

        rendition.on("keyup", (e: KeyboardEvent) => {
          if (e.key === "ArrowRight") void rendition.next();
          if (e.key === "ArrowLeft") void rendition.prev();
        });

        await rendition.display(book.lastLocation || undefined);

        // Generate locations asynchronously for smooth percentage reporting
        void epubBook.ready.then(() => {
          if (!cancelled) {
            void epubBook.locations.generate(1600).catch(() => {});
          }
        });

        if (!cancelled) setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setError(String(err));
          setLoading(false);
        }
      }
    }

    void initEpub();

    return () => {
      cancelled = true;
      try {
        renditionRef.current?.destroy();
        epubBookRef.current?.destroy();
      } catch {
        // ignore
      }
      renditionRef.current = null;
      epubBookRef.current = null;
    };
  }, [book.id, book.path]);

  // Live sync reading theme & font settings into EPUB iframe
  useEffect(() => {
    if (renditionRef.current) {
      applyThemeToRendition(renditionRef.current, settings);
    }
  }, [settings]);

  // TOC or Bookmark jump
  useEffect(() => {
    if (!jumpTarget || !renditionRef.current) return;
    void renditionRef.current.display(String(jumpTarget.target));
  }, [jumpTarget]);

  // Host keyboard arrows
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === "ArrowRight") void renditionRef.current?.next();
      if (e.key === "ArrowLeft") void renditionRef.current?.prev();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm">
          <p className="font-semibold">无法打开 EPUB 电子书</p>
          <p className="mt-2 opacity-80">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative flex h-full flex-col overflow-hidden"
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      {loading && (
        <div className="absolute inset-0 z-20 flex items-center justify-center gap-2 bg-inherit text-sm opacity-80">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>正在加载 EPUB 排版引擎…</span>
        </div>
      )}

      {/* Main paginated EPUB stage */}
      <div className="relative flex flex-1 items-stretch overflow-hidden pb-14">
        <button
          type="button"
          onClick={() => void renditionRef.current?.prev()}
          className="group z-10 hidden w-12 shrink-0 items-center justify-center transition hover:bg-black/5 sm:flex"
          title="上一页 (←)"
        >
          <ChevronLeft className="h-6 w-6 opacity-35 transition group-hover:opacity-90" />
        </button>

        <div className="relative mx-auto h-full w-full max-w-4xl flex-1 px-2 py-3 sm:px-4">
          <div ref={viewerRef} className="h-full w-full" />
        </div>

        <button
          type="button"
          onClick={() => void renditionRef.current?.next()}
          className="group z-10 hidden w-12 shrink-0 items-center justify-center transition hover:bg-black/5 sm:flex"
          title="下一页 (→)"
        >
          <ChevronRight className="h-6 w-6 opacity-35 transition group-hover:opacity-90" />
        </button>
      </div>

      {/* Bottom mobile-friendly page turn bar (sits cleanly above MusicBar) */}
      <div
        className="flex items-center justify-between border-t px-4 py-2 text-xs"
        style={{ borderColor: theme.border, backgroundColor: theme.surface }}
      >
        <button
          type="button"
          onClick={() => void renditionRef.current?.prev()}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 hover:bg-black/5"
        >
          <ChevronLeft className="h-4 w-4" />
          上一页
        </button>
        <span className="truncate px-3" style={{ color: theme.muted }}>
          {chapterLabel || book.title} · {percentage}%
        </span>
        <button
          type="button"
          onClick={() => void renditionRef.current?.next()}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 hover:bg-black/5"
        >
          下一页
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
