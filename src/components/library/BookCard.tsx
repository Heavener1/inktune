import { Heart, Trash2 } from "lucide-react";
import type { BookItem } from "../../types/book";
import {
  formatBadgeStyle,
  formatFileSize,
  getBookCoverPalette,
} from "../../utils/themes";

interface BookCardProps {
  book: BookItem;
  viewMode: "grid" | "list";
  onOpen: (book: BookItem) => void;
  onToggleFavorite: (bookId: string) => void;
  onRemove: (bookId: string) => void;
}

export function BookCard({
  book,
  viewMode,
  onOpen,
  onToggleFavorite,
  onRemove,
}: BookCardProps) {
  const palette = getBookCoverPalette(book.title + book.format);
  const badge = formatBadgeStyle(book.format);

  if (viewMode === "list") {
    return (
      <div
        onClick={() => onOpen(book)}
        className="group flex cursor-pointer items-center gap-4 rounded-2xl border border-[#E6DEC9] bg-[#FFFDF9] p-3 transition hover:border-[#C26D3A]/50 hover:shadow-sm"
      >
        <div
          className={`relative flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br shadow-sm ${palette.bg}`}
        >
          {book.coverDataUrl ? (
            <img
              src={book.coverDataUrl}
              alt={book.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <span
              className="px-1 text-center font-serif text-[10px] font-bold leading-tight"
              style={{ color: palette.accent }}
            >
              {book.title.slice(0, 6)}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${badge.cls}`}
            >
              {badge.label}
            </span>
            <h3 className="truncate text-sm font-semibold text-[#241E18]">
              {book.title}
            </h3>
          </div>
          <p className="mt-1 truncate text-xs text-[#7A7065]">
            {book.author || book.fileName} · {formatFileSize(book.fileSize)}
            {book.wordCountEstimate
              ? ` · 约 ${book.wordCountEstimate.toLocaleString()} 字`
              : ""}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EFE8DA]">
              <div
                className="h-full rounded-full bg-[#C26D3A] transition-all"
                style={{ width: `${Math.max(book.progress, 0)}%` }}
              />
            </div>
            <span className="text-[11px] font-medium text-[#7A7065]">
              {book.progress}%
            </span>
          </div>
        </div>

        <div
          className="flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onToggleFavorite(book.id)}
            className={`rounded-lg p-2 transition ${
              book.favorite
                ? "text-rose-600"
                : "text-[#8A7F73] opacity-0 hover:bg-black/5 group-hover:opacity-100"
            }`}
            title={book.favorite ? "取消收藏" : "收藏"}
          >
            <Heart
              className="h-4 w-4"
              fill={book.favorite ? "currentColor" : "none"}
            />
          </button>
          <button
            type="button"
            onClick={() => onRemove(book.id)}
            className="rounded-lg p-2 text-[#8A7F73] opacity-0 transition hover:bg-rose-500/10 hover:text-rose-600 group-hover:opacity-100"
            title="从书架移除"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => onOpen(book)}
      className="group flex cursor-pointer flex-col"
    >
      {/* Tactile Editorial Cover */}
      <div className="relative aspect-[3/4.1] w-full overflow-hidden rounded-xl shadow-[0_10px_24px_-12px_rgba(32,24,16,0.45)] ring-1 ring-black/10 transition duration-200 group-hover:-translate-y-1 group-hover:shadow-[0_16px_30px_-12px_rgba(32,24,16,0.55)]">
        {book.coverDataUrl ? (
          <img
            src={book.coverDataUrl}
            alt={book.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className={`relative flex h-full w-full flex-col justify-between bg-gradient-to-br p-4 ${palette.bg}`}
          >
            {/* Subtle book spine groove */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/25 via-white/10 to-transparent" />
            <div className="flex justify-end">
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wider"
                style={{
                  backgroundColor: "rgba(255,255,255,0.14)",
                  color: palette.accent,
                }}
              >
                {badge.label}
              </span>
            </div>
            <div className="pl-2">
              <h3
                className="line-clamp-3 font-serif text-base font-bold leading-snug tracking-wide"
                style={{ color: palette.accent }}
              >
                {book.title}
              </h3>
              {book.author && (
                <p
                  className="mt-2 truncate text-xs opacity-75"
                  style={{ color: palette.accent }}
                >
                  {book.author}
                </p>
              )}
            </div>
            <div className="pl-2">
              <div className="h-[1px] w-8 bg-white/30" />
            </div>
          </div>
        )}

        {/* Format badge for image covers */}
        {book.coverDataUrl && (
          <span
            className={`absolute left-2.5 top-2.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wider shadow ${badge.cls}`}
          >
            {badge.label}
          </span>
        )}

        {/* Hover Quick Actions */}
        <div
          className="absolute right-2 top-2 flex flex-col gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onToggleFavorite(book.id)}
            className={`rounded-full p-1.5 backdrop-blur-md transition ${
              book.favorite
                ? "bg-white/90 text-rose-600 shadow"
                : "bg-black/35 text-white opacity-0 hover:bg-black/55 group-hover:opacity-100"
            }`}
            title={book.favorite ? "取消收藏" : "收藏"}
          >
            <Heart
              className="h-3.5 w-3.5"
              fill={book.favorite ? "currentColor" : "none"}
            />
          </button>
          <button
            type="button"
            onClick={() => onRemove(book.id)}
            className="rounded-full bg-black/35 p-1.5 text-white opacity-0 backdrop-blur-md transition hover:bg-rose-600 group-hover:opacity-100"
            title="从书架移除"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Reading progress ribbon */}
        {book.progress > 0 && (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2.5 pb-2 pt-5">
            <div className="flex items-center gap-1.5">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
                <div
                  className="h-full rounded-full bg-amber-400"
                  style={{ width: `${book.progress}%` }}
                />
              </div>
              <span className="text-[10px] font-semibold text-white">
                {book.progress}%
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Caption below cover */}
      <div className="mt-2.5 px-0.5">
        <h4 className="truncate text-sm font-semibold text-[#241E18]">
          {book.title}
        </h4>
        <p className="mt-0.5 truncate text-xs text-[#7D7368]">
          {book.author || formatFileSize(book.fileSize)}
        </p>
      </div>
    </div>
  );
}
