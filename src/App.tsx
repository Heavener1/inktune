import { useEffect, useMemo, useRef, useState } from "react";
import { UploadCloud } from "lucide-react";
import type { BookItem } from "./types/book";
import { useBooks } from "./hooks/useBooks";
import { useMusic } from "./hooks/useMusic";
import { Sidebar } from "./components/layout/Sidebar";
import {
  BookshelfView,
  type LibraryFilter,
} from "./components/library/BookshelfView";
import { ReaderWorkspace } from "./components/reader/ReaderWorkspace";
import { MusicBar } from "./components/music/MusicBar";
import { MusicDrawer } from "./components/music/MusicDrawer";
import { isTauriRuntime } from "./services/tauri";
import { syncAndroidSystemBars } from "./services/android";
import { READING_THEMES } from "./utils/themes";

const BOOK_EXTS = new Set(["epub", "pdf", "md", "markdown", "txt"]);
const AUDIO_EXTS = new Set(["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus", "webm"]);

export function App() {
  const {
    books,
    bookmarks,
    settings,
    importing,
    notice: bookNotice,
    importFromDialog,
    importPaths,
    importFromFileList,
    removeBook,
    toggleFavorite,
    updateProgress,
    addBookmark,
    removeBookmark,
    updateSettings,
  } = useBooks();

  const music = useMusic();

  const [activeFilter, setActiveFilter] = useState<LibraryFilter>("all");
  const [activeBookId, setActiveBookId] = useState<string | null>(null);
  const [musicDrawerOpen, setMusicDrawerOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [exitToast, setExitToast] = useState<string | null>(null);

  const readerBackHandlerRef = useRef<(() => boolean) | null>(null);
  const lastBackPressRef = useRef<number>(0);

  const activeBook = useMemo(
    () => books.find((b) => b.id === activeBookId) ?? null,
    [books, activeBookId],
  );

  const bookCounts = useMemo(
    () => ({
      all: books.length,
      recent: books.filter((b) => !!b.lastOpenedAt).length,
      favorites: books.filter((b) => !!b.favorite).length,
      epub: books.filter((b) => b.format === "epub").length,
      pdf: books.filter((b) => b.format === "pdf").length,
      md: books.filter((b) => b.format === "md").length,
      txt: books.filter((b) => b.format === "txt").length,
    }),
    [books],
  );

  // Native Tauri file drag-and-drop (handles both eBooks and local music files!)
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;

    void import("@tauri-apps/api/webview").then(async ({ getCurrentWebview }) => {
      try {
        unlisten = await getCurrentWebview().onDragDropEvent((event) => {
          if (event.payload.type === "over" || event.payload.type === "enter") {
            setIsDragging(true);
          } else if (event.payload.type === "leave") {
            setIsDragging(false);
          } else if (event.payload.type === "drop") {
            setIsDragging(false);
            const droppedPaths = event.payload.paths ?? [];
            const bookPaths = droppedPaths.filter((p) =>
              BOOK_EXTS.has(p.split(".").pop()?.toLowerCase() ?? ""),
            );
            const audioPaths = droppedPaths.filter((p) =>
              AUDIO_EXTS.has(p.split(".").pop()?.toLowerCase() ?? ""),
            );
            if (bookPaths.length > 0) {
              void importPaths(bookPaths);
            }
            if (audioPaths.length > 0) {
              void music.importAudioPaths(audioPaths);
            }
          }
        });
      } catch {
        // Ignore on platforms where drag-drop listener is unsupported
      }
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, [importPaths, music.importAudioPaths]);

  const handleOpenBook = (book: BookItem) => {
    updateProgress(book.id, { lastOpenedAt: Date.now() });
    setActiveBookId(book.id);
  };

  const handleHtmlDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (isTauriRuntime()) return; // handled by native webview drop event
    const files = Array.from(e.dataTransfer.files);
    const bookFiles = files.filter((f) =>
      BOOK_EXTS.has(f.name.split(".").pop()?.toLowerCase() ?? ""),
    );
    const audioFiles = files.filter((f) =>
      AUDIO_EXTS.has(f.name.split(".").pop()?.toLowerCase() ?? ""),
    );
    if (bookFiles.length > 0) {
      void importFromFileList(bookFiles);
    }
    if (audioFiles.length > 0) {
      void music.importBrowserAudioFiles(audioFiles);
    }
  };

  const readerIsDark = !!activeBook && READING_THEMES[settings.theme].isDark;
  const activeToast = exitToast || bookNotice || music.musicNotice;

  // Sync Android status bar & navigation bar colors with current Bookshelf / Reader theme
  useEffect(() => {
    if (activeBook) {
      const spec = READING_THEMES[settings.theme];
      syncAndroidSystemBars(spec.isDark, spec.surface);
    } else {
      syncAndroidSystemBars(false, "#F4EFE5");
    }
  }, [activeBook, settings.theme]);

  // Register unified Android hardware / gesture back button handler
  useEffect(() => {
    window.__inktuneHandleAndroidBack = () => {
      if (musicDrawerOpen) {
        setMusicDrawerOpen(false);
        return true;
      }
      if (activeBook) {
        if (readerBackHandlerRef.current) {
          return readerBackHandlerRef.current();
        }
        setActiveBookId(null);
        return true;
      }
      if (activeFilter !== "all") {
        setActiveFilter("all");
        return true;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        return false; // Second press within 2s -> allow Android to exit app cleanly
      }
      lastBackPressRef.current = now;
      setExitToast("再按一次返回键退出 InkTune");
      window.setTimeout(() => {
        setExitToast((prev) => (prev === "再按一次返回键退出 InkTune" ? null : prev));
      }, 2000);
      return true;
    };
    return () => {
      delete window.__inktuneHandleAndroidBack;
    };
  }, [musicDrawerOpen, activeBook, activeFilter]);

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isTauriRuntime()) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={handleHtmlDrop}
    >
      {/* Main Content Area: Bookshelf OR Reader */}
      {activeBook ? (
        <div className="h-full w-full pb-16">
          <ReaderWorkspace
            book={activeBook}
            bookmarks={bookmarks}
            settings={settings}
            onClose={() => setActiveBookId(null)}
            onUpdateSettings={updateSettings}
            onUpdateProgress={updateProgress}
            onAddBookmark={addBookmark}
            onRemoveBookmark={removeBookmark}
            backHandlerRef={readerBackHandlerRef}
          />
        </div>
      ) : (
        <div className="flex h-full w-full flex-col overflow-hidden md:flex-row">
          <Sidebar
            activeFilter={activeFilter}
            bookCounts={bookCounts}
            onSelectFilter={setActiveFilter}
            onOpenMusicDrawer={() => setMusicDrawerOpen(true)}
          />
          <main className="min-w-0 flex-1 overflow-hidden">
            <BookshelfView
              books={books}
              activeFilter={activeFilter}
              importing={importing}
              onChangeFilter={setActiveFilter}
              onOpenBook={handleOpenBook}
              onImportDialog={importFromDialog}
              onImportFiles={importFromFileList}
              onToggleFavorite={toggleFavorite}
              onRemoveBook={(id) => {
                removeBook(id);
                if (activeBookId === id) setActiveBookId(null);
              }}
            />
          </main>
        </div>
      )}

      {/* Expandable Dual-Mode Music Drawer */}
      <MusicDrawer
        open={musicDrawerOpen}
        onClose={() => setMusicDrawerOpen(false)}
        mode={music.mode}
        onChangeMode={music.setMode}
        systemState={music.systemState}
        activeSystemSession={music.activeSystemSession}
        systemRefreshing={music.systemRefreshing}
        onRefreshSystem={music.refreshSystemMedia}
        onOpenSystemMediaPermission={music.openSystemMediaPermission}
        onSelectSystemSession={music.selectSystemSession}
        onSystemAction={music.sendSystemAction}
        tracks={music.tracks}
        currentTrack={music.currentTrack}
        localPlaying={music.localPlaying}
        localCurrentTime={music.localCurrentTime}
        localDuration={music.localDuration}
        volume={music.volume}
        repeatMode={music.repeatMode}
        onChangeVolume={music.setVolume}
        onCycleRepeatMode={music.cycleRepeatMode}
        onToggleLocalPlay={music.toggleLocalPlay}
        onPrevLocal={music.playPrevLocal}
        onNextLocal={music.playNextLocal}
        onSeekLocal={music.seekLocal}
        onSelectTrack={music.selectLocalTrack}
        onRemoveTrack={music.removeLocalTrack}
        onImportAudioFiles={music.importLocalAudioFiles}
        onImportAudioFolder={music.importLocalAudioFolder}
        onImportBrowserAudio={music.importBrowserAudioFiles}
        ambientPreset={music.ambientPreset}
        ambientVolume={music.ambientVolume}
        onSelectAmbient={music.selectAmbientPreset}
        onChangeAmbientVolume={music.updateAmbientVolume}
        darkSurface={readerIsDark}
      />

      {/* Persistent Sleek Dual-Mode Bottom Music Bar */}
      <MusicBar
        mode={music.mode}
        onChangeMode={music.setMode}
        drawerOpen={musicDrawerOpen}
        onToggleDrawer={() => setMusicDrawerOpen((v) => !v)}
        systemState={music.systemState}
        activeSystemSession={music.activeSystemSession}
        onSystemAction={music.sendSystemAction}
        currentTrack={music.currentTrack}
        localPlaying={music.localPlaying}
        localCurrentTime={music.localCurrentTime}
        localDuration={music.localDuration}
        onToggleLocalPlay={music.toggleLocalPlay}
        onPrevLocal={music.playPrevLocal}
        onNextLocal={music.playNextLocal}
        ambientPreset={music.ambientPreset}
        darkSurface={readerIsDark}
      />

      {/* Drag & Drop Visual Overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#231D17]/55 backdrop-blur-sm">
          <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-amber-300 bg-[#FFFDF8] px-10 py-8 text-center text-[#231D17] shadow-2xl">
            <UploadCloud className="h-10 w-10 text-[#C26D3A]" />
            <p className="mt-3 font-serif text-lg font-bold">
              松开即可导入到 InkTune 墨韵
            </p>
            <p className="mt-1 text-xs text-[#7A7065]">
              支持 EPUB · PDF · Markdown · TXT 电子书与本地音频文件
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {activeToast && (
        <div className="pointer-events-none fixed left-1/2 top-5 z-50 -translate-x-1/2 rounded-full bg-[#241E18]/92 px-4 py-2 text-xs font-medium text-[#FAF7F2] shadow-lg backdrop-blur">
          {activeToast}
        </div>
      )}
    </div>
  );
}

export default App;
