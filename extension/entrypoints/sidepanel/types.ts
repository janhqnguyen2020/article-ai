/** An article extracted from the active tab. Converted to a SummarizeRequest for the backend. */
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

// ---------------------------------------------------------------------------
// Backend API contract. Mirrors backend/app/schemas/article.py. Keep in sync.
// ---------------------------------------------------------------------------

/** POST /api/summarize request body. The backend rejects unknown fields. */
export interface SummarizeRequest {
  url: string;
  title: string;
  content: string;
  word_count: number;
}

export interface VocabularyTerm {
  term: string;
  definition: string;
  example: string | null;
}

/** POST /api/summarize response body. */
export interface SummaryResponse {
  main_idea: string;
  key_points: string[];
  vocabulary: VocabularyTerm[];
  word_count: number;
  reading_time_minutes: number;
  /** True if the article was too long and only its beginning was summarized. */
  truncated: boolean;
  provider: string;
  model: string;
}

export type SummaryErrorKind =
  | 'offline' // backend not reachable (not running, wrong URL, CORS)
  | 'timeout' // no response in time
  | 'rate-limit' // 429: busy or out of credits
  | 'invalid-request' // 422: backend rejected the article
  | 'server' // 5xx from the backend or AI provider
  | 'bad-response'; // 200 but the body didn't match SummaryResponse

export class SummaryError extends Error {
  constructor(
    public kind: SummaryErrorKind,
    message: string,
    public status?: number,
  ) {
    super(message);
    this.name = 'SummaryError';
  }

  /** Whether trying again might help. */
  get retryable(): boolean {
    return this.kind !== 'invalid-request';
  }
}
