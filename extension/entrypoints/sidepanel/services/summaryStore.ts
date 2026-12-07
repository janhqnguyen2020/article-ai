/**
 * In-memory summary cache for the side panel session.
 *
 * Why: the panel re-extracts the article whenever you switch tabs. Without this,
 * switching away and back would lose the summary (and cost another OpenAI call).
 *
 * Guarantees:
 * - At most one request in flight per article (duplicate clicks reuse it).
 * - A request keeps running if you switch tabs; the result is waiting when you return.
 * - Errors are remembered per article until you retry.
 */
import { SummaryError, type ExtractedArticle, type SummaryResponse } from '../types';

export type SummaryEntry =
  | { status: 'loading' }
  | { status: 'ready'; summary: SummaryResponse }
  | { status: 'error'; error: SummaryError };

type Summarize = (article: ExtractedArticle) => Promise<SummaryResponse>;
type Listener = () => void;

/** Keep memory bounded during long browsing sessions. */
const MAX_ENTRIES = 50;

/** Identifies an article version: same URL with different text gets a new summary. */
export function articleKey(article: Pick<ExtractedArticle, 'url' | 'content'>): string {
  return `${article.url}#${hash(article.content)}`;
}

/** FNV-1a: tiny, fast, non-cryptographic. Only used to detect changed content. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36) + text.length.toString(36);
}

export function createSummaryStore(summarize: Summarize) {
  const entries = new Map<string, SummaryEntry>();
  const listeners = new Set<Listener>();

  const notify = () => listeners.forEach((l) => l());

  function set(key: string, entry: SummaryEntry) {
    entries.delete(key); // re-insert so Map order = least recently updated first
    entries.set(key, entry);
    while (entries.size > MAX_ENTRIES) {
      const oldest = entries.keys().next().value as string;
      if (entries.get(oldest)?.status === 'loading') break; // never drop an in-flight request
      entries.delete(oldest);
    }
    notify();
  }

  return {
    get(key: string): SummaryEntry | undefined {
      return entries.get(key);
    },

    /**
     * Start summarizing unless a summary is already loading or done for this article.
     * Returns true if a new request was actually sent.
     */
    request(article: ExtractedArticle): boolean {
      const key = articleKey(article);
      const current = entries.get(key);
      if (current?.status === 'loading' || current?.status === 'ready') return false;

      set(key, { status: 'loading' });
      summarize(article).then(
        (summary) => set(key, { status: 'ready', summary }),
        (err: unknown) => {
          const error =
            err instanceof SummaryError
              ? err
              : new SummaryError('server', err instanceof Error ? err.message : 'Something went wrong.');
          set(key, { status: 'error', error });
        },
      );
      return true;
    },

    subscribe(listener: Listener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    get size() {
      return entries.size;
    },
  };
}

export type SummaryStore = ReturnType<typeof createSummaryStore>;
