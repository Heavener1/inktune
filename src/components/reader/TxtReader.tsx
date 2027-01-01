import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { BookItem, ReaderSettings, TocEntry, TxtBookData } from "../../types/book";
import { isTauriRuntime, loadTxtBook } from "../../services/tauri";
import { getBrowserCachedFile } from "../../hooks/useBooks";
import {
  READING_THEMES,
  resolveContentMaxWidth,
  resolveFontFamily,
} from "../../utils/themes";

interface TxtReaderProps {
  book: BookItem;
  settings: ReaderSettings;
  jumpTarget: { token: number; target: string | number } | null;
  onTocReady: (entries: TocEntry[]) => void;
  onProgressChange: (patch: {
    progress: number;
    lastChapterIndex: number;
    lastLocation: string;
  }) => void;
  onLocationInfoChange: (label: string, location: string, chapterIndex?: number) => void;
}

function splitBrowserTxt(text: string): TxtBookData {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const re =
    /^(?:第[零一二三四五六七八九十百千万两〇0-9]{1,9}[章回节卷集部篇话](?:[\s：:、.—-].*)?|(?:序[章言幕]?|楔子|引子|前言|后记|尾声|番外)(?:[\s：:、.-].*)?|(?:chapter|part|book|prologue|epilogue)\s+[0-9ivxlcdm]+(?:[\s：:.-].*)?)$/i;
  const lines = normalized.split("\n");
  const raw: { title: string; content: string }[] = [];
  let title = "序言 / 开篇";
  let buf: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length > 0 && trimmed.length <= 48 && re.test(trimmed)) {
      const content = buf.join("\n").trim();
      if (content) raw.push({ title, content });
      title = trimmed;
      buf = [];
    } else {
      buf.push(line);
    }
  }
  const tail = buf.join("\n").trim();
  if (tail) raw.push({ title, content: tail });

  const chapters =
    raw.length > 0
      ? raw.map((c, index) => ({
          index,
          title: c.title,
          content: c.content,
          charCount: c.content.length,
        }))
      : [
          {
            index: 0,
            title: "正文",
            content: normalized.trim(),
            charCount: normalized.length,
          },
        ];

  return {
    encoding: "UTF-8",
    totalChars: normalized.length,
    chapters,
  };
}

export function TxtReader({
  book,
  settings,
  jumpTarget,
  onTocReady,
  onProgressChange,
  onLocationInfoChange,
}: TxtReaderProps) {
  const [data, setData] = useState<TxtBookData | null>(null);
  const [chapterIndex, setChapterIndex] = useState(book.lastChapterIndex ?? 0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const theme = READING_THEMES[settings.theme];

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    async function load() {
      try {
        let parsed: TxtBookData;
        if (isTauriRuntime()) {
          parsed = await loadTxtBook(book.path);
        } else {
          const cached = getBrowserCachedFile(book.path);
          if (!cached) {
            throw new Error("未找到本地 TXT 文件内容，请重新导入");
          }
          const txt = await cached.text();
          parsed = splitBrowserTxt(txt);
        }

        if (cancelled) return;
        setData(parsed);
        const startIdx = Math.min(
          Math.max(0, book.lastChapterIndex ?? 0),
          Math.max(0, parsed.chapters.length - 1),
        );
        setChapterIndex(startIdx);
        onTocReady(
          parsed.chapters.map((ch) => ({
            id: `txt-ch-${ch.index}`,
            label: ch.title,
            level: 0,
            target: ch.index,
          })),
        );
      } catch (err) {
        if (!cancelled) setError(String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [book.id, book.path]);

  useEffect(() => {
    if (!jumpTarget || !data) return;
    const idx = Number(jumpTarget.target);
    if (!Number.isNaN(idx) && idx >= 0 && idx < data.chapters.length) {
      setChapterIndex(idx);
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [jumpTarget, data]);

  useEffect(() => {
    if (!data || data.chapters.length === 0) return;
    const current = data.chapters[chapterIndex];
    if (!current) return;
    const progress = ((chapterIndex + 1) / data.chapters.length) * 100;
    onProgressChange({
      progress,
      lastChapterIndex: chapterIndex,
      lastLocation: String(chapterIndex),
    });
    onLocationInfoChange(current.title, String(chapterIndex), chapterIndex);
  }, [chapterIndex, data]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (!data) return;
      if (e.key === "ArrowRight" && chapterIndex < data.chapters.length - 1) {
        setChapterIndex((prev) => prev + 1);
        scrollRef.current?.scrollTo({ top: 0 });
      } else if (e.key === "ArrowLeft" && chapterIndex > 0) {
        setChapterIndex((prev) => prev - 1);
        scrollRef.current?.scrollTo({ top: 0 });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [data, chapterIndex]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm opacity-75">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Rust 引擎正在识别编码并智能分章…</span>
      </div>
    );
  }

  if (error || !data || data.chapters.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm">
          <p className="font-semibold">无法打开 TXT 文档</p>
          <p className="mt-2 opacity-80">{error || "文档内容为空"}</p>
        </div>
      </div>
    );
  }

  const chapter = data.chapters[chapterIndex] ?? data.chapters[0];
  const paragraphs = chapter.content
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-y-auto px-5 py-8 sm:px-10 sm:py-10"
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      <article
        className="mx-auto pb-28"
        style={{
          maxWidth: resolveContentMaxWidth(settings.contentWidth),
          fontFamily: resolveFontFamily(settings.fontFamily),
          fontSize: `${settings.fontSize}px`,
          lineHeight: settings.lineHeight,
        }}
      >
        <header
          className="mb-8 border-b pb-5"
          style={{ borderColor: theme.border }}
        >
          <div
            className="mb-2 flex flex-wrap items-center gap-2 text-xs font-sans"
            style={{ color: theme.muted }}
          >
            <span>
              第 {chapterIndex + 1} / {data.chapters.length} 章
            </span>
            <span>·</span>
            <span>编码 {data.encoding}</span>
            <span>·</span>
            <span>本章约 {chapter.charCount.toLocaleString()} 字</span>
          </div>
          <h1 className="text-2xl font-bold leading-snug sm:text-3xl">
            {chapter.title}
          </h1>
        </header>

        <div className="space-y-4">
          {paragraphs.map((para, idx) => (
            <p
              key={idx}
              style={{
                textIndent: settings.paragraphIndent ? "2em" : "0",
              }}
            >
              {para}
            </p>
          ))}
        </div>

        <footer
          className="mt-14 flex items-center justify-between gap-4 border-t pt-6 font-sans text-sm"
          style={{ borderColor: theme.border }}
        >
          <button
            type="button"
            disabled={chapterIndex <= 0}
            onClick={() => {
              setChapterIndex((prev) => Math.max(0, prev - 1));
              scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 transition disabled:opacity-35"
            style={{ borderColor: theme.border, backgroundColor: theme.surface }}
          >
            <ChevronLeft className="h-4 w-4" />
            上一章
          </button>

          <span className="text-xs" style={{ color: theme.muted }}>
            {chapterIndex + 1} / {data.chapters.length}
          </span>

          <button
            type="button"
            disabled={chapterIndex >= data.chapters.length - 1}
            onClick={() => {
              setChapterIndex((prev) =>
                Math.min(data.chapters.length - 1, prev + 1),
              );
              scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 transition disabled:opacity-35"
            style={{ borderColor: theme.border, backgroundColor: theme.surface }}
          >
            下一章
            <ChevronRight className="h-4 w-4" />
          </button>
        </footer>
      </article>
    </div>
  );
}
