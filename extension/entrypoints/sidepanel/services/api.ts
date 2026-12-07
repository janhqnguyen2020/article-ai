/**
 * Client for the FastAPI backend. The extension never talks to OpenAI directly:
 * the API key lives only in backend/.env.
 */
import {
  SummaryError,
  type ExtractedArticle,
  type SummarizeRequest,
  type SummaryResponse,
} from '../types';

/** Override with WXT_API_BASE_URL in extension/.env (e.g. a deployed backend). */
export const API_BASE_URL: string = (
  (import.meta.env?.WXT_API_BASE_URL as string | undefined) || 'http://localhost:8000'
).replace(/\/+$/, '');

/** OpenAI can be slow on long articles, and the backend retries on rate limits. */
export const REQUEST_TIMEOUT_MS = 120_000;

/** Must match the backend's limits in backend/app/schemas/article.py. */
const MAX_TITLE_CHARS = 500;

export function toSummarizeRequest(article: ExtractedArticle): SummarizeRequest {
  return {
    url: article.url,
    title: (article.title.trim() || 'Untitled page').slice(0, MAX_TITLE_CHARS),
    content: article.content,
    word_count: article.wordCount,
  };
}

interface SummarizeOptions {
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export async function summarizeArticle(
  article: ExtractedArticle,
  { baseUrl = API_BASE_URL, timeoutMs = REQUEST_TIMEOUT_MS, fetchImpl = fetch }: SummarizeOptions = {},
): Promise<SummaryResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetchImpl(`${baseUrl}/api/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toSummarizeRequest(article)),
      signal: controller.signal,
    });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new SummaryError('timeout', 'The summary took too long. Please try again.');
    }
    // fetch() rejects with a TypeError when the server is down, the URL is wrong, or CORS blocks it.
    throw new SummaryError(
      'offline',
      `Can’t reach the summary server at ${baseUrl}. Make sure the backend is running.`,
    );
  } finally {
    clearTimeout(timer);
  }

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw errorFromResponse(response.status, body);
  }
  if (!isSummaryResponse(body)) {
    throw new SummaryError('bad-response', 'The server sent back a summary in an unexpected format.', response.status);
  }
  return body;
}

/** Map an HTTP error from the backend to a user-friendly SummaryError. */
export function errorFromResponse(status: number, body: unknown): SummaryError {
  const detail = readDetail(body);
  if (status === 422) {
    return new SummaryError('invalid-request', detail ?? 'This page couldn’t be summarized.', status);
  }
  if (status === 429) {
    return new SummaryError(
      'rate-limit',
      detail ?? 'The AI service is busy. Please wait a moment and try again.',
      status,
    );
  }
  if (status === 504) {
    return new SummaryError('timeout', detail ?? 'The AI took too long to respond. Please try again.', status);
  }
  return new SummaryError('server', detail ?? `The summary server had a problem (error ${status}).`, status);
}

/**
 * FastAPI errors look like {"detail": "message"} for our own errors, or
 * {"detail": [{"msg": "...", "loc": [...]}, ...]} for request validation errors.
 */
function readDetail(body: unknown): string | null {
  if (!body || typeof body !== 'object' || !('detail' in body)) return null;
  const detail = (body as { detail: unknown }).detail;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: unknown; loc?: unknown };
    const field = Array.isArray(first.loc) ? first.loc[first.loc.length - 1] : null;
    if (typeof first.msg === 'string') {
      return `This page couldn’t be sent for summarizing${field ? ` (${String(field)})` : ''}: ${first.msg}.`;
    }
  }
  return null;
}

/** Runtime check that a response body matches SummaryResponse before React renders it. */
export function isSummaryResponse(value: unknown): value is SummaryResponse {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.main_idea === 'string' &&
    Array.isArray(v.key_points) &&
    v.key_points.every((p) => typeof p === 'string') &&
    Array.isArray(v.vocabulary) &&
    v.vocabulary.every(
      (t) =>
        !!t &&
        typeof t === 'object' &&
        typeof (t as Record<string, unknown>).term === 'string' &&
        typeof (t as Record<string, unknown>).definition === 'string' &&
        ((t as Record<string, unknown>).example === null ||
          typeof (t as Record<string, unknown>).example === 'string'),
    ) &&
    typeof v.word_count === 'number' &&
    typeof v.reading_time_minutes === 'number' &&
    typeof v.truncated === 'boolean' &&
    typeof v.provider === 'string' &&
    typeof v.model === 'string'
  );
}
