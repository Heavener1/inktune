export type BookFormat = "epub" | "pdf" | "md" | "txt";

export type ReadingThemeId = "paper" | "sepia" | "sage" | "midnight";

export interface BookItem {
  id: string;
  path: string;
  fileName: string;
  title: string;
  author: string;
  format: BookFormat;
  fileSize: number;
  coverDataUrl?: string | null;
  wordCountEstimate?: number | null;
  addedAt: number;
  lastOpenedAt?: number;
  favorite?: boolean;
  isBuiltInDemo?: boolean;
  /** 0 to 100 */
  progress: number;
  /** Format-specific resume position: CFI for EPUB, page number for PDF, chapter index for TXT, scroll ratio for MD */
  lastLocation?: string;
  lastChapterIndex?: number;
  lastScrollRatio?: number;
}

export interface BookBookmark {
  id: string;
  bookId: string;
  label: string;
  location: string;
  chapterIndex?: number;
  createdAt: number;
}

export interface TxtChapter {
  index: number;
  title: string;
  content: string;
  charCount: number;
}

export interface TxtBookData {
  encoding: string;
  totalChars: number;
  chapters: TxtChapter[];
}

export interface MarkdownBookContent {
  raw: string;
  encoding: string;
  wordCount: number;
}

export interface ReaderSettings {
  theme: ReadingThemeId;
  fontSize: number;
  lineHeight: number;
  fontFamily: "serif" | "sans" | "mono";
  contentWidth: "narrow" | "medium" | "wide";
  paragraphIndent: boolean;
  pdfInvertInDark: boolean;
}

export interface TocEntry {
  id: string;
  label: string;
  level: number;
  target: string | number;
}
