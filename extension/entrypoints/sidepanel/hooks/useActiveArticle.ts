/**
 * Extracts the article from the active tab, and re-extracts whenever the
 * user switches tabs or the page finishes loading a new URL.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { extractActiveArticle } from '../services/extractor';
import { ExtractionError, type ExtractedArticle } from '../types';

type State =
  | { status: 'loading' }
  | { status: 'ready'; article: ExtractedArticle }
  | { status: 'error'; error: ExtractionError };

export function useActiveArticle() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    setState({ status: 'loading' });
    try {
      const article = await extractActiveArticle();
      if (id === requestId.current) setState({ status: 'ready', article });
    } catch (err) {
      if (id !== requestId.current) return; // a newer request superseded this one
      const error =
        err instanceof ExtractionError
          ? err
          : new ExtractionError('unknown', err instanceof Error ? err.message : String(err));
      setState({ status: 'error', error });
    }
  }, []);

  useEffect(() => {
    void refresh();

    const onActivated = () => void refresh();
    const onUpdated = (_tabId: number, info: { status?: string }, tab: { active?: boolean }) => {
      if (tab.active && info.status === 'complete') void refresh();
    };

    browser.tabs.onActivated.addListener(onActivated);
    browser.tabs.onUpdated.addListener(onUpdated);
    return () => {
      browser.tabs.onActivated.removeListener(onActivated);
      browser.tabs.onUpdated.removeListener(onUpdated);
    };
  }, [refresh]);

  return { state, refresh };
}
