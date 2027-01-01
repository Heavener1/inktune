import { useCallback, useEffect, useMemo, useState, type MutableRefObject } from "react";
import {
  ArrowLeft,
  Bookmark,
  BookmarkPlus,
  List,
  Minus,
  Plus,
  Search,
  Trash2,
  Type,
  X,
} from "lucide-react";
import type {
  BookBookmark,
  BookItem,
  ReaderSettings,
  ReadingThemeId,
  TocEntry,
} from "../../types/book";
import { formatBadgeStyle, READING_THEMES } from "../../utils/themes";
import { TxtReader } from "./TxtReader";
import { MarkdownReader } from "./MarkdownReader";
import { PdfReader } from "./PdfReader";
import { EpubReader } from "./EpubReader";

interface ReaderWorkspaceProps {
  book: BookItem;
  bookmarks: BookBookmark[];
  settings: ReaderSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onUpdateProgress: (
    bookId: string,
    patch: Partial<
      Pick<
        BookItem,
        "progress" | "lastLocation" | "lastChapterIndex" | "lastScrollRatio" | "lastOpenedAt"
      >
    >,
  ) => void;
  onAddBookmark: (
    bookId: string,
    label: string,
    location: string,
    chapterIndex?: number,
  ) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
  backHandlerRef?: MutableRefObject<(() => boolean) | null>;
}

export function ReaderWorkspace({
  book,
  bookmarks,
  settings,
  onClose,
  onUpdateSettings,
  onUpdateProgress,
  onAddBookmark,
  onRemoveBookmark,
  backHandlerRef,
}: ReaderWorkspaceProps) {
  const [toc, setToc] = useState<TocEntry[]>([]);
  const [tocOpen, setTocOpen] = useState(false);
  const [tocQuery, setTocQuery] = useState("");
  const [tocTab, setTocTab] = useState<"toc" | "bookmarks">("toc");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [jumpTarget, setJumpTarget] = useState<{
    token: number;
    target: string | number;
  } | null>(null);
  const [currentLoc, setCurrentLoc] = useState<{
    label: string;
    location: string;
    chapterIndex?: number;
  }>({ label: book.title, location: book.lastLocation ?? "" });

  const theme = READING_THEMES[settings.theme];
  const badge = formatBadgeStyle(book.format);

  const bookBookmarks = useMemo(
    () => bookmarks.filter((b) => b.bookId === book.id),
    [bookmarks, book.id],
  );

  const filteredToc = useMemo(() => {
    const q = tocQuery.trim().toLowerCase();
    if (!q) return toc;
    return toc.filter((t) => t.label.toLowerCase().includes(q));
  }, [toc, tocQuery]);

  const handleTocReady = useCallback((entries: TocEntry[]) => {
    setToc(entries);
  }, []);

  const handleProgress = useCallback(
    (patch: {
      progress: number;
      lastLocation?: string;
      lastChapterIndex?: number;
      lastScrollRatio?: number;
    }) => {
      onUpdateProgress(book.id, { ...patch, lastOpenedAt: Date.now() });
    },
    [book.id, onUpdateProgress],
  );

  const handleLocationInfo = useCallback(
    (label: string, location: string, chapterIndex?: number) => {
      setCurrentLoc({ label, location, chapterIndex });
    },
    [],
  );

  const triggerJump = (target: string | number) => {
    setJumpTarget({ token: Date.now() + Math.random(), target });
    setTocOpen(false);
  };

  // Register Android / hardware back handler for ReaderWorkspace
  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (tocOpen) {
        setTocOpen(false);
        return true;
      }
      onClose();
      return true;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, settingsOpen, tocOpen, onClose]);

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden transition-colors duration-200"
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      {/* Top Reader Bar */}
      <header
        className="z-30 flex min-h-13 shrink-0 items-center justify-between gap-2 border-b px-2.5 py-1.5 sm:gap-3 sm:px-5"
        style={{ borderColor: theme.border, backgroundColor: theme.surface }}
      >
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium transition hover:bg-black/8 active:bg-black/12"
            title="返回书架"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>书架</span>
          </button>

          <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${badge.cls}`}>
            {badge.label}
          </span>

          <h2 className="truncate text-sm font-semibold sm:text-base">
            {book.title}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className="mr-2 hidden text-xs md:inline"
            style={{ color: theme.muted }}
          >
            进度 {book.progress}%
          </span>

          <button
            type="button"
            onClick={() => {
              setTocTab("toc");
              setTocOpen((v) => !v);
              setSettingsOpen(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition hover:bg-black/8"
            title="目录与书签"
          >
            <List className="h-4 w-4" />
            <span className="hidden sm:inline">目录</span>
            {toc.length > 0 && (
              <span className="opacity-60">({toc.length})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              onAddBookmark(
                book.id,
                currentLoc.label || `${book.title} ${book.progress}%`,
                currentLoc.location || String(book.progress),
                currentLoc.chapterIndex,
              )
            }
            className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium transition hover:bg-black/8"
            title="添加当前书签"
          >
            <BookmarkPlus className="h-4 w-4" />
            <span className="hidden sm:inline">书签</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen((v) => !v);
              setTocOpen(false);
            }}
            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition hover:opacity-80"
            style={{ borderColor: theme.border }}
            title="阅读外观与排版设置"
          >
            <Type className="h-4 w-4" />
            <span>Aa</span>
          </button>
        </div>
      </header>

      {/* Main Reader Stage */}
      <div className="relative flex-1 overflow-hidden">
        {book.format === "txt" && (
          <TxtReader
            book={book}
            settings={settings}
            jumpTarget={jumpTarget}
            onTocReady={handleTocReady}
            onProgressChange={handleProgress}
            onLocationInfoChange={handleLocationInfo}
          />
        )}
        {book.format === "md" && (
          <MarkdownReader
            book={book}
            settings={settings}
            jumpTarget={jumpTarget}
            onTocReady={handleTocReady}
            onProgressChange={handleProgress}
            onLocationInfoChange={handleLocationInfo}
          />
        )}
        {book.format === "pdf" && (
          <PdfReader
            book={book}
            settings={settings}
            jumpTarget={jumpTarget}
            onTocReady={handleTocReady}
            onProgressChange={handleProgress}
            onLocationInfoChange={handleLocationInfo}
          />
        )}
        {book.format === "epub" && (
          <EpubReader
            book={book}
            settings={settings}
            jumpTarget={jumpTarget}
            onTocReady={handleTocReady}
            onProgressChange={handleProgress}
            onLocationInfoChange={handleLocationInfo}
          />
        )}

        {/* TOC & Bookmarks Slide-Over Drawer */}
        {tocOpen && (
          <>
            <div
              className="fixed inset-0 z-30 bg-black/30 backdrop-blur-[1px]"
              onClick={() => setTocOpen(false)}
            />
            <aside
              className="absolute bottom-0 left-0 top-0 z-40 flex w-80 max-w-[85vw] flex-col border-r shadow-2xl"
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              <div
                className="flex items-center justify-between border-b px-4 py-3"
                style={{ borderColor: theme.border }}
              >
                <div className="flex gap-1 rounded-lg bg-black/5 p-0.5 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setTocTab("toc")}
                    className={`rounded-md px-3 py-1 transition ${
                      tocTab === "toc" ? "bg-amber-700 text-white shadow-sm" : "opacity-75"
                    }`}
                  >
                    目录 ({toc.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTocTab("bookmarks")}
                    className={`rounded-md px-3 py-1 transition ${
                      tocTab === "bookmarks"
                        ? "bg-amber-700 text-white shadow-sm"
                        : "opacity-75"
                    }`}
                  >
                    书签 ({bookBookmarks.length})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setTocOpen(false)}
                  className="rounded-lg p-1 hover:bg-black/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {tocTab === "toc" ? (
                <>
                  {toc.length > 10 && (
                    <div
                      className="border-b p-2.5"
                      style={{ borderColor: theme.border }}
                    >
                      <div
                        className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                        style={{ borderColor: theme.border }}
                      >
                        <Search className="h-3.5 w-3.5 opacity-60" />
                        <input
                          value={tocQuery}
                          onChange={(e) => setTocQuery(e.target.value)}
                          placeholder="搜索章节名称…"
                          className="w-full bg-transparent outline-none"
                        />
                      </div>
                    </div>
                  )}
                  <div className="flex-1 overflow-y-auto p-2 pb-24">
                    {filteredToc.length === 0 ? (
                      <p
                        className="px-4 py-10 text-center text-xs"
                        style={{ color: theme.muted }}
                      >
                        {toc.length === 0
                          ? "当前文档未检测到目录大纲"
                          : "没有匹配的章节"}
                      </p>
                    ) : (
                      <ul className="space-y-0.5">
                        {filteredToc.map((entry) => (
                          <li key={entry.id}>
                            <button
                              type="button"
                              onClick={() => triggerJump(entry.target)}
                              className="w-full truncate rounded-lg px-3 py-2 text-left text-xs transition hover:bg-black/8"
                              style={{ paddingLeft: `${12 + entry.level * 14}px` }}
                            >
                              {entry.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex-1 overflow-y-auto p-2 pb-24">
                  {bookBookmarks.length === 0 ? (
                    <p
                      className="px-4 py-10 text-center text-xs"
                      style={{ color: theme.muted }}
                    >
                      还没有书签，点击顶部「书签」按钮即可收藏当前位置。
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {bookBookmarks.map((bm) => (
                        <li
                          key={bm.id}
                          className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                          style={{ borderColor: theme.border }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              triggerJump(
                                bm.chapterIndex !== undefined
                                  ? bm.chapterIndex
                                  : bm.location,
                              )
                            }
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <Bookmark className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <span className="truncate font-medium">{bm.label}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveBookmark(bm.id)}
                            className="rounded-md p-1 opacity-55 hover:bg-rose-500/15 hover:text-rose-500 hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </aside>
          </>
        )}

        {/* Typography & Theme Settings Popover */}
        {settingsOpen && (
          <div
            className="absolute right-3 top-3 z-40 w-80 max-w-[92vw] rounded-2xl border p-4 shadow-2xl"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              color: theme.text,
            }}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">阅读排版与护眼主题</span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="rounded-lg p-1 hover:bg-black/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 4 Theme Swatches */}
            <div className="mb-4">
              <p className="mb-2 text-xs" style={{ color: theme.muted }}>
                纸张主题
              </p>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(READING_THEMES) as ReadingThemeId[]).map((tid) => {
                  const spec = READING_THEMES[tid];
                  const active = settings.theme === tid;
                  return (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => onUpdateSettings({ theme: tid })}
                      className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-xs font-medium transition ${
                        active ? "ring-2 ring-amber-600" : "opacity-85 hover:opacity-100"
                      }`}
                      style={{
                        backgroundColor: spec.bg,
                        color: spec.text,
                        borderColor: spec.border,
                      }}
                    >
                      <span>{spec.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font Size */}
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs" style={{ color: theme.muted }}>
                字号
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.max(13, settings.fontSize - 1) })
                  }
                  className="rounded-lg border p-1.5 hover:bg-black/5"
                  style={{ borderColor: theme.border }}
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center text-xs font-semibold">
                  {settings.fontSize}px
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ fontSize: Math.min(30, settings.fontSize + 1) })
                  }
                  className="rounded-lg border p-1.5 hover:bg-black/5"
                  style={{ borderColor: theme.border }}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Font Family */}
            <div className="mb-4">
              <p className="mb-2 text-xs" style={{ color: theme.muted }}>
                字体风格
              </p>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {(
                  [
                    { id: "serif", label: "宋体 / 衬线" },
                    { id: "sans", label: "黑体 / 无衬线" },
                    { id: "mono", label: "等宽代码" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateSettings({ fontFamily: item.id })}
                    className={`rounded-lg border py-1.5 transition ${
                      settings.fontFamily === item.id
                        ? "border-amber-600 bg-amber-600/15 font-semibold"
                        : ""
                    }`}
                    style={{
                      borderColor:
                        settings.fontFamily === item.id ? undefined : theme.border,
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Content Width */}
            <div className="mb-4">
              <p className="mb-2 text-xs" style={{ color: theme.muted }}>
                版心宽度
              </p>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {(
                  [
                    { id: "narrow", label: "紧凑" },
                    { id: "medium", label: "舒适" },
                    { id: "wide", label: "宽幅" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdateSettings({ contentWidth: item.id })}
                    className={`rounded-lg border py-1.5 transition ${
                      settings.contentWidth === item.id
                        ? "border-amber-600 bg-amber-600/15 font-semibold"
                        : ""
                    }`}
                    style={{
                      borderColor:
                        settings.contentWidth === item.id ? undefined : theme.border,
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Extra toggles */}
            <div
              className="space-y-2 border-t pt-3 text-xs"
              style={{ borderColor: theme.border }}
            >
              <label className="flex cursor-pointer items-center justify-between">
                <span>TXT 段落首行缩进</span>
                <input
                  type="checkbox"
                  checked={settings.paragraphIndent}
                  onChange={(e) =>
                    onUpdateSettings({ paragraphIndent: e.target.checked })
                  }
                  className="accent-amber-600"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>静夜模式自动柔光反色 PDF</span>
                <input
                  type="checkbox"
                  checked={settings.pdfInvertInDark}
                  onChange={(e) =>
                    onUpdateSettings({ pdfInvertInDark: e.target.checked })
                  }
                  className="accent-amber-600"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
