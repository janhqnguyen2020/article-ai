/**
 * Summary state for the article currently shown in the side panel.
 * The data lives in a shared store, so it survives tab switches.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { summarizeArticle } from '../services/api';
import { articleKey, createSummaryStore, type SummaryEntry } from '../services/summaryStore';
import type { ExtractedArticle } from '../types';

const store = createSummaryStore((article) => summarizeArticle(article));

export type SummaryState = { status: 'idle' } | SummaryEntry;

export function useSummary(article: ExtractedArticle | null) {
  const key = article ? articleKey(article) : null;

  const state = useSyncExternalStore(
    store.subscribe,
    () => (key ? store.get(key) : undefined),
  );

  const summarize = useCallback(() => {
    if (article) store.request(article);
  }, [article]);

  return {
    state: (state ?? { status: 'idle' }) as SummaryState,
    summarize,
  };
}
