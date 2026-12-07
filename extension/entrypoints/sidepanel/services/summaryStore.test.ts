import { describe, expect, it, vi } from 'vitest';
import { SummaryError, type SummaryResponse } from '../types';
import { articleKey, createSummaryStore } from './summaryStore';
import { SAMPLE_SUMMARY, makeArticle } from './testFixtures';

/** A promise we can resolve/reject from the test. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('articleKey', () => {
  it('is stable for the same article', () => {
    expect(articleKey(makeArticle())).toBe(articleKey(makeArticle()));
  });

  it('changes when the URL or the content changes', () => {
    const base = articleKey(makeArticle());
    expect(articleKey(makeArticle({ url: 'https://example.com/other' }))).not.toBe(base);
    expect(articleKey(makeArticle({ content: 'Updated article text.' }))).not.toBe(base);
  });
});

describe('createSummaryStore', () => {
  it('sends one request and stores the result', async () => {
    const summarize = vi.fn(async () => SAMPLE_SUMMARY);
    const store = createSummaryStore(summarize);
    const article = makeArticle();

    expect(store.request(article)).toBe(true);
    expect(store.get(articleKey(article))).toEqual({ status: 'loading' });

    await flush();
    expect(store.get(articleKey(article))).toEqual({ status: 'ready', summary: SAMPLE_SUMMARY });
    expect(summarize).toHaveBeenCalledOnce();
  });

  it('ignores duplicate requests while one is in flight', () => {
    const pending = deferred<SummaryResponse>();
    const summarize = vi.fn(() => pending.promise);
    const store = createSummaryStore(summarize);

    expect(store.request(makeArticle())).toBe(true);
    expect(store.request(makeArticle())).toBe(false);
    expect(store.request(makeArticle())).toBe(false);
    expect(summarize).toHaveBeenCalledOnce();
  });

  it('does not re-request an article that is already summarized', async () => {
    const summarize = vi.fn(async () => SAMPLE_SUMMARY);
    const store = createSummaryStore(summarize);
    store.request(makeArticle());
    await flush();

    expect(store.request(makeArticle())).toBe(false);
    expect(summarize).toHaveBeenCalledOnce();
  });

  it('keeps each article separate, so switching tabs back restores the summary', async () => {
    const a = makeArticle({ url: 'https://a.com/1' });
    const b = makeArticle({ url: 'https://b.com/2' });
    const pendingA = deferred<SummaryResponse>();
    const store = createSummaryStore((article) =>
      article.url === a.url ? pendingA.promise : Promise.resolve({ ...SAMPLE_SUMMARY, main_idea: 'B' }),
    );

    store.request(a); // user clicks Summarize on tab A...
    store.request(b); // ...switches to tab B and summarizes it too
    await flush();
    expect(store.get(articleKey(b))).toMatchObject({ status: 'ready', summary: { main_idea: 'B' } });
    expect(store.get(articleKey(a))).toEqual({ status: 'loading' });

    pendingA.resolve({ ...SAMPLE_SUMMARY, main_idea: 'A' }); // A finishes while user is on B
    await flush();
    expect(store.get(articleKey(a))).toMatchObject({ status: 'ready', summary: { main_idea: 'A' } });
  });

  it('records errors and allows a retry', async () => {
    const summarize = vi
      .fn()
      .mockRejectedValueOnce(new SummaryError('offline', 'Server down'))
      .mockResolvedValueOnce(SAMPLE_SUMMARY);
    const store = createSummaryStore(summarize);
    const key = articleKey(makeArticle());

    store.request(makeArticle());
    await flush();
    const entry = store.get(key);
    expect(entry?.status).toBe('error');
    expect(entry?.status === 'error' && entry.error.kind).toBe('offline');

    expect(store.request(makeArticle())).toBe(true); // retry
    await flush();
    expect(store.get(key)).toEqual({ status: 'ready', summary: SAMPLE_SUMMARY });
    expect(summarize).toHaveBeenCalledTimes(2);
  });

  it('wraps unexpected errors in a SummaryError', async () => {
    const store = createSummaryStore(async () => {
      throw new Error('kaboom');
    });
    store.request(makeArticle());
    await flush();
    const entry = store.get(articleKey(makeArticle()));
    expect(entry?.status === 'error' && entry.error).toBeInstanceOf(SummaryError);
  });

  it('notifies subscribers on every change until they unsubscribe', async () => {
    const store = createSummaryStore(async () => SAMPLE_SUMMARY);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.request(makeArticle());
    await flush();
    expect(listener).toHaveBeenCalledTimes(2); // loading, then ready

    unsubscribe();
    store.request(makeArticle({ url: 'https://example.com/new' }));
    await flush();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('keeps memory bounded but never drops in-flight requests', async () => {
    const store = createSummaryStore(async () => SAMPLE_SUMMARY);
    for (let i = 0; i < 60; i++) store.request(makeArticle({ url: `https://example.com/${i}` }));
    await flush();
    expect(store.size).toBe(50);
    // The newest article is still there; the oldest was evicted.
    expect(store.get(articleKey(makeArticle({ url: 'https://example.com/59' })))?.status).toBe('ready');
    expect(store.get(articleKey(makeArticle({ url: 'https://example.com/0' })))).toBeUndefined();
  });
});
