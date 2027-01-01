import { useCallback, useEffect, useState } from "react";
import type { BookBookmark, BookFormat, BookItem, ReaderSettings } from "../types/book";
import {
  loadBookmarks,
  loadBooks,
  loadReaderSettings,
  saveBookmarks,
  saveBooks,
  saveReaderSettings,
} from "../services/storage";
import {
  inspectBook,
  isTauriRuntime,
  pickBookFiles,
  saveUploadedBytes,
} from "../services/tauri";

const browserFileCache = new Map<string, File>();

export function getBrowserCachedFile(path: string): File | undefined {
  return browserFileCache.get(path);
}

function makeBookId(path: string): string {
  return `book_${btoa(unescape(encodeURIComponent(path))).replace(/[^a-zA-Z0-9]/g, "").slice(0, 28)}_${path.length}`;
}

export function useBooks() {
  const [books, setBooks] = useState<BookItem[]>(() => loadBooks());
  const [bookmarks, setBookmarks] = useState<BookBookmark[]>(() => loadBookmarks());
  const [settings, setSettings] = useState<ReaderSettings>(() => loadReaderSettings());
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    saveBooks(books);
  }, [books]);

  useEffect(() => {
    saveBookmarks(bookmarks);
  }, [bookmarks]);

  useEffect(() => {
    saveReaderSettings(settings);
  }, [settings]);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const importPaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0) return;
      setImporting(true);
      let addedCount = 0;
      const errors: string[] = [];

      for (const path of paths) {
        try {
          const info = await inspectBook(path);
          const id = makeBookId(info.path);
          const item: BookItem = {
            id,
            path: info.path,
            fileName: info.fileName,
            title: info.title,
            author: info.author,
            format: info.format,
            fileSize: info.fileSize,
            coverDataUrl: info.coverDataUrl ?? null,
            wordCountEstimate: info.wordCountEstimate ?? null,
            addedAt: Date.now(),
            progress: 0,
          };
          setBooks((prev) => {
            const exists = prev.find((b) => b.path === item.path);
            if (exists) {
              return prev.map((b) => (b.path === item.path ? { ...b, ...item, progress: b.progress, lastLocation: b.lastLocation, lastChapterIndex: b.lastChapterIndex, lastScrollRatio: b.lastScrollRatio } : b));
            }
            addedCount += 1;
            return [item, ...prev];
          });
        } catch (err) {
          errors.push(String(err));
        }
      }

      setImporting(false);
      if (addedCount > 0) {
        showNotice(`已导入 ${addedCount} 本电子书到书架`);
      } else if (errors.length > 0) {
        showNotice(`部分文件未能导入：${errors[0]}`);
      } else {
        showNotice("选中的书籍已在书架中，已更新元数据");
      }
    },
    [showNotice],
  );

  const importFromDialog = useCallback(async () => {
    if (!isTauriRuntime()) {
      showNotice("浏览器预览模式请使用拖拽文件或点击下方文件选择框导入");
      return;
    }
    const paths = await pickBookFiles();
    await importPaths(paths);
  }, [importPaths, showNotice]);

  const importFromFileList = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (list.length === 0) return;
      setImporting(true);
      let added = 0;

      for (const file of list) {
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        const format: BookFormat | null =
          ext === "epub"
            ? "epub"
            : ext === "pdf"
              ? "pdf"
              : ext === "md" || ext === "markdown"
                ? "md"
                : ext === "txt"
                  ? "txt"
                  : null;
        if (!format) continue;

        if (isTauriRuntime()) {
          try {
            const buf = new Uint8Array(await file.arrayBuffer());
            const savedPath = await saveUploadedBytes(file.name, "books", buf);
            const info = await inspectBook(savedPath);
            const id = makeBookId(info.path);
            const item: BookItem = {
              id,
              path: info.path,
              fileName: info.fileName,
              title: info.title,
              author: info.author,
              format: info.format,
              fileSize: info.fileSize,
              coverDataUrl: info.coverDataUrl ?? null,
              wordCountEstimate: info.wordCountEstimate ?? null,
              addedAt: Date.now(),
              progress: 0,
            };
            setBooks((prev) => [item, ...prev.filter((b) => b.path !== item.path)]);
            added += 1;
          } catch (err) {
            showNotice(`导入失败：${String(err)}`);
          }
        } else {
          const virtualPath = `__browser__/${Date.now()}_${file.name}`;
          browserFileCache.set(virtualPath, file);
          const stem = file.name.replace(/\.[^.]+$/, "");
          const item: BookItem = {
            id: makeBookId(virtualPath),
            path: virtualPath,
            fileName: file.name,
            title: stem,
            author: "",
            format,
            fileSize: file.size,
            addedAt: Date.now(),
            progress: 0,
          };
          setBooks((prev) => [item, ...prev]);
          added += 1;
        }
      }

      setImporting(false);
      if (added > 0) {
        showNotice(`已导入 ${added} 本电子书`);
      }
    },
    [showNotice],
  );

  const removeBook = useCallback((bookId: string) => {
    setBooks((prev) => prev.filter((b) => b.id !== bookId));
    setBookmarks((prev) => prev.filter((bm) => bm.bookId !== bookId));
  }, []);

  const toggleFavorite = useCallback((bookId: string) => {
    setBooks((prev) =>
      prev.map((b) => (b.id === bookId ? { ...b, favorite: !b.favorite } : b)),
    );
  }, []);

  const updateProgress = useCallback(
    (
      bookId: string,
      patch: Partial<
        Pick<
          BookItem,
          "progress" | "lastLocation" | "lastChapterIndex" | "lastScrollRatio" | "lastOpenedAt"
        >
      >,
    ) => {
      setBooks((prev) =>
        prev.map((b) =>
          b.id === bookId
            ? {
                ...b,
                ...patch,
                progress:
                  patch.progress !== undefined
                    ? Math.max(0, Math.min(100, Math.round(patch.progress)))
                    : b.progress,
              }
            : b,
        ),
      );
    },
    [],
  );

  const addBookmark = useCallback(
    (bookId: string, label: string, location: string, chapterIndex?: number) => {
      const bm: BookBookmark = {
        id: `bm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        bookId,
        label,
        location,
        chapterIndex,
        createdAt: Date.now(),
      };
      setBookmarks((prev) => [bm, ...prev]);
      showNotice(`已添加书签：${label}`);
    },
    [showNotice],
  );

  const removeBookmark = useCallback((bookmarkId: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== bookmarkId));
  }, []);

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  return {
    books,
    bookmarks,
    settings,
    importing,
    notice,
    importFromDialog,
    importPaths,
    importFromFileList,
    removeBook,
    toggleFavorite,
    updateProgress,
    addBookmark,
    removeBookmark,
    updateSettings,
  };
}
