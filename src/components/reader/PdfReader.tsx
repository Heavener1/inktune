import { useEffect, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { BookItem, ReaderSettings, TocEntry } from "../../types/book";
import { isTauriRuntime, readBookBytes } from "../../services/tauri";
import { getBrowserCachedFile } from "../../hooks/useBooks";
import { READING_THEMES } from "../../utils/themes";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfReaderProps {
  book: BookItem;
  settings: ReaderSettings;
  jumpTarget: { token: number; target: string | number } | null;
  onTocReady: (entries: TocEntry[]) => void;
  onProgressChange: (patch: { progress: number; lastLocation: string }) => void;
  onLocationInfoChange: (label: string, location: string) => void;
}

export function PdfReader({
  book,
  settings,
  jumpTarget,
  onTocReady,
  onProgressChange,
  onLocationInfoChange,
}: PdfReaderProps) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(() => {
    const saved = Number(book.lastLocation);
    return Number.isFinite(saved) && saved >= 1 ? saved : 1;
  });
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  const theme = READING_THEMES[settings.theme];

  // Load PDF document
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    setLoading(true);
    setError(null);

    async function loadPdf() {
      try {
        let buffer: ArrayBuffer;
        if (isTauriRuntime()) {
          buffer = await readBookBytes(book.path);
        } else {
          const cached = getBrowserCachedFile(book.path);
          if (!cached) throw new Error("未找到 PDF 缓存，请重新导入");
          buffer = await cached.arrayBuffer();
        }

        const task = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        loadedDoc = await task.promise;
        if (cancelled) {
          void loadedDoc.destroy();
          return;
        }

        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        const initialPage = Math.min(
          Math.max(1, Number(book.lastLocation) || 1),
          loadedDoc.numPages,
        );
        setPageNumber(initialPage);

        // Extract outline if present
        const outline = await loadedDoc.getOutline();
        if (outline && outline.length > 0) {
          const entries: TocEntry[] = [];
          const walk = async (
            items: Awaited<ReturnType<pdfjsLib.PDFDocumentProxy["getOutline"]>>,
            level: number,
          ) => {
            if (!items || !loadedDoc) return;
            for (const item of items) {
              let destPage = 1;
              try {
                let dest = item.dest;
                if (typeof dest === "string") {
                  dest = await loadedDoc.getDestination(dest);
                }
                if (Array.isArray(dest) && dest[0]) {
                  const idx = await loadedDoc.getPageIndex(dest[0]);
                  destPage = idx + 1;
                }
              } catch {
                // fallback page 1
              }
              entries.push({
                id: `pdf-toc-${entries.length}`,
                label: item.title || `第 ${destPage} 页`,
                level,
                target: destPage,
              });
              if (item.items && item.items.length > 0 && level < 2) {
                await walk(item.items, level + 1);
              }
            }
          };
          await walk(outline, 0);
          if (!cancelled) onTocReady(entries);
        } else if (!cancelled) {
          onTocReady([]);
        }
      } catch (err) {
        if (!cancelled) setError(String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPdf();
    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.destroy();
      }
    };
  }, [book.id, book.path]);

  // Jump from TOC / bookmark
  useEffect(() => {
    if (!jumpTarget || numPages <= 0) return;
    const p = Number(jumpTarget.target);
    if (Number.isFinite(p) && p >= 1 && p <= numPages) {
      setPageNumber(p);
      containerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [jumpTarget, numPages]);

  // Render active page
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    setRendering(true);

    async function renderPage() {
      try {
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore
          }
        }
        const page = await pdfDoc!.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const renderTask = page.render({ canvas, canvasContext: ctx, viewport });
        renderTaskRef.current = renderTask;
        await renderTask.promise;

        if (!cancelled) {
          const pct = numPages > 0 ? (pageNumber / numPages) * 100 : 0;
          onProgressChange({
            progress: pct,
            lastLocation: String(pageNumber),
          });
          onLocationInfoChange(`第 ${pageNumber} / ${numPages} 页`, String(pageNumber));
        }
      } catch (err) {
        if (!cancelled && String(err).indexOf("RenderingCancelledException") === -1) {
          setError(String(err));
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    void renderPage();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, scale, numPages]);

  // Keyboard page navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === "ArrowRight" && pageNumber < numPages) {
        setPageNumber((p) => p + 1);
      } else if (e.key === "ArrowLeft" && pageNumber > 1) {
        setPageNumber((p) => p - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pageNumber, numPages]);

  const fitToWidth = async () => {
    if (!pdfDoc || !containerRef.current) return;
    const page = await pdfDoc.getPage(pageNumber);
    const baseViewport = page.getViewport({ scale: 1 });
    const available = containerRef.current.clientWidth - 48;
    if (available > 200) {
      setScale(Math.max(0.5, Math.min(2.6, available / baseViewport.width)));
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm opacity-75">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>正在解析 PDF 页面…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm">
          <p className="font-semibold">无法渲染 PDF 文件</p>
          <p className="mt-2 opacity-80">{error}</p>
        </div>
      </div>
    );
  }

  const invertFilter =
    theme.isDark && settings.pdfInvertInDark
      ? "invert(0.88) hue-rotate(180deg) contrast(0.95)"
      : "none";

  return (
    <div
      className="flex h-full flex-col"
      style={{ backgroundColor: theme.bg, color: theme.text }}
    >
      {/* PDF floating toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
        style={{ borderColor: theme.border, backgroundColor: theme.surface }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            className="rounded-lg border px-2.5 py-1.5 transition hover:opacity-80 disabled:opacity-35"
            style={{ borderColor: theme.border }}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-1 px-1">
            <input
              type="number"
              min={1}
              max={numPages}
              value={pageNumber}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v >= 1 && v <= numPages) {
                  setPageNumber(v);
                }
              }}
              className="w-12 rounded-md border bg-transparent px-1.5 py-1 text-center font-medium outline-none"
              style={{ borderColor: theme.border }}
            />
            <span style={{ color: theme.muted }}>/ {numPages}</span>
          </div>
          <button
            type="button"
            disabled={pageNumber >= numPages}
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            className="rounded-lg border px-2.5 py-1.5 transition hover:opacity-80 disabled:opacity-35"
            style={{ borderColor: theme.border }}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, +(s - 0.15).toFixed(2)))}
            className="rounded-lg border p-1.5 hover:opacity-80"
            style={{ borderColor: theme.border }}
            title="缩小"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-12 text-center font-medium">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.8, +(s + 0.15).toFixed(2)))}
            className="rounded-lg border p-1.5 hover:opacity-80"
            style={{ borderColor: theme.border }}
            title="放大"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void fitToWidth()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 hover:opacity-80"
            style={{ borderColor: theme.border }}
            title="适应宽度"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">适应宽度</span>
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={containerRef}
        className="relative flex-1 overflow-auto p-4 pb-28 sm:p-8 sm:pb-32"
      >
        <div className="mx-auto flex justify-center">
          <div className="relative rounded-lg shadow-xl ring-1 ring-black/10">
            <canvas
              ref={canvasRef}
              className="block rounded-lg bg-white transition-[filter] duration-200"
              style={{ filter: invertFilter }}
            />
            {rendering && (
              <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/60 p-1.5 text-white">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
