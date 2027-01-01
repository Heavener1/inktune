import { useMemo, useRef, useState } from "react";
import {
  BookOpen,
  FilePlus2,
  Grid2x2,
  List as ListIcon,
  Search,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import type { BookFormat, BookItem } from "../../types/book";
import { isTauriRuntime } from "../../services/tauri";
import { BookCard } from "./BookCard";

export type LibraryFilter = "all" | "recent" | "favorites" | BookFormat;

interface BookshelfViewProps {
  books: BookItem[];
  activeFilter: LibraryFilter;
  importing: boolean;
  onChangeFilter: (f: LibraryFilter) => void;
  onOpenBook: (book: BookItem) => void;
  onImportDialog: () => void;
  onImportFiles: (files: FileList | File[]) => void;
  onToggleFavorite: (bookId: string) => void;
  onRemoveBook: (bookId: string) => void;
}

const FORMAT_CHIPS: { id: LibraryFilter; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "epub", label: "EPUB" },
  { id: "pdf", label: "PDF" },
  { id: "md", label: "Markdown" },
  { id: "txt", label: "TXT" },
];

export function BookshelfView({
  books,
  activeFilter,
  importing,
  onChangeFilter,
  onOpenBook,
  onImportDialog,
  onImportFiles,
  onToggleFavorite,
  onRemoveBook,
}: BookshelfViewProps) {
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const recentBook = useMemo(() => {
    const opened = books
      .filter((b) => (b.lastOpenedAt ?? 0) > 0)
      .sort((a, b) => (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0));
    return opened[0] ?? books[0] ?? null;
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books
      .filter((b) => {
        if (activeFilter === "favorites" && !b.favorite) return false;
        if (activeFilter === "recent" && !b.lastOpenedAt) return false;
        if (
          activeFilter !== "all" &&
          activeFilter !== "recent" &&
          activeFilter !== "favorites" &&
          b.format !== activeFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.fileName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (activeFilter === "recent") {
          return (b.lastOpenedAt ?? 0) - (a.lastOpenedAt ?? 0);
        }
        return b.addedAt - a.addedAt;
      });
  }, [books, activeFilter, search]);

  const handleImportClick = () => {
    if (isTauriRuntime()) {
      onImportDialog();
    } else {
      fileInputRef.current?.click();
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#FAF7F2]">
      {/* Hidden browser file fallback */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".epub,.pdf,.md,.markdown,.txt"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {/* Top Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE2D3] bg-[#FAF7F2]/90 px-5 py-4 backdrop-blur-md sm:px-8">
        <div>
          <h1 className="font-serif text-xl font-bold tracking-tight text-[#231D17] sm:text-2xl">
            {activeFilter === "favorites"
              ? "我的收藏"
              : activeFilter === "recent"
                ? "最近阅读"
                : "我的书架"}
          </h1>
          <p className="mt-0.5 text-xs text-[#7D7368]">
            支持 EPUB · PDF · Markdown · TXT，支持直接拖入窗口导入
          </p>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2 sm:flex-initial">
          <div className="relative w-full max-w-56 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C8175]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索书名、作者…"
              className="w-full rounded-xl border border-[#E4DAC7] bg-[#FFFDF9] py-2 pl-9 pr-3 text-xs text-[#241E18] outline-none transition focus:border-[#C26D3A]"
            />
          </div>

          <button
            type="button"
            onClick={handleImportClick}
            disabled={importing}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#241E18] px-3.5 py-2 text-xs font-semibold text-[#FAF7F2] shadow-sm transition hover:bg-[#3A3027] disabled:opacity-60"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>{importing ? "导入中…" : "导入书籍"}</span>
          </button>
        </div>
      </header>

      {/* Scrollable Library Content */}
      <div className="flex-1 overflow-y-auto px-5 pb-32 pt-5 sm:px-8">
        {/* Continue Reading Spotlight */}
        {recentBook && activeFilter === "all" && !search && (
          <section className="mb-7 overflow-hidden rounded-2xl border border-[#E6DEC9] bg-gradient-to-r from-[#F4ECE0] via-[#F9F4EB] to-[#F3E9D8] p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#C26D3A]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#A45225]">
                  <Sparkles className="h-3 w-3" />
                  <span>{recentBook.lastOpenedAt ? "继续阅读" : "推荐开读"}</span>
                </div>
                <h2 className="mt-2 truncate font-serif text-lg font-bold text-[#231D17] sm:text-xl">
                  {recentBook.title}
                </h2>
                <p className="mt-1 text-xs text-[#756A5F]">
                  {recentBook.author || recentBook.fileName} · 当前进度{" "}
                  <strong className="text-[#A45225]">{recentBook.progress}%</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenBook(recentBook)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#C26D3A] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#A8592B]"
              >
                <BookOpen className="h-4 w-4" />
                <span>{recentBook.progress > 0 ? "回到上次位置" : "立即开始阅读"}</span>
              </button>
            </div>
          </section>
        )}

        {/* Filter & View Mode Strip */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FORMAT_CHIPS.map((chip) => {
              const active = activeFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onChangeFilter(chip.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-[#241E18] text-[#FAF7F2]"
                      : "border border-[#E6DEC9] bg-[#FFFDF9] text-[#5C5349] hover:border-[#C26D3A]/50"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[#E6DEC9] bg-[#FFFDF9] p-1">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded-lg p-1.5 transition ${
                viewMode === "grid"
                  ? "bg-[#EFE7D8] text-[#241E18]"
                  : "text-[#8A7F73] hover:text-[#241E18]"
              }`}
              title="封面网格视图"
            >
              <Grid2x2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`rounded-lg p-1.5 transition ${
                viewMode === "list"
                  ? "bg-[#EFE7D8] text-[#241E18]"
                  : "text-[#8A7F73] hover:text-[#241E18]"
              }`}
              title="详细列表视图"
            >
              <ListIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Empty State or Books Grid/List */}
        {filteredBooks.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#D8CCB7] bg-[#FFFDF9]/70 px-6 py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F2E9DB] text-[#A45225]">
              <UploadCloud className="h-7 w-7" />
            </div>
            <h3 className="mt-4 font-serif text-base font-bold text-[#241E18]">
              这里还没有符合条件的书籍
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#7A7065]">
              你可以点击右上角「导入书籍」，或直接把本地的 EPUB、PDF、Markdown、TXT 文件拖拽到窗口内。
            </p>
            <button
              type="button"
              onClick={handleImportClick}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#C26D3A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#A8592B]"
            >
              <FilePlus2 className="h-4 w-4" />
              立即导入本地电子书
            </button>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {filteredBooks.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                viewMode="grid"
                onOpen={onOpenBook}
                onToggleFavorite={onToggleFavorite}
                onRemove={onRemoveBook}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredBooks.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                viewMode="list"
                onOpen={onOpenBook}
                onToggleFavorite={onToggleFavorite}
                onRemove={onRemoveBook}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
