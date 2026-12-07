/** An article extracted from the active tab. This is what we'll send to the backend in Phase 2. */
export interface ExtractedArticle {
  url: string;
  title: string;
  siteName: string | null;
  author: string | null;
  excerpt: string | null;
  /** Article body split into readable paragraphs. */
  paragraphs: string[];
  /** Plain text of the article (paragraphs joined by blank lines). */
  content: string;
  wordCount: number;
  readingTimeMinutes: number;
  /** "readability" when Readability found an article, "fallback" when we used the page's visible text. */
  method: 'readability' | 'fallback';
}

export type ExtractionErrorKind =
  | 'no-tab' // no active tab found
  | 'unsupported-page' // chrome://, Web Store, PDF, etc.
  | 'needs-permission' // Chrome didn't grant us access to this tab
  | 'empty' // the page has no readable text
  | 'unknown';

export class ExtractionError extends Error {
  constructor(
    public kind: ExtractionErrorKind,
    message: string,
    /** For "needs-permission": the origin pattern we need, e.g. "https://example.com/*". */
    public originPattern?: string,
  ) {
    super(message);
    this.name = 'ExtractionError';
  }
}
