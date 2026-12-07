import { describe, expect, it, vi } from 'vitest';
import { SummaryError } from '../types';
import { errorFromResponse, isSummaryResponse, summarizeArticle, toSummarizeRequest } from './api';
import { SAMPLE_SUMMARY, makeArticle } from './testFixtures';

const BASE = 'http://backend.test';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function expectSummaryError(promise: Promise<unknown>): Promise<SummaryError> {
  const err = await promise.then(
    () => {
      throw new Error('expected rejection');
    },
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(SummaryError);
  return err as SummaryError;
}

describe('toSummarizeRequest', () => {
  it('sends exactly the fields the backend accepts', () => {
    expect(toSummarizeRequest(makeArticle())).toEqual({
      url: 'https://example.com/ml',
      title: 'Intro to ML',
      content: 'Machine learning finds patterns.',
      word_count: 4,
    });
  });

  it('caps the title at the backend limit of 500 characters', () => {
    expect(toSummarizeRequest(makeArticle({ title: 'x'.repeat(900) })).title).toHaveLength(500);
  });

  it('uses a fallback for blank titles (backend requires a title)', () => {
    expect(toSummarizeRequest(makeArticle({ title: '   ' })).title).toBe('Untitled page');
  });
});

describe('summarizeArticle', () => {
  it('POSTs JSON to /api/summarize and returns the summary', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, SAMPLE_SUMMARY));

    const result = await summarizeArticle(makeArticle(), { baseUrl: BASE, fetchImpl });

    expect(result).toEqual(SAMPLE_SUMMARY);
    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/api/summarize`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(Object.keys(JSON.parse(init.body as string)).sort()).toEqual(['content', 'title', 'url', 'word_count']);
  });

  it('reports an unreachable backend as offline, naming the URL', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const err = await expectSummaryError(summarizeArticle(makeArticle(), { baseUrl: BASE, fetchImpl }));
    expect(err.kind).toBe('offline');
    expect(err.message).toContain(BASE);
    expect(err.retryable).toBe(true);
  });

  it('times out slow requests', async () => {
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );
    const err = await expectSummaryError(
      summarizeArticle(makeArticle(), { baseUrl: BASE, fetchImpl: fetchImpl as typeof fetch, timeoutMs: 10 }),
    );
    expect(err.kind).toBe('timeout');
  });

  it('rejects a 200 response that does not match the schema', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { main_idea: 'only this' }));
    const err = await expectSummaryError(summarizeArticle(makeArticle(), { baseUrl: BASE, fetchImpl }));
    expect(err.kind).toBe('bad-response');
  });

  it('uses the backend error detail for HTTP errors', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(503, { detail: 'The server has no OpenAI API key configured.' }),
    );
    const err = await expectSummaryError(summarizeArticle(makeArticle(), { baseUrl: BASE, fetchImpl }));
    expect(err).toMatchObject({ kind: 'server', status: 503, message: 'The server has no OpenAI API key configured.' });
  });

  it('handles non-JSON error bodies', async () => {
    const fetchImpl = vi.fn(async () => new Response('Internal Server Error', { status: 500 }));
    const err = await expectSummaryError(summarizeArticle(makeArticle(), { baseUrl: BASE, fetchImpl }));
    expect(err).toMatchObject({ kind: 'server', status: 500 });
    expect(err.message).toContain('500');
  });
});

describe('errorFromResponse', () => {
  it('maps 422 with a string detail to a non-retryable invalid-request', () => {
    const err = errorFromResponse(422, { detail: 'The AI declined to summarize this page.' });
    expect(err.kind).toBe('invalid-request');
    expect(err.message).toBe('The AI declined to summarize this page.');
    expect(err.retryable).toBe(false);
  });

  it('explains FastAPI validation errors (detail is a list)', () => {
    const err = errorFromResponse(422, {
      detail: [{ loc: ['body', 'content'], msg: 'String should have at most 250000 characters', type: 'x' }],
    });
    expect(err.kind).toBe('invalid-request');
    expect(err.message).toContain('content');
    expect(err.message).toContain('at most 250000 characters');
  });

  it('maps 429 to rate-limit and 504 to timeout', () => {
    expect(errorFromResponse(429, { detail: 'Busy.' })).toMatchObject({ kind: 'rate-limit', message: 'Busy.' });
    expect(errorFromResponse(504, null).kind).toBe('timeout');
  });

  it('falls back to a generic message when there is no detail', () => {
    expect(errorFromResponse(502, {}).message).toContain('502');
  });
});

describe('isSummaryResponse', () => {
  it('accepts a valid backend response', () => {
    expect(isSummaryResponse(SAMPLE_SUMMARY)).toBe(true);
  });

  it.each([
    ['null', null],
    ['missing key_points', { ...SAMPLE_SUMMARY, key_points: undefined }],
    ['non-string key point', { ...SAMPLE_SUMMARY, key_points: [1] }],
    ['vocab example is a number', { ...SAMPLE_SUMMARY, vocabulary: [{ term: 't', definition: 'd', example: 3 }] }],
    ['vocab missing definition', { ...SAMPLE_SUMMARY, vocabulary: [{ term: 't', example: null }] }],
    ['reading time is a string', { ...SAMPLE_SUMMARY, reading_time_minutes: '1' }],
    ['missing truncated', { ...SAMPLE_SUMMARY, truncated: undefined }],
  ])('rejects %s', (_, value) => {
    expect(isSummaryResponse(value)).toBe(false);
  });
});
