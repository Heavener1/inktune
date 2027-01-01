import { useEffect, useMemo, useRef, useState } from "react";
import MarkdownIt from "markdown-it";
import hljs from "highlight.js";
import katex from "katex";
import { Loader2 } from "lucide-react";
import type { BookItem, ReaderSettings, TocEntry } from "../../types/book";
import { isTauriRuntime, loadMarkdownBook } from "../../services/tauri";
import { BUILTIN_DEMO_MARKDOWN } from "../../services/storage";
import { getBrowserCachedFile } from "../../hooks/useBooks";
import {
  READING_THEMES,
  resolveContentMaxWidth,
  resolveFontFamily,
} from "../../utils/themes";

interface MarkdownReaderProps {
  book: BookItem;
  settings: ReaderSettings;
  jumpTarget: { token: number; target: string | number } | null;
  onTocReady: (entries: TocEntry[]) => void;
  onProgressChange: (patch: {
    progress: number;
    lastScrollRatio: number;
    lastLocation: string;
  }) => void;
  onLocationInfoChange: (label: string, location: string) => void;
}

function renderMarkdownWithMath(raw: string): { html: string; toc: TocEntry[] } {
  // Extract math blocks safely before markdown-it parses underscores/backslashes
  const mathTokens: string[] = [];
  const protectMath = (src: string): string => {
    // Protect fenced code blocks first so $ inside code isn't touched
    const codeBlocks: string[] = [];
    let text = src.replace(/```[\s\S]*?```/g, (match) => {
      const id = codeBlocks.push(match) - 1;
      return `@@CODEBLOCK_${id}@@`;
    });
    text = text.replace(/`[^`\n]+`/g, (match) => {
      const id = codeBlocks.push(match) - 1;
      return `@@CODEBLOCK_${id}@@`;
    });

    // Block math $$ ... $$
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr: string) => {
      const rendered = katex.renderToString(expr.trim(), {
        displayMode: true,
        throwOnError: false,
      });
      const id = mathTokens.push(`<div class="my-4 overflow-x-auto">${rendered}</div>`) - 1;
      return `@@MATHTOKEN_${id}@@`;
    });

    // Inline math $...$
    text = text.replace(/(?<!\\)\$([^$\n]+?)\$/g, (_m, expr: string) => {
      const rendered = katex.renderToString(expr.trim(), {
        displayMode: false,
        throwOnError: false,
      });
      const id = mathTokens.push(rendered) - 1;
      return `@@MATHTOKEN_${id}@@`;
    });

    // Restore code blocks
    text = text.replace(/@@CODEBLOCK_(\d+)@@/g, (_m, idx) => codeBlocks[Number(idx)] ?? "");
    return text;
  };

  const escapeHtml = (input: string) =>
    input
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const md: MarkdownIt = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: true,
    highlight(str: string, lang: string): string {
      if (lang && hljs.getLanguage(lang)) {
        try {
          return `<pre class="hljs"><code>${
            hljs.highlight(str, { language: lang, ignoreIllegals: true }).value
          }</code></pre>`;
        } catch {
          // fallback
        }
      }
      return `<pre class="hljs"><code>${escapeHtml(str)}</code></pre>`;
    },
  });

  const toc: TocEntry[] = [];
  let headingCounter = 0;

  const defaultHeadingOpen =
    md.renderer.rules.heading_open ||
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.heading_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const level = Number(token.tag.slice(1)) || 1;
    const inlineToken = tokens[idx + 1];
    const text = inlineToken?.content?.trim() ?? `标题 ${headingCounter + 1}`;
    const anchor = `md-heading-${headingCounter++}`;
    token.attrSet("id", anchor);
    if (level <= 3) {
      toc.push({
        id: anchor,
        label: text,
        level: level - 1,
        target: anchor,
      });
    }
    return defaultHeadingOpen(tokens, idx, options, env, self);
  };

  const protectedRaw = protectMath(raw);
  let html = md.render(protectedRaw);
  html = html.replace(
    /@@MATHTOKEN_(\d+)@@/g,
    (_m: string, idx: string) => mathTokens[Number(idx)] ?? "",
  );
  return { html, toc };
}

export function MarkdownReader({
  book,
  settings,
  jumpTarget,
  onTocReady,
  onProgressChange,
  onLocationInfoChange,
}: MarkdownReaderProps) {
  const [raw, setRaw] = useState("");
  const [meta, setMeta] = useState<{ encoding: string; wordCount: number } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const restoredRef = useRef(false);

  const theme = READING_THEMES[settings.theme];

  useEffect(() => {
    let cancelled = false;
    restoredRef.current = false;
    setLoading(true);
    setError(null);

    async function load() {
      try {
        if (book.isBuiltInDemo) {
          if (cancelled) return;
          setRaw(BUILTIN_DEMO_MARKDOWN);
          setMeta({ encoding: "UTF-8", wordCount: BUILTIN_DEMO_MARKDOWN.length });
        } else if (isTauriRuntime()) {
          const res = await loadMarkdownBook(book.path);
          if (cancelled) return;
          setRaw(res.raw);
          setMeta({ encoding: res.encoding, wordCount: res.wordCount });
        } else {
          const file = getBrowserCachedFile(book.path);
          if (!file) throw new Error("未找到本地 Markdown 文件，请重新导入");
          const txt = await file.text();
          if (cancelled) return;
          setRaw(txt);
          setMeta({ encoding: "UTF-8", wordCount: txt.length });
        }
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
  }, [book.id, book.path, book.isBuiltInDemo]);

  const { html, toc } = useMemo(() => renderMarkdownWithMath(raw), [raw]);

  useEffect(() => {
    onTocReady(toc);
  }, [toc]);

  // Restore scroll position after HTML mounts
  useEffect(() => {
    if (loading || restoredRef.current || !scrollRef.current) return;
    restoredRef.current = true;
    if (book.lastScrollRatio && book.lastScrollRatio > 0.01) {
      const el = scrollRef.current;
      requestAnimationFrame(() => {
        const maxScroll = el.scrollHeight - el.clientHeight;
        if (maxScroll > 0) {
          el.scrollTop = maxScroll * book.lastScrollRatio!;
        }
      });
    }
    onLocationInfoChange(book.title, String(book.lastScrollRatio ?? 0));
  }, [loading, html]);

  // Jump to TOC heading or bookmark ratio
  useEffect(() => {
    if (!jumpTarget || !scrollRef.current) return;
    const targetStr = String(jumpTarget.target);
    if (targetStr.startsWith("md-heading-")) {
      const headingEl = scrollRef.current.querySelector(`#${CSS.escape(targetStr)}`);
      headingEl?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      const ratio = Number(targetStr);
      if (!Number.isNaN(ratio)) {
        const el = scrollRef.current;
        el.scrollTo({
          top: (el.scrollHeight - el.clientHeight) * ratio,
          behavior: "smooth",
        });
      }
    }
  }, [jumpTarget]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    const ratio = maxScroll > 0 ? Math.max(0, Math.min(1, el.scrollTop / maxScroll)) : 1;
    const pct = Math.round(ratio * 100);
    onProgressChange({
      progress: pct,
      lastScrollRatio: ratio,
      lastLocation: ratio.toFixed(4),
    });
    onLocationInfoChange(`${book.title} (${pct}%)`, ratio.toFixed(4));
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm opacity-75">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>正在渲染 Markdown 文档…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm">
          <p className="font-semibold">无法打开 Markdown 文件</p>
          <p className="mt-2 opacity-80">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="h-full overflow-y-auto px-5 py-8 sm:px-10 sm:py-10"
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      <div
        className="mx-auto pb-28"
        style={{
          maxWidth: resolveContentMaxWidth(settings.contentWidth),
          fontFamily: resolveFontFamily(settings.fontFamily),
          fontSize: `${settings.fontSize}px`,
          lineHeight: settings.lineHeight,
        }}
      >
        {meta && (
          <div
            className="mb-6 flex items-center gap-2 font-sans text-xs"
            style={{ color: theme.muted }}
          >
            <span>Markdown</span>
            <span>·</span>
            <span>{meta.encoding}</span>
            <span>·</span>
            <span>约 {meta.wordCount.toLocaleString()} 字</span>
          </div>
        )}
        <div
          className="inktune-prose"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
}
